// Package api serves the graph over REST and WebSocket.
package api

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"math/rand/v2"
	"net/http"
	"regexp"
	"strconv"
	"sync"
	"time"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/search"
	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/snapshot"
)

// Server answers questions about one loaded graph. It is safe for concurrent use.
type Server struct {
	g           *graph.Graph
	index       *search.Index
	meta        snapshot.Meta
	log         *slog.Logger
	pathTimeout time.Duration
	slotWait    time.Duration // how long a search waits for a free slot
	allowOrigin string
	slots       chan struct{} // one per search running right now
	done        chan struct{} // closed when the server is shutting down
	closeOnce   sync.Once
}

// New prepares a Server. The search index is built here, once.
func New(g *graph.Graph, meta snapshot.Meta, log *slog.Logger, allowOrigin string) *Server {
	return &Server{
		g: g, index: search.New(g), meta: meta, log: log, allowOrigin: allowOrigin,
		pathTimeout: 5 * time.Second,
		slotWait:    10 * time.Second,
		slots:       make(chan struct{}, maxSearches),
		done:        make(chan struct{}),
	}
}

// maxSearches bounds how many searches run at once, so a crowd cannot starve the CPU.
const maxSearches = 24 // searches reuse their work space; Render's free plan has 512 MB

// Shutdown tells open WebSockets to close. Call it before http.Server.Shutdown,
// which does not wait for hijacked connections.
func (s *Server) Shutdown() { s.closeOnce.Do(func() { close(s.done) }) }

// acquire waits up to slotWait for a search slot, so a short crowd queues instead of failing.
func (s *Server) acquire(ctx context.Context) bool {
	timer := time.NewTimer(s.slotWait)
	defer timer.Stop()
	select {
	case s.slots <- struct{}{}:
		return true
	case <-timer.C:
		return false
	case <-ctx.Done():
		return false
	}
}

func (s *Server) release() { <-s.slots }

// Handler returns all routes.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ready"})
	})
	mux.HandleFunc("GET /api/meta", s.handleMeta)
	mux.HandleFunc("GET /api/search", s.handleSearch)
	mux.HandleFunc("GET /api/node/{id}", s.handleNode)
	mux.HandleFunc("GET /api/path", s.handlePath)
	mux.HandleFunc("GET /api/surprise", s.handleSurprise)
	mux.HandleFunc("GET /api/ws", s.handleWS)
	return mux
}

var idPattern = regexp.MustCompile(`^Q[1-9][0-9]{0,9}$`)

// NodeJSON is how a node looks on the wire.
type NodeJSON struct {
	ID          string `json:"id"`
	Label       string `json:"label"`
	Description string `json:"description,omitempty"`
	Type        string `json:"type"`
	Year        int16  `json:"year,omitempty"`
	URL         string `json:"url"`
}

// HopJSON is one step of a path. Out tells which way the real edge points.
type HopJSON struct {
	Property string `json:"property"`
	Phrase   string `json:"phrase"`
	Out      bool   `json:"out"`
}

func (s *Server) node(idx uint32) NodeJSON {
	n := s.g.Node(idx)
	return NodeJSON{
		ID: n.ID, Label: n.Label, Description: n.Description, Type: n.Type.String(), Year: n.Year,
		URL: "https://www.wikidata.org/wiki/" + n.ID,
	}
}

func hopJSON(h graph.Hop) HopJSON {
	return HopJSON{Property: h.Relation.Property(), Phrase: h.Relation.Phrase(h.Out), Out: h.Out}
}

func (s *Server) handleMeta(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, s.meta)
}

func (s *Server) handleSearch(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	if len(q) > 100 {
		writeError(w, http.StatusBadRequest, "q is too long")
		return
	}
	limit := 8
	if v := r.URL.Query().Get("limit"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > 20 {
			writeError(w, http.StatusBadRequest, "limit must be 1 to 20")
			return
		}
		limit = n
	}
	results := []NodeJSON{}
	for _, idx := range s.index.Find(q, limit) {
		results = append(results, s.node(idx))
	}
	writeJSON(w, http.StatusOK, map[string]any{"results": results})
}

