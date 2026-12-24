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
| Plain | 8,316 µs | 22,317 µs | 26,379 µs | 9,244 µs |
| Two-sided | 370 µs | 2,209 µs | 2,939 µs | 577 µs |

Two-sided is 93.8% faster by mean and 95.5% faster at the median.

## Load and memory
- Snapshot load: 610 ms. Heap after load and a GC: 61 MB.
- Graph: 301,082 nodes, 446,225 links, version `9a0d09d30ced`.

Hardware: Apple M3, 8 cores, 16 GB, macOS, Go 1.27.5.

## Load test (simulated users)
Run: start the server with raised limits (`-rate 1000000 -burst 1000000`, otherwise the per-client rate limit stops a single-machine test), then `go run ./cmd/loadtest -users 1000 -duration 40s`.

- 1,000 simulated users ramped up over 5 s. Each repeats: fetch a random pair, open a WebSocket, stream the search to its answer, wait 1 to 3 s.
- 40 s run: 19,199 searches, 0 failed.
- Time for one whole visit (pair request, socket handshake, search, answer): P50 1.6 ms, P95 27.4 ms, P99 276.5 ms.
- These are simulated users, not real visitors. Server and load generator shared one machine (Apple M3, 8 cores, 16 GB), so the server had less CPU than it would alone.
- The server is local; a deployed one adds network time.
