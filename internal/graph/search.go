package graph

import (
	"context"
	"errors"
)

// ErrNoPath means the two nodes are not connected.
var ErrNoPath = errors.New("no path")

// Hop is one step of a path, read from the earlier node to the later one.
// Out is true when the stored edge points the way the path walks.
type Hop struct {
	Relation Relation
	Out      bool
}

// Path is the nodes of a shortest path with the hop between each pair.
type Path struct {
	Nodes []uint32
	Hops  []Hop
}

// Level reports the nodes one search side reached in one round.
// Parents[i] is the node that Reached[i] was found from.
type Level struct {
	FromStart bool
	Depth     int
	Reached   []uint32
	Parents   []uint32
}

// Result is a path plus how much work finding it took.
type Result struct {
	Path    Path
	Visited int
}

const unseen = -1

// ShortestPath finds a shortest path with a search from both ends. It expands
// the side with the smaller frontier one whole level at a time and calls
// onLevel (if not nil) after each level. It checks ctx between levels and
// every few thousand nodes.
func (g *Graph) ShortestPath(ctx context.Context, from, to uint32, onLevel func(Level)) (Result, error) {
	return g.search(ctx, from, to, onLevel, nil)
}

// hubDegree is the link count above which a node counts as a hub.
const hubDegree = 1000

// ShortestPathAvoidingHubs prefers a path that does not pass through hubs
// like "physics", which connect almost everything and tell little. It uses
// such a path when it is at most one hop longer than the true shortest one;
// otherwise it returns the shortest path.
func (g *Graph) ShortestPathAvoidingHubs(ctx context.Context, from, to uint32, onLevel func(Level)) (Result, error) {
	plain, err := g.search(ctx, from, to, nil, nil)
	if err != nil {
		return g.search(ctx, from, to, onLevel, nil) // no path: still stream the levels
	}
	isHub := func(v uint32) bool { return g.Degree(v) > hubDegree }
	if calm, err := g.search(ctx, from, to, nil, isHub); err == nil && len(calm.Path.Hops) <= len(plain.Path.Hops)+1 {
		return g.search(ctx, from, to, onLevel, isHub)
	}
	return g.search(ctx, from, to, onLevel, nil)
}

// search is ShortestPath that never walks through nodes for which blocked is
// true (the two ends are always allowed).
func (g *Graph) search(ctx context.Context, from, to uint32, onLevel func(Level), blocked func(uint32) bool) (Result, error) {
	if from == to {
		return Result{Path: Path{Nodes: []uint32{from}}, Visited: 1}, nil
	}
	sc := g.getScratch()
	defer g.putScratch(sc)
	dist, step := sc.dist, sc.step
	sc.touch(0, from)
	sc.touch(1, to)
	dist[0][from], dist[1][to] = 0, 0
	frontier := [2][]uint32{{from}, {to}}
	visited := 2

	for len(frontier[0]) > 0 && len(frontier[1]) > 0 {
		side := 0
		if len(frontier[1]) < len(frontier[0]) {
			side = 1
		}
		other := 1 - side
		depth := int(dist[side][frontier[side][0]]) + 1
		var next, parents, meets []uint32
		for i, u := range frontier[side] {
			if i%4096 == 0 && ctx.Err() != nil {
				return Result{}, ctx.Err()
			}
			for _, h := range g.Neighbors(u) {
				if dist[side][h.To] != unseen || (blocked != nil && h.To != from && h.To != to && blocked(h.To)) {
					continue
				}
				dist[side][h.To] = int32(depth)
				sc.touch(side, h.To)
				step[side][h.To] = stepOf(u, h)
				next = append(next, h.To)
				parents = append(parents, u)
				if dist[other][h.To] != unseen {
					meets = append(meets, h.To)
				}
			}
		}
		visited += len(next)
		frontier[side] = next
		if onLevel != nil {
			onLevel(Level{FromStart: side == 0, Depth: depth, Reached: next, Parents: parents})
		}
		if len(meets) > 0 {
			best := meets[0]
			for _, m := range meets[1:] {
				if dist[0][m]+dist[1][m] < dist[0][best]+dist[1][best] {
					best = m
				}
			}
			return Result{Path: g.assemble(best, from, to, step), Visited: visited}, nil
		}
	}
	return Result{}, ErrNoPath
}

