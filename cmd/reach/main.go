// Command reach asks how many random pairs of well-known names are connected within a number of steps.
// The names are the ones the site suggests offline (web/public/names.json).
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"log"
	"math/rand/v2"
	"os"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/snapshot"
)

func main() {
	file := flag.String("snapshot", "data/graph/graph.jsonl.gz", "graph snapshot")
	names := flag.String("names", "web/public/names.json", "the well-known names")
	pairs := flag.Int("pairs", 1000, "random pairs to try")
	steps := flag.Int("steps", 6, "count pairs connected in this many steps or fewer")
	seed := flag.Uint64("seed", 1, "random seed")
	flag.Parse()

	f, err := os.Open(*file)
	if err != nil {
		log.Fatal(err)
	}
	g, _, err := snapshot.Read(f)
	_ = f.Close()
	if err != nil {
		log.Fatal(err)
	}
	raw, err := os.ReadFile(*names)
	if err != nil {
		log.Fatal(err)
	}
	var rows [][]any // [id, label, type, year, lifespan]
	if err := json.Unmarshal(raw, &rows); err != nil {
		log.Fatal(err)
	}
	var nodes []uint32
	for _, row := range rows {
		if idx, ok := g.Index(row[0].(string)); ok {
			nodes = append(nodes, idx)
		}
	}

	rng := rand.New(rand.NewPCG(*seed, 7))
	within, connected, total := 0, 0, 0
	longest := 0
	for total < *pairs {
		a, b := nodes[rng.IntN(len(nodes))], nodes[rng.IntN(len(nodes))]
		if a == b {
			continue
		}
		total++
		res, err := g.ShortestPath(context.Background(), a, b, nil)
		if errors.Is(err, graph.ErrNoPath) {
			continue
		} else if err != nil {
			log.Fatal(err)
		}
		connected++
		hops := len(res.Path.Hops)
		longest = max(longest, hops)
		if hops <= *steps {
			within++
		}
	}
	fmt.Printf("%d names, %d random pairs: %d connected at all, %d in %d steps or fewer (%.1f%%), longest %d steps\n",
		len(nodes), total, connected, within, *steps, 100*float64(within)/float64(total), longest)
}
