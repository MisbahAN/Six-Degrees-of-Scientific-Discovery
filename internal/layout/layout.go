// Package layout places a few thousand well-connected nodes on a plane, so the
// browser can show a faint map of the graph that a live search lights up.
package layout

import (
	"math"
	"math/rand/v2"
	"slices"
	"sort"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
)

// Point is a node with a position in [-1, 1] on both axes.
type Point struct {
	Node uint32
	X, Y float32
}

// Map is the backdrop: placed nodes and the edges among them, as indexes into Points.
type Map struct {
	Points []Point
	Edges  [][2]int
}

// Constellation takes the hubs best connected nodes, adds up to perHub of each
// hub's best connected neighbours, and lays them out with a force simulation.
// Astronomical objects are left out: there are over 100K and they are dull hubs.
// The result is the same every run.
func Constellation(g *graph.Graph, hubs, perHub, iterations int) Map {
	chosen := pickNodes(g, hubs, perHub)
	nodeToPoint := make(map[uint32]int, len(chosen))
	for i, n := range chosen {
		nodeToPoint[n] = i
	}
	var edges [][2]int
	for i, n := range chosen {
		for _, nb := range g.Neighbors(n) {
			if j, ok := nodeToPoint[nb.To]; ok && i < j {
				edges = append(edges, [2]int{i, j})
			}
		}
	}
	xs, ys := simulate(len(chosen), edges, iterations)
	// Strays beyond the percentile range belong to far-off islands; they would only stretch the map.
	var points []Point
	oldToNew := make(map[int]int, len(chosen))
	for i, n := range chosen {
		if math.Abs(float64(xs[i])) <= 1 && math.Abs(float64(ys[i])) <= 1 {
			oldToNew[i] = len(points)
			points = append(points, Point{Node: n, X: xs[i], Y: ys[i]})
		}
	}
	kept := edges[:0]
	for _, e := range edges {
		a, okA := oldToNew[e[0]]
		b, okB := oldToNew[e[1]]
		if okA && okB {
			kept = append(kept, [2]int{a, b})
		}
	}
	return Map{Points: points, Edges: kept}
}

func pickNodes(g *graph.Graph, hubs, perHub int) []uint32 {
	var candidates []uint32
	for i := range g.NodeCount() {
		if g.Node(uint32(i)).Type != graph.Astronomical {
			candidates = append(candidates, uint32(i))
		}
	}
	byDegree := func(nodes []uint32) {
		sort.Slice(nodes, func(a, b int) bool {
			da, db := g.Degree(nodes[a]), g.Degree(nodes[b])
			if da != db {
				return da > db
			}
			return nodes[a] < nodes[b]
		})
	}
	byDegree(candidates)
	top := candidates[:min(hubs, len(candidates))]
	seen := map[uint32]bool{}
	var chosen []uint32
	add := func(n uint32) {
		if !seen[n] {
			seen[n] = true
			chosen = append(chosen, n)
		}
	}
	for _, hub := range top {
		add(hub)
	}
	for _, hub := range top {
		var neighbors []uint32
		for _, nb := range g.Neighbors(hub) {
			if g.Node(nb.To).Type != graph.Astronomical && !seen[nb.To] {
				neighbors = append(neighbors, nb.To)
			}
		}
		byDegree(neighbors)
		for _, n := range neighbors[:min(perHub, len(neighbors))] {
			add(n)
		}
	}
	return chosen
}

// gravity pulls every node gently to the middle so lightly linked nodes do not drift out as spikes.
const gravity = 14.0

// simulate is Fruchterman-Reingold: every pair pushes apart, every edge pulls
// together, and the step shrinks as it settles.
// shortcut: all pairs are compared, which is fine up to a few thousand nodes.
func simulate(n int, edges [][2]int, iterations int) (xs, ys []float32) {
	rng := rand.New(rand.NewPCG(7, 11))
	x, y := make([]float64, n), make([]float64, n)
	for i := range x {
		x[i], y[i] = rng.Float64()*2-1, rng.Float64()*2-1
	}
	k := math.Sqrt(4 / float64(max(n, 1)))
	dx, dy := make([]float64, n), make([]float64, n)
	for it := range iterations {
		clear(dx)
		clear(dy)
		for i := range n {
			for j := i + 1; j < n; j++ {
				ddx, ddy := x[i]-x[j], y[i]-y[j]
				d2 := ddx*ddx + ddy*ddy + 1e-9
				push := k * k / d2
				dx[i], dy[i], dx[j], dy[j] = dx[i]+ddx*push, dy[i]+ddy*push, dx[j]-ddx*push, dy[j]-ddy*push
			}
		}
		for _, e := range edges {
			ddx, ddy := x[e[0]]-x[e[1]], y[e[0]]-y[e[1]]
			d := math.Sqrt(ddx*ddx+ddy*ddy) + 1e-9
			pull := d / k
			dx[e[0]], dy[e[0]], dx[e[1]], dy[e[1]] = dx[e[0]]-ddx*pull, dy[e[0]]-ddy*pull, dx[e[1]]+ddx*pull, dy[e[1]]+ddy*pull
		}
		for i := range n {
			dx[i] -= x[i] * k * gravity
			dy[i] -= y[i] * k * gravity
		}
		temp := 0.1 * (1 - float64(it)/float64(iterations))
		for i := range n {
			d := math.Sqrt(dx[i]*dx[i]+dy[i]*dy[i]) + 1e-9
			step := math.Min(d, temp)
			x[i] += dx[i] / d * step
			y[i] += dy[i] / d * step
		}
	}
	return normalize(x), normalize(y)
}

// normalize scales values so the 1st to 99th percentile spans [-1, 1]. A few
// strays land outside that range, so they do not squash the rest.
func normalize(v []float64) []float32 {
	if len(v) == 0 {
		return nil
	}
	sorted := slices.Clone(v)
	slices.Sort(sorted)
	lo, hi := sorted[len(sorted)/100], sorted[len(sorted)-1-len(sorted)/100]
	span := math.Max(hi-lo, 1e-9)
	out := make([]float32, len(v))
	for i, f := range v {
		out[i] = float32((f-lo)/span*2 - 1)
	}
	return out
}
