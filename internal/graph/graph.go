// Package graph holds the knowledge graph in memory and finds shortest paths.
package graph

import (
	"fmt"
	"sort"
	"sync"
)

// NodeType is the kind of thing a node is.
type NodeType uint8

// Node types. Astronomical objects are discoveries too, but they are counted
// apart because Wikidata holds more than 100K asteroids.
const (
	Person NodeType = iota + 1
	Discovery
	Astronomical
	Field
)

// Node is one idea, discovery, field or scientist.
type Node struct {
	ID          string // Wikidata Q-id, e.g. "Q937"
	Label       string
	Description string
	Type        NodeType
	Year        int16 // 0 when unknown; negative is BCE
}

// Relation is a real Wikidata property that links two nodes.
type Relation uint8

// Relations in tie-break order: earlier ones are more interesting to read, so
// when two paths are equally short the search prefers them.
const (
	Discoverer      Relation = iota + 1 // P61
	InfluencedBy                        // P737
	StudentOf                           // P1066
	DoctoralAdvisor                     // P184
	StudiedBy                           // P2579
	NamedAfter                          // P138
	FieldOfWork                         // P101
	PartOf                              // P361
	SubclassOf                          // P279
)

var relationInfo = map[Relation]struct{ property, out, in string }{
	Discoverer:      {"P61", "discovered or invented by", "discovered or invented"},
	InfluencedBy:    {"P737", "influenced by", "influenced"},
	StudentOf:       {"P1066", "student of", "teacher of"},
	DoctoralAdvisor: {"P184", "doctoral advisor", "doctoral advisor of"},
	StudiedBy:       {"P2579", "studied by", "studies"},
	NamedAfter:      {"P138", "named after", "namesake of"},
	FieldOfWork:     {"P101", "works in", "field of"},
	PartOf:          {"P361", "part of", "includes"},
	SubclassOf:      {"P279", "kind of", "has kind"},
}

// Relations lists every relation in tie-break order.
func Relations() []Relation {
	rels := make([]Relation, 0, len(relationInfo))
	for r := range relationInfo {
		rels = append(rels, r)
	}
	sort.Slice(rels, func(i, j int) bool { return rels[i] < rels[j] })
	return rels
}

// Property returns the Wikidata property id, e.g. "P61".
func (r Relation) Property() string { return relationInfo[r].property }

// Phrase reads the relation from the source's side when out is true, and from
// the target's side when it is false.
func (r Relation) Phrase(out bool) string {
	if out {
		return relationInfo[r].out
	}
	return relationInfo[r].in
}

// Neighbor is one end of an edge as seen from a node. Out is true when the
// stored edge points away from that node.
type Neighbor struct {
	To  uint32
	Rel Relation
	Out bool
}

// Graph is read-only after Build and safe for concurrent searches.
// Edges keep their real direction, but searches treat them as undirected.
type Graph struct {
	nodes   []Node
	offsets []uint32 // node i's edges are adj[offsets[i]:offsets[i+1]]
	adj     []Neighbor
	idToIdx map[string]uint32
	scratch sync.Pool // *scratch: search work space, reused between searches
}

// Builder collects nodes and edges, then compacts them into a Graph.
type Builder struct {
	nodes   []Node
	idToIdx map[string]uint32
	edges   []edge
}

type edge struct {
	source, target uint32
	rel            Relation
}

// NewBuilder returns an empty Builder.
func NewBuilder() *Builder {
	return &Builder{idToIdx: map[string]uint32{}}
}

// AddNode adds a node, or returns the existing index when the id is known.
func (b *Builder) AddNode(n Node) uint32 {
	if idx, ok := b.idToIdx[n.ID]; ok {
		return idx
	}
	idx := uint32(len(b.nodes))
	b.nodes = append(b.nodes, n)
	b.idToIdx[n.ID] = idx
	return idx
}

// AddEdge adds source -rel-> target between two known ids. Edges that point
// to unknown ids or loop back to the same node are rejected.
func (b *Builder) AddEdge(sourceID, targetID string, rel Relation) error {
	if _, ok := relationInfo[rel]; !ok {
		return fmt.Errorf("unknown relation %d", rel)
	}
	source, ok := b.idToIdx[sourceID]
	if !ok {
		return fmt.Errorf("unknown source %q", sourceID)
	}
	target, ok := b.idToIdx[targetID]
	if !ok {
		return fmt.Errorf("unknown target %q", targetID)
	}
	if source == target {
		return fmt.Errorf("self edge on %q", sourceID)
	}
	b.edges = append(b.edges, edge{source, target, rel})
	return nil
}

// Build drops duplicate edges and lays the rest out as a compact array.
func (b *Builder) Build() *Graph {
	sort.Slice(b.edges, func(i, j int) bool {
		x, y := b.edges[i], b.edges[j]
		if x.source != y.source {
			return x.source < y.source
		}
		if x.target != y.target {
			return x.target < y.target
		}
		return x.rel < y.rel
	})
	unique := b.edges[:0]
	for i, e := range b.edges {
		if i == 0 || e != b.edges[i-1] {
			unique = append(unique, e)
		}
	}

	degree := make([]uint32, len(b.nodes)+1)
	for _, e := range unique {
		degree[e.source]++
		degree[e.target]++
	}
	offsets := make([]uint32, len(b.nodes)+1)
	for i := range b.nodes {
		offsets[i+1] = offsets[i] + degree[i]
	}
	adj := make([]Neighbor, offsets[len(b.nodes)])
	next := append([]uint32(nil), offsets[:len(b.nodes)]...)
	for _, e := range unique {
		adj[next[e.source]] = Neighbor{e.target, e.rel, true}
		next[e.source]++
		adj[next[e.target]] = Neighbor{e.source, e.rel, false}
		next[e.target]++
	}
	// Curated relations first, so the first parent a search finds is the best one.
	for i := range b.nodes {
		edges := adj[offsets[i]:offsets[i+1]]
		sort.SliceStable(edges, func(x, y int) bool { return edges[x].Rel < edges[y].Rel })
	}
	return &Graph{nodes: b.nodes, offsets: offsets, adj: adj, idToIdx: b.idToIdx}
}

// NodeCount is the number of nodes.
func (g *Graph) NodeCount() int { return len(g.nodes) }

// EdgeCount is the number of distinct edges.
func (g *Graph) EdgeCount() int { return len(g.adj) / 2 }

// Node returns the node at idx.
func (g *Graph) Node(idx uint32) Node { return g.nodes[idx] }

// Index finds a node by Wikidata id.
func (g *Graph) Index(id string) (uint32, bool) {
	idx, ok := g.idToIdx[id]
	return idx, ok
}

// ForEachEdge calls fn once per stored edge, in node order, with its real direction.
func (g *Graph) ForEachEdge(fn func(source, target uint32, rel Relation)) {
	for i := range g.nodes {
		for _, h := range g.Neighbors(uint32(i)) {
			if h.Out {
				fn(uint32(i), h.To, h.Rel)
			}
		}
	}
}

// Degree is how many edges touch the node, in either direction.
func (g *Graph) Degree(idx uint32) int { return int(g.offsets[idx+1] - g.offsets[idx]) }

// Neighbors lists the edges at idx, curated relations first. The caller must not modify it.
func (g *Graph) Neighbors(idx uint32) []Neighbor { return g.adj[g.offsets[idx]:g.offsets[idx+1]] }

// String names the type the way the API and the UI do.
func (t NodeType) String() string {
	switch t {
	case Person:
		return "person"
	case Discovery:
		return "discovery"
	case Astronomical:
		return "astronomical"
	case Field:
		return "field"
	}
	return "unknown"
}
