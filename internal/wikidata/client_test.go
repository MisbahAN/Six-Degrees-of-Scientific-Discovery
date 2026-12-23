package wikidata

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func reply(w http.ResponseWriter, body string) { _, _ = io.WriteString(w, body) }

const oneRow = `{"results":{"bindings":[{"s":{"value":"http://www.wikidata.org/entity/Q1"},"o":{"value":"http://www.wikidata.org/entity/Q2"}}]}}`

func testClient(t *testing.T, url, cache string) *Client {
	t.Helper()
	c, err := New(Config{
		Endpoint: url, UserAgent: "test/0.1 (https://example.test)", CacheDir: cache,
		Interval: time.Nanosecond, BackoffBase: time.Millisecond, MaxAttempts: 4,
	})
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func TestNewNeedsUserAgent(t *testing.T) {
	if _, err := New(Config{}); err == nil {
		t.Fatal("want an error without a User-Agent")
	}
}

func TestQuerySendsUserAgentAndParsesRows(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.Header.Get("User-Agent"), "test/0.1") {
			t.Errorf("User-Agent = %q", r.Header.Get("User-Agent"))
		}
		reply(w, oneRow)
	}))
	defer srv.Close()
	rows, err := testClient(t, srv.URL, "").Query(context.Background(), "SELECT")
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 1 || EntityID(rows[0]["s"]) != "Q1" || EntityID(rows[0]["o"]) != "Q2" {
		t.Fatalf("rows = %v", rows)
	}
}

func TestRetriesRateLimitThenSucceeds(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if calls.Add(1) < 3 {
			w.Header().Set("Retry-After", "0")
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		reply(w, oneRow)
	}))
	defer srv.Close()
	if _, err := testClient(t, srv.URL, "").Query(context.Background(), "SELECT"); err != nil {
		t.Fatal(err)
	}
	if calls.Load() != 3 {
		t.Fatalf("calls = %d, want 3", calls.Load())
	}
}

func TestBadQueryIsNotRetried(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		http.Error(w, "parse error", http.StatusBadRequest)
	}))
	defer srv.Close()
	if _, err := testClient(t, srv.URL, "").Query(context.Background(), "SELEC"); err == nil {
		t.Fatal("want an error")
	}
	if calls.Load() != 1 {
		t.Fatalf("calls = %d, want 1", calls.Load())
	}
}

func TestGivesUpAfterMaxAttempts(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		w.WriteHeader(http.StatusServiceUnavailable)
	}))
	defer srv.Close()
	if _, err := testClient(t, srv.URL, "").Query(context.Background(), "SELECT"); err == nil {
		t.Fatal("want an error")
	}
	if calls.Load() != 4 {
		t.Fatalf("calls = %d, want 4", calls.Load())
	}
}

func TestCacheAvoidsSecondRequest(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		reply(w, oneRow)
	}))
	defer srv.Close()
	c := testClient(t, srv.URL, t.TempDir())
	for range 2 {
		if _, err := c.Query(context.Background(), "SELECT"); err != nil {
			t.Fatal(err)
		}
	}
	if calls.Load() != 1 {
		t.Fatalf("calls = %d, want 1", calls.Load())
	}
}

func TestPagedStopsOnShortPage(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = r.ParseForm()
		if strings.Contains(r.Form.Get("query"), "OFFSET 0") {
			reply(w, `{"results":{"bindings":[{"s":{"value":"a"}},{"s":{"value":"b"}}]}}`)
			return
		}
		reply(w, `{"results":{"bindings":[{"s":{"value":"c"}}]}}`)
	}))
	defer srv.Close()
	rows, err := testClient(t, srv.URL, "").Paged(context.Background(), "SELECT ?s WHERE {} ORDER BY ?s", 2)
	if err != nil || len(rows) != 3 {
		t.Fatalf("rows = %v, err = %v", rows, err)
	}
}

func TestCancelStopsRetries(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusTooManyRequests)
	}))
	defer srv.Close()
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := testClient(t, srv.URL, "").Query(ctx, "SELECT"); !errors.Is(err, context.Canceled) {
		t.Fatalf("err = %v, want context.Canceled", err)
	}
}

func TestEachStopsAtFirstError(t *testing.T) {
	boom := errors.New("boom")
	var ran atomic.Int32
	err := Each(context.Background(), 2, []int{1, 2, 3, 4, 5, 6}, func(_ context.Context, n int) error {
		ran.Add(1)
		if n == 2 {
			return boom
		}
		return nil
	})
	if !errors.Is(err, boom) {
		t.Fatalf("err = %v, want boom", err)
	}
}
