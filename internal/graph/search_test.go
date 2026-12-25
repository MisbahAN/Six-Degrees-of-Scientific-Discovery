package graph

import (
	"context"
	"errors"
	"fmt"
	"math/rand/v2"
	"slices"
	"sync"
	"testing"
)

// chain builds n0 -> n1 -> ... with every edge stored in the same direction.
func chain(t *testing.T, n int) *Graph {
	t.Helper()
	b := NewBuilder()
	for i := range n {
		b.AddNode(Node{ID: fmt.Sprintf("Q%d", i), Type: Discovery})
	}
	for i := 1; i < n; i++ {
		if err := b.AddEdge(fmt.Sprintf("Q%d", i-1), fmt.Sprintf("Q%d", i), InfluencedBy); err != nil {
			t.Fatal(err)
		}
	}
	return b.Build()
}

func mustIndex(t *testing.T, g *Graph, id string) uint32 {
	t.Helper()
	idx, ok := g.Index(id)
	if !ok {
		t.Fatalf("unknown id %s", id)
	}
	return idx
}

func TestShortestPathSameNode(t *testing.T) {
	g := chain(t, 3)
	res, err := g.ShortestPath(context.Background(), 1, 1, nil)
	if err != nil || len(res.Path.Nodes) != 1 || len(res.Path.Hops) != 0 {
		t.Fatalf("got %+v, %v", res, err)
	}
}

func TestShortestPathNoPath(t *testing.T) {
	b := NewBuilder()
	b.AddNode(Node{ID: "Q1"})
	b.AddNode(Node{ID: "Q2"})
	g := b.Build()
	if _, err := g.ShortestPath(context.Background(), 0, 1, nil); !errors.Is(err, ErrNoPath) {
		t.Fatalf("want ErrNoPath, got %v", err)
	}
	if _, err := g.ShortestPathPlain(0, 1); !errors.Is(err, ErrNoPath) {
		t.Fatalf("plain: want ErrNoPath, got %v", err)
	}
}

func TestShortestPathDirections(t *testing.T) {
	g := chain(t, 4)
	for _, tc := range []struct {
		name     string
		from, to string
		wantOut  bool
	}{
		{"along the edges", "Q0", "Q3", true},
		{"against the edges", "Q3", "Q0", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			res, err := g.ShortestPath(context.Background(), mustIndex(t, g, tc.from), mustIndex(t, g, tc.to), nil)
			if err != nil {
				t.Fatal(err)
			}
			if len(res.Path.Hops) != 3 {
				t.Fatalf("want 3 hops, got %d", len(res.Path.Hops))
			}
			for i, h := range res.Path.Hops {
				if h.Out != tc.wantOut {
					t.Errorf("hop %d: out=%v, want %v", i, h.Out, tc.wantOut)
				}
			}
		})
	}
}

func TestShortestPathCycle(t *testing.T) {
	b := NewBuilder()
	for _, id := range []string{"A", "B", "C", "D"} {
		b.AddNode(Node{ID: id})
	}
	for _, e := range [][2]string{{"A", "B"}, {"B", "C"}, {"C", "D"}, {"D", "A"}} {
		if err := b.AddEdge(e[0], e[1], PartOf); err != nil {
			t.Fatal(err)
		}
	}
	g := b.Build()
	res, err := g.ShortestPath(context.Background(), mustIndex(t, g, "A"), mustIndex(t, g, "C"), nil)
	if err != nil || len(res.Path.Hops) != 2 {
		t.Fatalf("got %+v, %v", res, err)
	}
}

func TestBuilderRejectsBadEdges(t *testing.T) {
	b := NewBuilder()
	b.AddNode(Node{ID: "A"})
	b.AddNode(Node{ID: "B"})
	for name, err := range map[string]error{
		"unknown source": b.AddEdge("X", "B", PartOf),
		"unknown target": b.AddEdge("A", "X", PartOf),
		"self edge":      b.AddEdge("A", "A", PartOf),
		"bad relation":   b.AddEdge("A", "B", Relation(99)),
	} {
		if err == nil {
			t.Errorf("%s: want an error", name)
		}
	}
}

func TestBuildDropsDuplicateEdges(t *testing.T) {
	b := NewBuilder()
	b.AddNode(Node{ID: "A"})
	b.AddNode(Node{ID: "B"})
	for range 3 {
		_ = b.AddEdge("A", "B", PartOf)
	}
	if got := b.Build().EdgeCount(); got != 1 {
		t.Fatalf("want 1 edge, got %d", got)
	}
}

func TestPrefersCuratedRelationOnTies(t *testing.T) {
	b := NewBuilder()
	for _, id := range []string{"A", "M1", "M2", "Z"} {
		b.AddNode(Node{ID: id})
	}
	_ = b.AddEdge("A", "M1", SubclassOf)
	_ = b.AddEdge("M1", "Z", SubclassOf)
	_ = b.AddEdge("A", "M2", InfluencedBy)
	_ = b.AddEdge("M2", "Z", InfluencedBy)
	g := b.Build()
	res, err := g.ShortestPath(context.Background(), mustIndex(t, g, "A"), mustIndex(t, g, "Z"), nil)
	if err != nil {
		t.Fatal(err)
	}
	if got := g.Node(res.Path.Nodes[1]).ID; got != "M2" {
		t.Fatalf("went through %s, want the influenced-by route via M2", got)
	}
}

