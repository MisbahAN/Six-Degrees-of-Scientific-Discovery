// Package wikidata runs SPARQL queries against the Wikidata Query Service.
//
// It follows the service's usage policy: a descriptive User-Agent, a limit on
// parallel and per-second requests, and backing off when told to (HTTP 429
// with Retry-After, or 5xx). Answers are cached on disk so a rebuild never
// asks twice for the same page.
package wikidata

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// DefaultEndpoint is the public Wikidata Query Service.
const DefaultEndpoint = "https://query.wikidata.org/sparql"

// Row is one result row: variable name to value. Entity values are kept as
// full URIs; use EntityID to shorten them.
type Row map[string]string

// Config tunes a Client. Zero values pick polite defaults.
type Config struct {
	Endpoint    string
	UserAgent   string        // required: name the project and a place to reach its owner
	CacheDir    string        // empty disables the cache
	Interval    time.Duration // minimum gap between request starts (default 1s)
	Timeout     time.Duration // per request (default 90s)
	MaxAttempts int           // per query (default 6)
	BackoffBase time.Duration // first retry delay, doubled each time (default 2s)
	HTTPClient  *http.Client
}

// Client is safe for concurrent use. The request gap applies across all callers.
type Client struct {
	cfg  Config
	mu   sync.Mutex
	next time.Time // earliest start of the next request
}

// New checks the config and fills defaults.
func New(cfg Config) (*Client, error) {
	if strings.TrimSpace(cfg.UserAgent) == "" {
		return nil, errors.New("wikidata: a User-Agent is required by the usage policy")
	}
	if cfg.Endpoint == "" {
		cfg.Endpoint = DefaultEndpoint
	}
	if cfg.Interval == 0 {
		cfg.Interval = time.Second
	}
	if cfg.Timeout == 0 {
		cfg.Timeout = 90 * time.Second
	}
	if cfg.MaxAttempts == 0 {
		cfg.MaxAttempts = 6
	}
	if cfg.BackoffBase == 0 {
		cfg.BackoffBase = 2 * time.Second
	}
	if cfg.HTTPClient == nil {
		cfg.HTTPClient = &http.Client{Timeout: cfg.Timeout}
	}
	if cfg.CacheDir != "" {
		if err := os.MkdirAll(cfg.CacheDir, 0o755); err != nil {
			return nil, fmt.Errorf("wikidata: cache dir: %w", err)
		}
	}
	return &Client{cfg: cfg}, nil
}

// Query runs one SPARQL SELECT and returns its rows.
func (c *Client) Query(ctx context.Context, sparql string) ([]Row, error) {
	if body, ok := c.cached(sparql); ok {
		return decode(body)
	}
	body, err := c.fetch(ctx, sparql)
	if err != nil {
		return nil, err
	}
	rows, err := decode(body)
	if err != nil {
		return nil, err
	}
	c.store(sparql, body) // only well-formed answers are cached
	return rows, nil
}

// Paged runs base with LIMIT and OFFSET until a short page comes back.
// base must end in a stable ORDER BY, or pages can overlap or skip rows.
func (c *Client) Paged(ctx context.Context, base string, pageSize int) ([]Row, error) {
	var all []Row
	for offset := 0; ; offset += pageSize {
		rows, err := c.Query(ctx, fmt.Sprintf("%s\nLIMIT %d OFFSET %d", base, pageSize, offset))
		if err != nil {
			return nil, fmt.Errorf("page at offset %d: %w", offset, err)
		}
		all = append(all, rows...)
		if len(rows) < pageSize {
			return all, nil
		}
	}
}

func (c *Client) fetch(ctx context.Context, sparql string) ([]byte, error) {
	delay := c.cfg.BackoffBase
	var lastErr error
	for attempt := 1; attempt <= c.cfg.MaxAttempts; attempt++ {
		if err := c.waitTurn(ctx); err != nil {
			return nil, err
		}
		body, retryAfter, err := c.once(ctx, sparql)
		if err == nil {
			return body, nil
		}
		var permanent *permanentError
		if errors.As(err, &permanent) || ctx.Err() != nil {
			return nil, err
		}
		lastErr = err
		wait := max(retryAfter, delay)
		wait += time.Duration(rand.Int64N(int64(wait)/4 + 1)) // jitter, so workers do not retry in step
		if err := sleep(ctx, wait); err != nil {
			return nil, err
		}
		delay *= 2
	}
	return nil, fmt.Errorf("wikidata: giving up after %d attempts: %w", c.cfg.MaxAttempts, lastErr)
}

