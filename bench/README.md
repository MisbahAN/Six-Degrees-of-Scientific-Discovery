# Benchmarks

Run: `go run ./cmd/bench -machine "<hardware>"` (needs `data/graph/graph.jsonl.gz`, see `cmd/build`). Results: `results.json`.

## Search: plain vs two-sided
- Same graph, same 2,000 random connected pairs (seeded), same machine, same process, one after the other.
- Baseline: `ShortestPathPlain`, a one-sided breadth-first search with a map for visited nodes.
- Optimized: `ShortestPath`, two-sided search on the compact array graph.
- Every pair is checked: both return the same number of hops (0 mismatches).
- Pairs are random people, fields and non-astronomical discoveries, not what visitors will pick. Real use may differ.
- The server was running on the same machine during the run, so absolute times are slightly noisy; the ratio is the point.

| | P50 | P95 | P99 | Mean |
|---|---|---|---|---|
| Plain | 8,442 µs | 22,266 µs | 30,981 µs | 9,382 µs |
| Two-sided | 131 µs | 537 µs | 1,174 µs | 202 µs |

Two-sided is 97.8% faster by mean and 98.4% faster at the median. It reuses its work space between searches instead of allocating one per search.

## Load and memory
- Snapshot load: 710 ms. Heap after load and a GC: 61 MB.
- Graph: 301,082 nodes, 446,225 links, version `9a0d09d30ced`.

Hardware: Apple M3, 8 cores, 16 GB, macOS, Go 1.27.5.

## Load test (simulated users)
Run: start the server with raised limits (`-rate 1000000 -burst 1000000`, otherwise the per-client rate limit stops a single-machine test), then `go run ./cmd/loadtest -users 1000 -duration 40s`.

- 1,000 simulated users ramped up over 5 s. Each repeats: fetch a random pair, open a WebSocket, stream the search to its answer, wait 1 to 3 s.
- 40 s run: 19,282 searches, 0 failed. Each search streams its rounds of up to 700 nodes, as the live site does.
- Time for one whole visit (pair request, socket handshake, search, answer): P50 1.1 ms, P95 2.8 ms, P99 4.6 ms.
- These are simulated users, not real visitors. Server and load generator shared one machine (Apple M3, 8 cores, 16 GB), so the server had less CPU than it would alone.
- The server is local; a deployed one adds network time.

## Six steps
Run: `go run ./cmd/reach` (needs `data/graph/graph.jsonl.gz` and `web/public/names.json`).

- Picks 1,000 random pairs, with a seeded generator, from the 5,000 well-known names the site suggests offline, then finds the shortest path between each pair on the full graph (301,082 nodes).
- Seed 1: 961 of the 1,000 pairs connect at all, and 821 (82.1%) connect in 6 steps or fewer. The longest path was 12 steps. Pairs with no path count as not connected.
- Seeds 2 and 3 gave 80.5% and 82.9%, so the figure moves by about a point between samples.
- This is the shortest path in steps, not the hub-avoiding path the site prefers, which can be one step longer.
- The names are ranked by Wikipedia languages, so they are the famous end of the graph. Random nodes would score lower.

## Numbers moved from the README
All on an Apple M3, 8 cores, 16 GB, Go 1.27.5, unless stated.

| What | Result |
|---|---|
| Graph | 301,082 nodes, 446,225 links (snapshot `9a0d09d30ced`) |
| People / fields / discoveries | 160,471 / 11,825 / 128,786 |
| Discoveries without astronomical objects | 22,015 (the other 106,771 are mostly asteroids) |
| Snapshot load, heap after load | 710 ms, 61 MB |
| Search, two-sided vs plain | 97.8% faster by mean, 98.4% at the median (2,000 random pairs, same machine, 0 hop mismatches) |
| Search, mean, plain vs two-sided | 9,382 µs vs 202 µs, which is 46x |
| Two-sided search latency | P50 131 µs, P95 0.54 ms, P99 1.2 ms |
| Load test | 1,000 simulated users, 40 s, 19,282 whole visits, 0 failed; P50 1.1 ms, P95 2.8 ms, P99 4.6 ms |

The load test runs on the same machine as the server and uses simulated users, not real visitors. Random pairs are not what visitors will choose.

## Web page numbers
Measured on a production build served locally (redone 2026-12-26 for the new graph), with Lighthouse mobile and its simulated throttling. They are not from the live site over a real network.

| What | Result |
|---|---|
| Lighthouse (performance, accessibility, best practices, SEO) | 96 / 100 / 100 / 100 |
| Largest contentful paint | 2.3 s |
| Cumulative layout shift | 0.001 |
| First-load JavaScript | 86.5 KB gzip |
| Frame rate while the graph plays | 60 fps; 59.7 fps with a 4x CPU slowdown (headless Chromium with GPU rasterization, 1280x800, Apple M3). 47 fps at 4x without GPU rasterization |

## Cold start on the live site
One real measurement on 2026-12-25: the backend had been idle for more than 15 minutes. Opening a shared link showed both names after 1.8 s, the server answered its health check after 36.3 s, and the path showed after 38.9 s. This is Render's free plan, from a Mac on a home connection, one run.

## Not measured
Frame rate on a real phone. Example pairs on the site are hand-picked (five saved paths), and "Surprise me" picks from 50 well-known scientists and ideas whose 1,225 pairs were all checked to have a path.
