package snapshot

import (
	"bytes"
	"testing"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
)

func sample(t *testing.T) *graph.Graph {
	t.Helper()
	b := graph.NewBuilder()
	b.AddNode(graph.Node{ID: "Q1", Label: "relativity", Type: graph.Discovery, Year: 1905})
	b.AddNode(graph.Node{ID: "Q2", Label: "Einstein", Description: "physicist", Type: graph.Person, Year: 1879})
	if err := b.AddEdge("Q1", "Q2", graph.Discoverer); err != nil {
		t.Fatal(err)
	}
	return b.Build()
}

func TestRoundTrip(t *testing.T) {
	var buf bytes.Buffer
	version, err := Write(&buf, sample(t), Meta{BuiltAt: "2026-01-01T00:00:00Z", Source: "test", Stats: []byte(`{"nodes":2}`)})
	if err != nil {
		t.Fatal(err)
	}
	g, meta, err := Read(&buf)
	if err != nil {
		t.Fatal(err)
	}
	if meta.Version != version || g.NodeCount() != 2 || g.EdgeCount() != 1 {
		t.Fatalf("meta = %+v, nodes = %d, edges = %d", meta, g.NodeCount(), g.EdgeCount())
	}
	if n := g.Node(1); n.Label != "Einstein" || n.Year != 1879 || n.Type != graph.Person {
		t.Fatalf("node = %+v", n)
	}
}

func TestVersionIgnoresBuildTime(t *testing.T) {
	v1, _ := Write(&bytes.Buffer{}, sample(t), Meta{BuiltAt: "a"})
	v2, _ := Write(&bytes.Buffer{}, sample(t), Meta{BuiltAt: "b"})
	if v1 == "" || v1 != v2 {
		t.Fatalf("versions differ: %q %q", v1, v2)
	}
}

func TestReadRejectsCutShortFile(t *testing.T) {
	var buf bytes.Buffer
	if _, err := Write(&buf, sample(t), Meta{}); err != nil {
		t.Fatal(err)
	}
	if _, _, err := Read(bytes.NewReader(buf.Bytes()[:buf.Len()/2])); err == nil {
		t.Fatal("want an error for a truncated file")
	}
	if _, _, err := Read(bytes.NewReader([]byte("not gzip"))); err == nil {
		t.Fatal("want an error for a non-gzip file")
	}
}
