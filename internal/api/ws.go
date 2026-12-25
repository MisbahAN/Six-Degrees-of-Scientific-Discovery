package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"sort"
	"time"

	"github.com/coder/websocket"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
)

const (
	maxNodesPerLevel = 700 // the browser draws a sample, never the whole frontier
	writeTimeout     = 5 * time.Second
	pingEvery        = 25 * time.Second
)

// Messages the server sends, one JSON object per frame. A search sends one
// "level" message per breadth-first round, never one per node.
type (
	startMsg struct {
		Type string   `json:"type"` // "start"
		From NodeJSON `json:"from"`
		To   NodeJSON `json:"to"`
	}
	levelMsg struct {
		Type    string      `json:"type"` // "level"
		Side    string      `json:"side"` // "start" or "end": which end of the search grew
		Depth   int         `json:"depth"`
		Reached int         `json:"reached"` // all nodes found this round, of which Nodes is a sample
		Nodes   []LevelNode `json:"nodes"`
	}
	pathMsg struct {
		Type    string     `json:"type"` // "path"
		Nodes   []NodeJSON `json:"nodes"`
		Hops    []HopJSON  `json:"hops"`
		Visited int        `json:"visited"`
		Millis  float64    `json:"millis"`
	}
	noPathMsg struct {
		Type    string `json:"type"` // "no_path"
		Visited int    `json:"visited"`
	}
	errorMsg struct {
		Type    string `json:"type"` // "error"
		Message string `json:"message"`
	}
)

// LevelNode is a sampled node of one round, with the node it was found from.
type LevelNode struct {
	ID     string `json:"id"`
	Label  string `json:"label"`
	Type   string `json:"type"`
	Parent string `json:"parent"`
}

type searchRequest struct {
	Type string `json:"type"`
	From string `json:"from"`
	To   string `json:"to"`
}

func (s *Server) handleWS(w http.ResponseWriter, r *http.Request) {
	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{OriginPatterns: []string{originHost(s.allowOrigin)}})
	if err != nil {
		return // Accept has already answered the client
	}
	defer func() { _ = conn.CloseNow() }()
	conn.SetReadLimit(1 << 10)

	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	go s.keepAlive(ctx, conn, cancel)
	go func() {
		select {
		case <-s.done:
			_ = conn.Close(websocket.StatusGoingAway, "server shutting down")
			cancel()
		case <-ctx.Done():
		}
	}()

	var stopSearch func()
	defer func() {
		if stopSearch != nil {
			stopSearch()
		}
	}()
	for {
		_, data, err := conn.Read(ctx)
		if err != nil {
			return // closed by the client, a timeout, or shutdown
		}
		var req searchRequest
		if err := json.Unmarshal(data, &req); err != nil || req.Type != "search" {
			s.send(ctx, conn, errorMsg{"error", "send {\"type\":\"search\",\"from\":\"Q..\",\"to\":\"Q..\"}"})
			continue
		}
		if stopSearch != nil {
			stopSearch() // a new search replaces the one still running
		}
		searchCtx, cancelSearch := context.WithCancel(ctx)
		stopSearch = cancelSearch
		go s.runSearch(searchCtx, conn, req)
	}
}

// originHost turns "http://localhost:5173" into "localhost:5173", the form the library matches.
func originHost(origin string) string {
	for _, prefix := range []string{"https://", "http://"} {
		if len(origin) > len(prefix) && origin[:len(prefix)] == prefix {
			return origin[len(prefix):]
		}
	}
	return origin
}

// keepAlive pings so a phone that lost signal is noticed and its search stops.
func (s *Server) keepAlive(ctx context.Context, conn *websocket.Conn, cancel context.CancelFunc) {
	ticker := time.NewTicker(pingEvery)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			pingCtx, done := context.WithTimeout(ctx, writeTimeout)
			err := conn.Ping(pingCtx)
			done()
			if err != nil {
				cancel()
				return
			}
		}
	}
}

