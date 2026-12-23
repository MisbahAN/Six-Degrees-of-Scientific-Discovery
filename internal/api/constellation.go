package api

import (
	"encoding/json"
	"math"
	"net/http"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/layout"
)

// Backdrop size: 400 hubs plus their best neighbours is about 2,500 nodes, a
// few hundred KB of JSON. The browser never needs more of the graph than this.
const (
	constellationHubs       = 400
	constellationPerHub     = 6
	constellationIterations = 120
)

type constellationNode struct {
	NodeJSON
	Degree int     `json:"degree"`
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
}

// handleConstellation serves a fixed map of the best connected nodes. A live
// search is drawn on top of it, so people see the search move through the real graph.
func (s *Server) handleConstellation(w http.ResponseWriter, _ *http.Request) {
	s.mapOnce.Do(func() {
		m := layout.Constellation(s.g, constellationHubs, constellationPerHub, constellationIterations)
		nodes := make([]constellationNode, len(m.Points))
		for i, p := range m.Points {
			nodes[i] = constellationNode{NodeJSON: s.node(p.Node), Degree: s.g.Degree(p.Node), X: round4(p.X), Y: round4(p.Y)}
		}
		s.mapJSON, _ = json.Marshal(map[string]any{"nodes": nodes, "edges": m.Edges})
	})
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	_, _ = w.Write(s.mapJSON)
}

func round4(f float32) float64 { return math.Round(float64(f)*1e4) / 1e4 }
