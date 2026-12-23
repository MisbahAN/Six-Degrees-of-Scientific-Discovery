package build

import (
	"fmt"
	"sort"
	"strconv"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
)

// Stats counts what is in a graph. Discoveries are reported with and without
// astronomical objects, because Wikidata holds over 100K asteroids and they
// would otherwise dominate the headline number.
type Stats struct {
	Nodes                int            `json:"nodes"`
	Edges                int            `json:"edges"`
	People               int            `json:"people"`
	Fields               int            `json:"fields"`
	Discoveries          int            `json:"discoveries"`
	DiscoveriesExclAstro int            `json:"discoveriesExclAstro"`
	AstronomicalObjects  int            `json:"astronomicalObjects"`
	EdgesByRelation      map[string]int `json:"edgesByRelation"`
	LargestComponent     int            `json:"largestComponent"`
}

// Assemble classifies nodes, drops what cannot be shown, and builds the graph.
// A node needs an English label. Edges to dropped nodes go too, and so do nodes
// left with no edge. Nodes are added in Q-number order so the same input
// always gives the same graph.
func Assemble(edges []RawEdge, idToInfo map[string]Info) (*graph.Graph, Stats, error) {
	fieldIDs := map[string]bool{}
	for _, e := range edges {
		if e.Relation == graph.FieldOfWork || e.Relation == graph.StudiedBy {
			fieldIDs[e.Target] = true
		}
	}
	usable := func(id string) bool {
		info := idToInfo[id]
		return info.Label != "" && info.Label != id
	}
	hasEdge := map[string]bool{}
	for _, e := range edges {
		if usable(e.Source) && usable(e.Target) {
			hasEdge[e.Source], hasEdge[e.Target] = true, true
		}
	}
	ids := make([]string, 0, len(hasEdge))
	for id := range hasEdge {
		ids = append(ids, id)
	}
	sort.Slice(ids, func(i, j int) bool { return qNumber(ids[i]) < qNumber(ids[j]) })

	b := graph.NewBuilder()
	for _, id := range ids {
		info := idToInfo[id]
		b.AddNode(graph.Node{
			ID: id, Label: info.Label, Description: info.Description, Year: info.Year,
			Type: classify(info, fieldIDs[id]),
		})
	}
	for _, e := range edges {
		if !hasEdge[e.Source] || !hasEdge[e.Target] || !usable(e.Source) || !usable(e.Target) {
			continue
		}
		if err := b.AddEdge(e.Source, e.Target, e.Relation); err != nil {
			return nil, Stats{}, fmt.Errorf("edge %s -> %s: %w", e.Source, e.Target, err)
		}
	}
	g := b.Build()
	return g, ComputeStats(g), nil
}

func classify(info Info, isField bool) graph.NodeType {
	switch {
	case info.Human:
		return graph.Person
	case info.Astronomical:
		return graph.Astronomical
	case isField:
		return graph.Field
	default:
		return graph.Discovery
	}
}

func qNumber(id string) int {
	n, _ := strconv.Atoi(id[1:])
	return n
}

// ComputeStats counts nodes by type, edges by relation, and the largest connected group.
func ComputeStats(g *graph.Graph) Stats {
	s := Stats{Nodes: g.NodeCount(), Edges: g.EdgeCount(), EdgesByRelation: map[string]int{}}
	for i := range g.NodeCount() {
		switch g.Node(uint32(i)).Type {
		case graph.Person:
			s.People++
		case graph.Field:
			s.Fields++
		case graph.Astronomical:
			s.AstronomicalObjects++
		case graph.Discovery:
			s.DiscoveriesExclAstro++
		}
	}
	s.Discoveries = s.DiscoveriesExclAstro + s.AstronomicalObjects

	parent := make([]uint32, g.NodeCount())
	for i := range parent {
		parent[i] = uint32(i)
	}
	find := func(x uint32) uint32 {
		for parent[x] != x {
			parent[x] = parent[parent[x]]
			x = parent[x]
		}
		return x
	}
	g.ForEachEdge(func(source, target uint32, rel graph.Relation) {
		s.EdgesByRelation[rel.Property()]++
		parent[find(source)] = find(target)
	})
	size := map[uint32]int{}
	for i := range parent {
		root := find(uint32(i))
		size[root]++
		s.LargestComponent = max(s.LargestComponent, size[root])
	}
	return s
}