// scratch is the work space of one search. It is as big as the graph, so it is
// kept between searches and only the nodes a search touched are reset.
type scratch struct {
	dist    [2][]int32
	step    [2][]step // how each node was reached
	touched [2][]uint32
}

func (sc *scratch) touch(side int, v uint32) { sc.touched[side] = append(sc.touched[side], v) }

func (g *Graph) getScratch() *scratch {
	if sc, ok := g.scratch.Get().(*scratch); ok {
		return sc
	}
	n := len(g.nodes)
	sc := &scratch{}
	for side := range sc.dist {
		sc.dist[side] = make([]int32, n)
		for i := range sc.dist[side] {
			sc.dist[side][i] = unseen
		}
		sc.step[side] = make([]step, n)
	}
	return sc
}

func (g *Graph) putScratch(sc *scratch) {
	for side := range sc.touched {
		for _, v := range sc.touched[side] {
			sc.dist[side][v] = unseen
		}
		sc.touched[side] = sc.touched[side][:0]
	}
	g.scratch.Put(sc)
}

// step remembers the neighbour a node was reached from and the edge between
// them, seen from the neighbour.
type step struct {
	parent uint32
	half   Neighbor
}

func stepOf(parent uint32, h Neighbor) step { return step{parent, h} }

func (g *Graph) assemble(meet, from, to uint32, steps [2][]step) Path {
	var head []uint32
	var headHops []Hop
	for v := meet; v != from; {
		s := steps[0][v]
		head = append(head, v)
		headHops = append(headHops, Hop{s.half.Rel, s.half.Out})
		v = s.parent
	}
	nodes := []uint32{from}
	var hops []Hop
	for i := len(head) - 1; i >= 0; i-- {
		nodes = append(nodes, head[i])
		hops = append(hops, headHops[i])
	}
	for v := meet; v != to; {
		s := steps[1][v]
		nodes = append(nodes, s.parent)
		// The backward search stored the edge from the parent's side;
		// walking forward we cross it from the other end.
		hops = append(hops, Hop{s.half.Rel, !s.half.Out})
		v = s.parent
	}
	return Path{Nodes: nodes, Hops: hops}
}

// ShortestPathPlain is the baseline: a one-sided breadth-first search that
// tracks visited nodes in a map, as a first implementation would. It exists
// to test and benchmark ShortestPath against.
func (g *Graph) ShortestPathPlain(from, to uint32) (Result, error) {
	if from == to {
		return Result{Path: Path{Nodes: []uint32{from}}, Visited: 1}, nil
	}
	parent := map[uint32]step{from: {parent: from}}
	queue := []uint32{from}
	for len(queue) > 0 {
		u := queue[0]
		queue = queue[1:]
		for _, h := range g.Neighbors(u) {
			if _, seen := parent[h.To]; seen {
				continue
			}
			parent[h.To] = stepOf(u, h)
			if h.To == to {
				return Result{Path: g.walkBack(parent, from, to), Visited: len(parent)}, nil
			}
			queue = append(queue, h.To)
		}
	}
	return Result{}, ErrNoPath
}

func (g *Graph) walkBack(parent map[uint32]step, from, to uint32) Path {
	var nodes []uint32
	var hops []Hop
	for v := to; v != from; v = parent[v].parent {
		s := parent[v]
		nodes = append(nodes, v)
		hops = append(hops, Hop{s.half.Rel, s.half.Out})
	}
	nodes = append(nodes, from)
	for i, j := 0, len(nodes)-1; i < j; i, j = i+1, j-1 {
		nodes[i], nodes[j] = nodes[j], nodes[i]
	}
	for i, j := 0, len(hops)-1; i < j; i, j = i+1, j-1 {
		hops[i], hops[j] = hops[j], hops[i]
	}
	return Path{Nodes: nodes, Hops: hops}
}
