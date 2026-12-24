// Command bench times the plain one-sided search against the two-sided search
// on the same graph, same pairs, same machine, and writes the results.
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"math/rand/v2"
	"os"
	"runtime"
	"slices"
	"time"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/graph"
	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/snapshot"
)

type summary struct {
	P50, P95, P99, Mean time.Duration
}

type results struct {
	GraphVersion  string  `json:"graphVersion"`
	Nodes         int     `json:"nodes"`
	Edges         int     `json:"edges"`
	Pairs         int     `json:"pairs"`
	LoadMillis    float64 `json:"loadMillis"`
	HeapMB        float64 `json:"heapMB"`
	Plain         stats   `json:"plain"`
	Bidirectional stats   `json:"bidirectional"`
	FasterByMean  float64 `json:"fasterByMeanPercent"`
	FasterByP50   float64 `json:"fasterByP50Percent"`
	Mismatches    int     `json:"hopCountMismatches"`
	Machine       string  `json:"machine"`
}

type stats struct {
	P50us, P95us, P99us, MeanUs float64
}

func main() {
	file := flag.String("snapshot", "data/graph/graph.jsonl.gz", "graph snapshot")
	pairs := flag.Int("pairs", 2000, "random connected pairs to time")
	out := flag.String("out", "bench/results.json", "where to write the results")
	machine := flag.String("machine", "", "hardware description to record")
	flag.Parse()

	start := time.Now()
	f, err := os.Open(*file)
	if err != nil {
		log.Fatal(err)
	}
	g, meta, err := snapshot.Read(f)
	_ = f.Close()
	if err != nil {
		log.Fatal(err)
	}
	load := time.Since(start)
	runtime.GC()
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)

	rng := rand.New(rand.NewPCG(42, 1))
	var plain, fast []time.Duration
	var mismatches int
	for len(plain) < *pairs {
		from, to := uint32(rng.IntN(g.NodeCount())), uint32(rng.IntN(g.NodeCount()))
		if from == to || g.Node(from).Type == graph.Astronomical || g.Node(to).Type == graph.Astronomical {
			continue
		}
		t := time.Now()
		base, err := g.ShortestPathPlain(from, to)
		plainTime := time.Since(t)
		if err != nil {
			continue // not connected
		}
		t = time.Now()
		opt, err := g.ShortestPath(context.Background(), from, to, nil)
		fastTime := time.Since(t)
		if err != nil || len(opt.Path.Hops) != len(base.Path.Hops) {
			mismatches++
		}
		plain, fast = append(plain, plainTime), append(fast, fastTime)
	}

	p, b := summarize(plain), summarize(fast)
	res := results{
		GraphVersion: meta.Version, Nodes: g.NodeCount(), Edges: g.EdgeCount(), Pairs: len(plain),
		LoadMillis: float64(load.Microseconds()) / 1000, HeapMB: float64(mem.HeapAlloc) / 1e6,
		Plain: micro(p), Bidirectional: micro(b),
		FasterByMean: 100 * (1 - float64(b.Mean)/float64(p.Mean)),
		FasterByP50:  100 * (1 - float64(b.P50)/float64(p.P50)),
		Mismatches:   mismatches, Machine: *machine,
	}
	data, _ := json.MarshalIndent(res, "", "  ")
	if err := os.WriteFile(*out, append(data, '\n'), 0o644); err != nil {
		log.Fatal(err)
	}
	fmt.Println(string(data))
}

func summarize(d []time.Duration) summary {
	s := slices.Clone(d)
	slices.Sort(s)
	var total time.Duration
	for _, v := range s {
		total += v
	}
	at := func(q float64) time.Duration { return s[min(len(s)-1, int(q*float64(len(s))))] }
	return summary{at(0.50), at(0.95), at(0.99), total / time.Duration(len(s))}
}

func micro(s summary) stats {
	us := func(d time.Duration) float64 { return float64(d.Nanoseconds()) / 1000 }
	return stats{us(s.P50), us(s.P95), us(s.P99), us(s.Mean)}
}