func (s *Server) runSearch(ctx context.Context, conn *websocket.Conn, req searchRequest) {
	if !idPattern.MatchString(req.From) || !idPattern.MatchString(req.To) {
		s.send(ctx, conn, errorMsg{"error", "ids look like Q937"})
		return
	}
	from, okFrom := s.g.Index(req.From)
	to, okTo := s.g.Index(req.To)
	if !okFrom || !okTo {
		s.send(ctx, conn, errorMsg{"error", "no such node"})
		return
	}
	if !s.acquire(ctx) {
		s.send(ctx, conn, errorMsg{"error", "busy, try again in a moment"})
		return
	}
	defer s.release()
	// The time limit starts here, so waiting for a slot does not eat into it and
	// the messages below can still be sent after it runs out.
	searchCtx, stop := context.WithTimeout(ctx, s.pathTimeout)
	defer stop()

	began := time.Now()
	sent := map[uint32]bool{from: true, to: true} // nodes the browser already has
	if !s.send(ctx, conn, startMsg{"start", s.node(from), s.node(to)}) {
		return
	}
	// Find the path first, then stream the rounds, so the sample can always include the path's nodes.
	var levels []graph.Level
	res, err := s.g.ShortestPathAvoidingHubs(searchCtx, from, to, func(l graph.Level) { levels = append(levels, l) })
	if err != nil && !errors.Is(err, graph.ErrNoPath) {
		if !errors.Is(err, context.Canceled) {
			s.send(ctx, conn, errorMsg{"error", "the search took too long"})
		}
		return
	}
	onPath := make(map[uint32]bool, len(res.Path.Nodes))
	for _, n := range res.Path.Nodes {
		onPath[n] = true
	}
	for _, l := range levels {
		if !s.send(ctx, conn, s.levelMessage(l, sent, onPath)) {
			return // the client went away or started another search
		}
	}
	if err != nil {
		s.send(ctx, conn, noPathMsg{"no_path", res.Visited})
		return
	}
	msg := pathMsg{Type: "path", Visited: res.Visited, Millis: float64(time.Since(began).Microseconds()) / 1000}
	for _, n := range res.Path.Nodes {
		msg.Nodes = append(msg.Nodes, s.node(n))
	}
	for _, h := range res.Path.Hops {
		msg.Hops = append(msg.Hops, hopJSON(h))
	}
	s.send(ctx, conn, msg)
}

// levelMessage samples the best connected nodes of a round whose parent the
// browser already has, so every drawn node has a visible edge to the rest.
// Nodes on the final path always come first, because the answer must be drawn.
func (s *Server) levelMessage(l graph.Level, sent, onPath map[uint32]bool) levelMsg {
	side := "start"
	if !l.FromStart {
		side = "end"
	}
	candidates := make([]int, 0, len(l.Reached))
	for i := range l.Reached {
		if sent[l.Parents[i]] {
			candidates = append(candidates, i)
		}
	}
	sort.Slice(candidates, func(a, b int) bool {
		pa, pb := onPath[l.Reached[candidates[a]]], onPath[l.Reached[candidates[b]]]
		if pa != pb {
			return pa
		}
		return s.g.Degree(l.Reached[candidates[a]]) > s.g.Degree(l.Reached[candidates[b]])
	})
	candidates = candidates[:min(maxNodesPerLevel, len(candidates))]
	msg := levelMsg{Type: "level", Side: side, Depth: l.Depth, Reached: len(l.Reached), Nodes: make([]LevelNode, 0, len(candidates))}
	for _, i := range candidates {
		n := s.g.Node(l.Reached[i])
		sent[l.Reached[i]] = true
		msg.Nodes = append(msg.Nodes, LevelNode{ID: n.ID, Label: n.Label, Type: n.Type.String(), Parent: s.g.Node(l.Parents[i]).ID})
	}
	return msg
}

// send writes one message with a deadline, so a stalled phone cannot hold a search forever.
func (s *Server) send(ctx context.Context, conn *websocket.Conn, v any) bool {
	data, err := json.Marshal(v)
	if err != nil {
		return false
	}
	writeCtx, cancel := context.WithTimeout(ctx, writeTimeout)
	defer cancel()
	if err := conn.Write(writeCtx, websocket.MessageText, data); err != nil {
		_ = conn.Close(websocket.StatusPolicyViolation, "too slow")
		return false
	}
	return true
}
