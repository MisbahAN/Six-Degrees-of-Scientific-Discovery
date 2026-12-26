# Scope

Pick two scientific ideas, discoveries or scientists. See the shortest chain of real Wikidata relations between them, found live and drawn as it grows from both ends.

## What exists
- **Stack:** Go server, React and TypeScript site, Wikidata as the only data source. The backend runs on Render's free plan and the site on Vercel. There is no database and no AI.
- **Graph:** built once with `cmd/build` into a versioned snapshot, published as a GitHub release and held in memory by the server. It is rebuilt by hand, not on a schedule.
- **Search:** two-sided breadth-first search over undirected edges. Every hop is shown in its real direction. A chain that avoids broad hubs like "physics" is preferred when it is at most one hop longer.
- **Live search:** one WebSocket message per round, up to 700 nodes each. The path is found first, so its nodes are always in the picture.
- **Site:** a dark, full-width search graph, portraits and relation words for the path, a details panel with sources, shareable links, example pairs, Surprise me, and a How it works page. Name suggestions work offline from `web/public/names.json`.
- **Not in v1:** accounts, saved paths, AI explanations.

## Relations used
| Property | Shown as |
|---|---|
| P61 discoverer or inventor | discovered / invented by |
| P737 influenced by | influenced by |
| P1066 student of | student of |
| P184 doctoral advisor | doctoral advisor |
| P101 field of work | works in |
| P361 part of | part of |
| P279 subclass of | kind of |
| P2579 studied by | studied by |
| P138 named after | named after |

Left out: P941 inspired by (creative works, noisy) and P800 notable work (links people to books and art).

## Rules
- Every number on the site or in the README is measured, with the hardware stated (see `bench/README.md`).
- Load tests use simulated users and say so.
- About 106K discoveries are asteroids and other astronomical objects. They are counted apart, and the graph keeps them.
- Wikidata requests send a `User-Agent` naming the project and its GitHub issues page, not an email.