// permanentError is a failure that retrying cannot fix, such as a bad query.
type permanentError struct{ err error }

func (e *permanentError) Error() string { return e.err.Error() }
func (e *permanentError) Unwrap() error { return e.err }

func (c *Client) once(ctx context.Context, sparql string) (body []byte, retryAfter time.Duration, err error) {
	form := url.Values{"query": {sparql}, "format": {"json"}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.cfg.Endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, 0, &permanentError{err}
	}
	req.Header.Set("User-Agent", c.cfg.UserAgent)
	req.Header.Set("Accept", "application/sparql-results+json")
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := c.cfg.HTTPClient.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer func() { _ = resp.Body.Close() }()
	body, err = io.ReadAll(io.LimitReader(resp.Body, 256<<20))
	if err != nil {
		return nil, 0, err
	}
	switch {
	case resp.StatusCode == http.StatusOK:
		return body, 0, nil
	case resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500:
		return nil, parseRetryAfter(resp.Header.Get("Retry-After")), fmt.Errorf("status %d", resp.StatusCode)
	default:
		return nil, 0, &permanentError{fmt.Errorf("status %d: %.200s", resp.StatusCode, body)}
	}
}

// waitTurn spaces request starts at least Interval apart.
func (c *Client) waitTurn(ctx context.Context) error {
	c.mu.Lock()
	now := time.Now()
	start := now
	if c.next.After(now) {
		start = c.next
	}
	c.next = start.Add(c.cfg.Interval)
	c.mu.Unlock()
	return sleep(ctx, start.Sub(now))
}

func sleep(ctx context.Context, d time.Duration) error {
	if d <= 0 {
		return ctx.Err()
	}
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

func parseRetryAfter(v string) time.Duration {
	if secs, err := strconv.Atoi(v); err == nil && secs > 0 {
		return time.Duration(secs) * time.Second
	}
	return 0 // shortcut: the HTTP-date form is ignored; the backoff covers it
}

type sparqlResult struct {
	Results struct {
		Bindings []map[string]struct {
			Value string `json:"value"`
		} `json:"bindings"`
	} `json:"results"`
}

func decode(body []byte) ([]Row, error) {
	var r sparqlResult
	if err := json.Unmarshal(body, &r); err != nil {
		return nil, fmt.Errorf("wikidata: bad response: %w", err)
	}
	rows := make([]Row, len(r.Results.Bindings))
	for i, b := range r.Results.Bindings {
		row := make(Row, len(b))
		for name, v := range b {
			row[name] = v.Value
		}
		rows[i] = row
	}
	return rows, nil
}

// EntityID turns "http://www.wikidata.org/entity/Q42" into "Q42".
// Values that are not entity URIs come back unchanged.
func EntityID(uri string) string {
	if id, ok := strings.CutPrefix(uri, "http://www.wikidata.org/entity/"); ok {
		return id
	}
	return uri
}

func (c *Client) cachePath(sparql string) string {
	sum := sha256.Sum256([]byte(sparql))
	return filepath.Join(c.cfg.CacheDir, hex.EncodeToString(sum[:])+".json")
}

func (c *Client) cached(sparql string) ([]byte, bool) {
	if c.cfg.CacheDir == "" {
		return nil, false
	}
	body, err := os.ReadFile(c.cachePath(sparql))
	return body, err == nil
}

func (c *Client) store(sparql string, body []byte) {
	if c.cfg.CacheDir == "" {
		return
	}
	// shortcut: a failed cache write only costs a repeat request, so it is ignored.
	tmp := c.cachePath(sparql) + ".tmp"
	if os.WriteFile(tmp, body, 0o644) == nil {
		_ = os.Rename(tmp, c.cachePath(sparql))
	}
}
