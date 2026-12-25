# Six Degrees of Scientific Discovery

Pick two scientific ideas, discoveries or scientists and see the shortest chain of real Wikidata relations between them. The search runs live and streams hop by hop, and the answer is the path itself: a portrait for each person, the relation in plain words between them.

**Live:** https://six-degrees-of-scientific-discovery.vercel.app (backend on Render's free plan: the first search after 15 idle minutes waits about a minute for it to wake.)

![Path from Einstein to Turing](docs/img/desktop.png)

<img src="docs/img/phone.png" alt="Phone layout" width="260"> <img src="docs/img/how-it-works.png" alt="A seven step path" width="420">

## How it works
- **Data:** a build step queries Wikidata SPARQL (worker pool, paging, rate limit, retries, cache) for nine real properties: student of, influenced by, field of work, part of, and others. It writes a versioned, gzipped snapshot.
- **Graph:** the server loads the snapshot into a compact in-memory graph. Links keep their real direction; search treats them as two-way.
- **Search:** two-sided breadth-first search, expanding the smaller side one level at a time. Checked against a plain one-sided search in tests.
- **API:** REST for search, details and examples. A WebSocket sends one message per level, sampled, so the whole graph is never sent.
- **Web:** React and TypeScript. The path is the page: portraits from Wikidata and Commons (open licences only, initials when there is none), relations in plain words. Long paths wrap onto rows. The Explore view, with sigma.js loaded only when opened, adds up to 12 linked ideas per step. "Surprise me" picks two of 50 well-known scientists and ideas, all checked to have a path. A "How it works" page explains each step with live numbers.

## Run it
```bash
go run ./cmd/build            # builds data/graph/graph.jsonl.gz from Wikidata (slow, cached)
go run ./cmd/server -snapshot data/graph/graph.jsonl.gz
cd web && npm ci && npm run dev
```
`make check` runs Go lint, race tests and the web checks. `make hooks` runs it before every push. Docker: `docker build -t six-degrees .` (32.5 MB image with the graph inside).

## Measured numbers
All on an Apple M3, 8 cores, 16 GB, Go 1.27.5. Scripts and raw results are in [`bench/`](bench/).

| What | Result |
|---|---|
| Graph | 301,082 nodes, 446,225 links (snapshot `9a0d09d30ced`) |
| People / fields / discoveries | 160,471 / 11,825 / 128,786 |
| Discoveries without astronomical objects | 22,015 (the other 106,771 are mostly asteroids) |
| Snapshot load, heap after load | 610 ms, 61 MB |
| Search, two-sided vs plain | 93.8% faster by mean, 95.5% at the median (2,000 random pairs, same machine, 0 hop mismatches) |
| Two-sided search latency | P50 370 µs, P95 2.2 ms, P99 2.9 ms |
| Web page, production build, Lighthouse mobile (simulated throttling) | 100 / 100 / 100 / 100, LCP 0.8 s, CLS 0, first-load JS 78.6 KB gzip |
| Load test | 1,000 simulated users, 40 s, 19,199 whole visits, 0 failed; P50 1.6 ms, P95 27 ms, P99 277 ms |

The load test runs on the same machine as the server and uses simulated users, not real visitors. Random pairs are not what visitors will choose.

## Deploy
- Backend: Render free plan, from `render.yaml` (Docker; the image downloads the graph snapshot from a GitHub release). Set `ALLOW_ORIGIN` to the site address.
- Frontend: Vercel, built with `VITE_API_URL` set to the backend address (`vercel deploy --prod` from `web/`).

## Known limits
- Shortest chains often pass through broad fields like "physics", so some are less story-like than others. Example pairs are hand-picked.
- Only nine Wikidata properties are used; many real links are missing.
- Page numbers come from a local production build, not the live site over a real network. Frame rate is not measured.
