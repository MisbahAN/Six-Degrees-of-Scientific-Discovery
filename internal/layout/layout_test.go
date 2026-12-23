package layout

import (
	"fmt"
	"slices"
	"testing"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
)

// star builds hub Q0 with spokes, a second hub Q100 joined to Q0, and one asteroid.
func star(t *testing.T) *graph.Graph {
	t.Helper()
	b := graph.NewBuilder()
	b.AddNode(graph.Node{ID: "Q0", Type: graph.Person})
	b.AddNode(graph.Node{ID: "Q100", Type: graph.Person})
	b.AddNode(graph.Node{ID: "Q999", Type: graph.Astronomical})
	for i := 1; i <= 20; i++ {
		b.AddNode(graph.Node{ID: fmt.Sprintf("Q%d", i), Type: graph.Discovery})
		_ = b.AddEdge(fmt.Sprintf("Q%d", i), "Q0", graph.Discoverer)
	}
	_ = b.AddEdge("Q100", "Q0", graph.StudentOf)
	_ = b.AddEdge("Q999", "Q0", graph.Discoverer)
	return b.Build()
}

func TestConstellationSkipsAsteroidsAndStaysInBounds(t *testing.T) {
	g := star(t)
	m := Constellation(g, 1, 5, 50)
	if len(m.Points) != 6 { // the hub and five neighbours
		t.Fatalf("got %d points, want 6", len(m.Points))
	}
	for _, p := range m.Points {
		if g.Node(p.Node).Type == graph.Astronomical {
			t.Fatal("asteroid in the constellation")
		}
		if p.X < -1 || p.X > 1 || p.Y < -1 || p.Y > 1 {
			t.Fatalf("point out of bounds: %+v", p)
		}
	}
	if len(m.Edges) != 5 {
		t.Fatalf("got %d edges, want 5 spokes", len(m.Edges))
	}
}

func TestConstellationIsDeterministic(t *testing.T) {
	g := star(t)
	a, b := Constellation(g, 2, 8, 40), Constellation(g, 2, 8, 40)
	if !slices.Equal(a.Points, b.Points) {
		t.Fatal("two runs gave different layouts")
	}
}
