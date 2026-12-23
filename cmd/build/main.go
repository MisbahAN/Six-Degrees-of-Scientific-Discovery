// Command build fetches Wikidata and writes a versioned graph snapshot.
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"path/filepath"
	"sort"
	"time"

	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/build"
	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/snapshot"
	"github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/internal/wikidata"
)

const userAgent = "six-degrees-of-scientific-discovery/0.1 (https://github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/issues)"

func main() {
	out := flag.String("out", "data/graph/graph.jsonl.gz", "snapshot file to write")
	cache := flag.String("cache", "data/cache", "directory for cached Wikidata answers")
	pageSize := flag.Int("page", 50000, "rows per edge query page")
	infoBatch := flag.Int("info-batch", 300, "ids per label lookup")
	workers := flag.Int("workers", 3, "parallel requests; Wikidata allows a few")
	interval := flag.Duration("interval", time.Second, "minimum gap between request starts")
	flag.Parse()

	log := slog.New(slog.NewTextHandler(os.Stderr, nil))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	err := run(ctx, log, *out, *cache, *pageSize, *infoBatch, *workers, *interval)
	stop()
	if err != nil {
		log.Error("build failed", "err", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, log *slog.Logger, out, cache string, pageSize, infoBatch, workers int, interval time.Duration) error {
	client, err := wikidata.New(wikidata.Config{UserAgent: userAgent, CacheDir: cache, Interval: interval})
	if err != nil {
		return err
	}

	perQuery := make([][]build.RawEdge, len(build.Queries))
	idxs := make([]int, len(build.Queries))
	for i := range idxs {
		idxs[i] = i
	}
	err = wikidata.Each(ctx, workers, idxs, func(ctx context.Context, i int) error {
		q := build.Queries[i]
		rows, err := client.Paged(ctx, q.SPARQL, pageSize)
		if err != nil {
			return fmt.Errorf("%s: %w", q.Name, err)
		}
		for _, row := range rows {
			perQuery[i] = append(perQuery[i], build.RawEdge{
				Source: wikidata.EntityID(row["s"]), Target: wikidata.EntityID(row["o"]),
				Relation: q.Relation, Core: q.Core,
			})
		}
		log.Info("fetched edges", "query", q.Name, "rows", len(rows))
		return nil
	})
	if err != nil {
		return err
	}
	var raw []build.RawEdge
	for _, edges := range perQuery {
		raw = append(raw, edges...)
	}

	edges, ids := build.SelectEdges(raw)
	edges = build.DropLeafAdvisees(edges)
	nodeIDs := make([]string, 0, len(ids))
	seen := map[string]bool{}
	for _, e := range edges {
		for _, id := range []string{e.Source, e.Target} {
			if !seen[id] {
				seen[id] = true
				nodeIDs = append(nodeIDs, id)
			}
		}
	}
	sort.Strings(nodeIDs)
	log.Info("selected", "edges", len(edges), "nodes", len(nodeIDs))

	idToInfo, err := build.FetchInfo(ctx, client, nodeIDs, infoBatch, workers)
	if err != nil {
		return err
	}
	g, stats, err := build.Assemble(edges, idToInfo)
	if err != nil {
		return err
	}
	statsJSON, err := json.Marshal(stats)
	if err != nil {
		return err
	}

	if err := os.MkdirAll(filepath.Dir(out), 0o755); err != nil {
		return err
	}
	f, err := os.Create(out)
	if err != nil {
		return err
	}
	version, err := snapshot.Write(f, g, snapshot.Meta{
		BuiltAt: time.Now().UTC().Format(time.RFC3339), Source: "Wikidata SPARQL", Stats: statsJSON,
	})
	if err != nil {
		_ = f.Close()
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	log.Info("wrote snapshot", "file", out, "version", version, "stats", string(statsJSON))
	return nil
}