// ConnectionJSON is one neighbour of a node, for the details panel.
type ConnectionJSON struct {
	Node   NodeJSON `json:"node"`
	Phrase string   `json:"phrase"`
	Source string   `json:"source"` // Wikidata property the link comes from
}

func (s *Server) handleNode(w http.ResponseWriter, r *http.Request) {
	idx, ok := s.lookup(w, r.PathValue("id"))
	if !ok {
		return
	}
	neighbors := s.g.Neighbors(idx)
	connections := make([]ConnectionJSON, 0, 12)
	for _, nb := range neighbors {
		if len(connections) == cap(connections) {
			break // curated relations come first, so these are the most telling ones
		}
		connections = append(connections, ConnectionJSON{
			Node: s.node(nb.To), Phrase: nb.Rel.Phrase(nb.Out), Source: nb.Rel.Property(),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"node": s.node(idx), "degree": len(neighbors), "connections": connections,
	})
}

func (s *Server) handlePath(w http.ResponseWriter, r *http.Request) {
	from, ok := s.lookup(w, r.URL.Query().Get("from"))
	if !ok {
		return
	}
	to, ok := s.lookup(w, r.URL.Query().Get("to"))
	if !ok {
		return
	}
	if !s.acquire(r.Context()) {
		writeError(w, http.StatusServiceUnavailable, "busy, try again in a moment")
		return
	}
	defer s.release()
	ctx, cancel := context.WithTimeout(r.Context(), s.pathTimeout)
	defer cancel()
	began := time.Now()
	res, err := s.g.ShortestPathAvoidingHubs(ctx, from, to, nil)
	body := map[string]any{"from": s.node(from), "to": s.node(to)}
	switch {
	case errors.Is(err, graph.ErrNoPath):
		body["found"] = false
	case err != nil:
		writeError(w, http.StatusGatewayTimeout, "the search took too long")
		return
	default:
		nodes := make([]NodeJSON, len(res.Path.Nodes))
		for i, n := range res.Path.Nodes {
			nodes[i] = s.node(n)
		}
		hops := make([]HopJSON, len(res.Path.Hops))
		for i, h := range res.Path.Hops {
			hops[i] = hopJSON(h)
		}
		body["found"], body["nodes"], body["hops"] = true, nodes, hops
		body["visited"], body["millis"] = res.Visited, float64(time.Since(began).Microseconds())/1000
	}
	writeJSON(w, http.StatusOK, body)
}

// handleSurprise returns two nodes joined by a short random walk, so they are
// always connected, and never an asteroid.
func (s *Server) handleSurprise(w http.ResponseWriter, _ *http.Request) {
	for range 200 {
		start := uint32(rand.IntN(s.g.NodeCount()))
		end, ok := s.walk(start, 3+rand.IntN(3))
		if ok {
			writeJSON(w, http.StatusOK, map[string]any{"from": s.node(start), "to": s.node(end)})
			return
		}
	}
	writeError(w, http.StatusServiceUnavailable, "no suggestion right now")
}

func (s *Server) walk(start uint32, steps int) (uint32, bool) {
	visited := map[uint32]bool{start: true}
	at := start
	for range steps {
		var options []uint32
		for _, nb := range s.g.Neighbors(at) {
			if !visited[nb.To] && s.g.Node(nb.To).Type != graph.Astronomical {
				options = append(options, nb.To)
			}
		}
		if len(options) == 0 {
			return 0, false
		}
		at = options[rand.IntN(len(options))]
		visited[at] = true
	}
	return at, s.g.Node(start).Type != graph.Astronomical
}

func (s *Server) lookup(w http.ResponseWriter, id string) (uint32, bool) {
	if !idPattern.MatchString(id) {
		writeError(w, http.StatusBadRequest, "ids look like Q937")
		return 0, false
	}
	idx, ok := s.g.Index(id)
	if !ok {
		writeError(w, http.StatusNotFound, "no such node")
		return 0, false
	}
	return idx, true
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v) // a client that hung up cannot be told about it
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