func TestLevelsAndCancel(t *testing.T) {
	g := chain(t, 10)
	var levels []Level
	_, err := g.ShortestPath(context.Background(), 0, 9, func(l Level) { levels = append(levels, l) })
	if err != nil {
		t.Fatal(err)
	}
	if len(levels) != 9 { // 9 hops, one level per expansion
		t.Fatalf("want 9 levels, got %d", len(levels))
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := g.ShortestPath(ctx, 0, 9, nil); !errors.Is(err, context.Canceled) {
		t.Fatalf("want context.Canceled, got %v", err)
	}
}

// The optimised search must agree with the plain one on every pair.
func TestMatchesPlainBFS(t *testing.T) {
	rng := rand.New(rand.NewPCG(1, 2))
	rels := Relations()
	for trial := range 20 {
		n := 50 + rng.IntN(150)
		b := NewBuilder()
		for i := range n {
			b.AddNode(Node{ID: fmt.Sprint(i)})
		}
		for range n * 2 {
			a, c := rng.IntN(n), rng.IntN(n)
			if a != c {
				_ = b.AddEdge(fmt.Sprint(a), fmt.Sprint(c), rels[rng.IntN(len(rels))])
			}
		}
		g := b.Build()
		for range 100 {
			from, to := uint32(rng.IntN(n)), uint32(rng.IntN(n))
			want, wantErr := g.ShortestPathPlain(from, to)
			got, gotErr := g.ShortestPath(context.Background(), from, to, nil)
			if (wantErr == nil) != (gotErr == nil) {
				t.Fatalf("trial %d %d->%d: plain err %v, bidirectional err %v", trial, from, to, wantErr, gotErr)
			}
			if wantErr != nil {
				continue
			}
			if len(got.Path.Nodes) != len(want.Path.Nodes) {
				t.Fatalf("trial %d %d->%d: %d nodes, plain found %d", trial, from, to, len(got.Path.Nodes), len(want.Path.Nodes))
			}
			checkPath(t, g, got.Path, from, to)
			checkPath(t, g, want.Path, from, to)
		}
	}
}

// checkPath makes sure every hop is a real edge, walked in the stated direction.
func checkPath(t *testing.T, g *Graph, p Path, from, to uint32) {
	t.Helper()
	if p.Nodes[0] != from || p.Nodes[len(p.Nodes)-1] != to || len(p.Hops) != len(p.Nodes)-1 {
		t.Fatalf("bad path ends: %+v", p)
	}
	for i, h := range p.Hops {
		found := false
		for _, e := range g.Neighbors(p.Nodes[i]) {
			if e.To == p.Nodes[i+1] && e.Rel == h.Relation && e.Out == h.Out {
				found = true
			}
		}
		if !found {
			t.Fatalf("hop %d (%d -> %d, %+v) is not an edge", i, p.Nodes[i], p.Nodes[i+1], h)
		}
	}
}

func TestAvoidsHubWhenOneHopLonger(t *testing.T) {
	b := NewBuilder()
	for _, id := range []string{"A", "B", "H", "X", "Y"} {
		b.AddNode(Node{ID: id, Type: Person})
	}
	for _, e := range [][2]string{{"A", "H"}, {"H", "B"}, {"A", "X"}, {"X", "Y"}, {"Y", "B"}} {
		if err := b.AddEdge(e[0], e[1], InfluencedBy); err != nil {
			t.Fatal(err)
		}
	}
	for i := range hubDegree {
		id := fmt.Sprintf("Z%d", i)
		b.AddNode(Node{ID: id, Type: Person})
		if err := b.AddEdge("H", id, InfluencedBy); err != nil {
			t.Fatal(err)
		}
	}
	g := b.Build()
	a, bb, h := mustIndex(t, g, "A"), mustIndex(t, g, "B"), mustIndex(t, g, "H")
	res, err := g.ShortestPathAvoidingHubs(context.Background(), a, bb, nil)
	if err != nil || len(res.Path.Hops) != 3 || slices.Contains(res.Path.Nodes, h) {
		t.Fatalf("got %+v, %v", res.Path, err)
	}
}

// Searches that share one graph, and so its reused work space, must give the
// same answers as searches on a fresh graph. Run with -race.
func TestParallelSearchesMatchFreshOnes(t *testing.T) {
	build := func() *Graph {
		rng := rand.New(rand.NewPCG(3, 4))
		rels := Relations()
		b := NewBuilder()
		const n = 300
		for i := range n {
			b.AddNode(Node{ID: fmt.Sprint(i)})
		}
		for range n * 2 {
			a, c := rng.IntN(n), rng.IntN(n)
			if a != c {
				_ = b.AddEdge(fmt.Sprint(a), fmt.Sprint(c), rels[rng.IntN(len(rels))])
			}
		}
		return b.Build()
	}
	shared := build()
	var wg sync.WaitGroup
	for worker := range 16 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			rng := rand.New(rand.NewPCG(uint64(worker), 9))
			for range 100 {
				from, to := uint32(rng.IntN(300)), uint32(rng.IntN(300))
				got, gotErr := shared.ShortestPathAvoidingHubs(context.Background(), from, to, nil)
				want, wantErr := build().ShortestPathAvoidingHubs(context.Background(), from, to, nil)
				if (gotErr == nil) != (wantErr == nil) || !slices.Equal(got.Path.Nodes, want.Path.Nodes) || got.Visited != want.Visited {
					t.Errorf("%d->%d: shared %v %v, fresh %v %v", from, to, got.Path.Nodes, gotErr, want.Path.Nodes, wantErr)
					return
				}
			}
		}()
	}
	wg.Wait()
}
