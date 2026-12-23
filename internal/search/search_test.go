package search

import (
	"fmt"
	"slices"
	"testing"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
)

func testIndex(t *testing.T) (*Index, *graph.Graph) {
	t.Helper()
	b := graph.NewBuilder()
	labels := []string{"Isaac Newton", "newton (unit)", "Newton, Massachusetts", "Niels Bohr", "theory of relativity", "Émile Zola"}
	for i, l := range labels {
		b.AddNode(graph.Node{ID: fmt.Sprintf("Q%d", i+1), Label: l, Type: graph.Person})
	}
	// Isaac Newton is the best connected Newton.
	for _, to := range []string{"Q2", "Q4"} {
		_ = b.AddEdge("Q1", to, graph.InfluencedBy)
	}
	g := b.Build()
	return New(g), g
}

func ids(g *graph.Graph, nodes []uint32) []string {
	out := make([]string, len(nodes))
	for i, n := range nodes {
		out[i] = g.Node(n).ID
	}
	return out
}

func TestFind(t *testing.T) {
	idx, g := testIndex(t)
	for _, tc := range []struct {
		query string
		want  []string
	}{
		{"newton", []string{"Q1", "Q2", "Q3"}}, // by connections, since no label is exactly "newton"
		{"isaac n", []string{"Q1"}},
		{"REL", []string{"Q5"}},
		{"emile", []string{"Q6"}},
		{"nothing", nil},
		{"  ", nil},
	} {
		got := ids(g, idx.Find(tc.query, 10))
		if !slices.Equal(got, tc.want) {
			t.Errorf("Find(%q) = %v, want %v", tc.query, got, tc.want)
		}
	}
}

func TestFindLimit(t *testing.T) {
	idx, _ := testIndex(t)
	if got := idx.Find("newton", 1); len(got) != 1 {
		t.Fatalf("got %d results, want 1", len(got))
	}
	if got := idx.Find("newton", 0); got != nil {
		t.Fatalf("limit 0 should return nothing, got %v", got)
	}
}
