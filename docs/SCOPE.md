# Scope

Pick two scientific ideas, discoveries or scientists. See the shortest chain of real Wikidata relations between them, found live, hop by hop. A first-time visitor must get the point in 5 seconds.

Stack: Go, React, TypeScript, Docker, Wikidata SPARQL, WebSocket BFS streaming, a canvas graph. Cloud Run is the deploy target.

## Locked answers (Misbah, 2026-12-23)
- Backend runs **local** for now. Docker image is built and run locally, Cloud Run-ready. Deploy comes last and only when Misbah says so.
- Frontend goes to the free `*.vercel.app` address. `sixdegrees.misbahan.com` can come later (Misbah controls DNS).
- Repo is **private** until launch. Claude may merge its own PRs once CI is green (squash). Branch protection on (GitHub Pro).
- **No AI explanations** in v1. The app has no AI dependency.
- Everything free. Ask before anything paid.

## Accepted defaults (recommended answers, accepted by Misbah)
- Graph lives in memory. No database.
- Graph is rebuilt monthly (GitHub Action), versioned, and published as a GitHub Release file. Not in git, no LFS.
- Dark theme only (the glow does not work on white). Fully responsive.
- Observability: structured logs, `/healthz`, `/readyz`. Sentry free tier and Vercel Analytics are added at deploy time. No OpenTelemetry in v1.
- CI: lint, vet, tests with race detector, build, and the attribution check. No banned-words check.
- Wikidata `User-Agent` names the project and its GitHub issues URL, not an email.
- Load test uses k6 against the local backend and is labelled "simulated users, local machine".

## v1 features
1. Search two ideas with fast autocomplete.
2. Live search: levels stream over a WebSocket (one message per BFS level, never per node). Up to 700 nodes per round are drawn as a full-width graph growing from both ends until the two sides meet; the answer is the path itself, shown as portraits and tiles with the relation between each step. Hovering the graph names a dot, a tap does the same on phones. (Redesigned 2026-12-26: the dot columns and the Explore view are gone.)
3. The final path stands out. Each hop names its relation in plain words.
4. Click a node for details and sources (Wikidata link, description, year).
5. Shareable URLs, example pairs, surprise-me.
6. Loading, empty, no-path and error states.
7. **How it works** page: interactive and visual. Where the data comes from (Wikidata), how the graph is built, how a search runs. The "network" is described accurately as a graph of ideas, no machine learning.
8. Keyboard friendly, reduced motion respected.

Later: AI explanation of a path, accounts, saved paths, exploring beyond the path.

## Data (verified against Wikidata on 2026-12-23)
Relations (real properties, not invented):

| Property | Label | Shown as |
|---|---|---|
| P61 | discoverer or inventor | discovered / invented by |
| P737 | influenced by | influenced by |
| P1066 | student of | student of |
| P184 | doctoral advisor | doctoral advisor |
| P101 | field of work | works in field |
| P361 | part of | part of |
| P279 | subclass of | is a kind of |
| P2579 | studied by | studied by |
| P138 | named after | named after |

Considered and left out for now: P941 inspired by (creative works, noisy), P800 notable work (links people to books and art).

Node types: `person`, `discovery` (theories, laws, inventions, concepts, effects, elements, astronomical objects), `field`. Reported separately: discoveries vs people vs fields, and discoveries split into science and technology vs astronomical objects.

**Honesty note on "50K+ discoveries".** About 106K of Wikidata's items with a discoverer (P61) are asteroids, and thousands more are galaxies and exoplanets. They are real discoveries but they inflate the count. The build reports the total, and the count with astronomical objects excluded, side by side. The README quotes both.

## Search and edge direction
- Each edge is stored with its real direction (`Newton` influenced by `Galileo` is `Newton → Galileo`).
- **Search treats edges as undirected.** A chain of ideas is useful both ways, and a directed search would find no path for many pairs.
- **Display keeps the real direction.** Each hop reads in its true sense ("influenced by" or the reverse, "influenced"), so the story stays accurate.
- Shortest path = fewest hops. Ties are broken by preferring human-curated relations over `part of` and `subclass of`, which are less interesting.

## Numbers to hit (measured, saved under `bench/`)
- 50K+ discoveries in the graph, counted separately from people and fields.
- 70% faster queries: baseline is plain BFS on adjacency lists in maps, optimized is bidirectional BFS on a compact CSR graph. Same data, same machine.
- 1,000+ users: k6 with 1,000+ simulated concurrent users on the local backend. Not real users.
- Targets (to be tuned after the first measurement): path P50 < 5 ms, P95 < 50 ms, P99 < 150 ms; memory < 300 MB; first load < 2 s on broadband; 60 fps on the graph view for paths up to 12 hops.
If a target is missed, the README states the real number.

## Decisions log
- 2026-12-23: Module path `github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery`. Layout follows `once`: `cmd/`, `internal/`, `web/`.
- 2026-12-23: Initial commit goes straight to `main` because an empty repo cannot hold a PR. Everything after goes through PRs.
- 2026-12-25: Site redesigned around the path as the hero. First screen shows a saved real path (`web/src/savedPaths.json`, from graph 9a0d09d30ced) so it needs no server. One font (Hanken Grotesk), black and white, blue and red only for the two sides of a search.
- 2026-12-26: Site is dark only. How it works reuses the homepage round-by-round graph. Share image is `web/public/og-share.png` (new name so link previews refresh).
