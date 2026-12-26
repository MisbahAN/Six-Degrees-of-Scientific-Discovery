# Deploy

The live site is the frontend on Vercel and the backend on Render's free plan. The backend sleeps after 15 idle minutes, so the first search after that waits for it to wake. [UptimeRobot](https://uptimerobot.com) checks `/api/meta` every 5 minutes, which also keeps it awake.

## Backend (Render)
- Free plan, from `render.yaml`. It builds the `Dockerfile`, which downloads the graph snapshot from the GitHub release `snapshot-9a0d09d30ced`.
- Set `ALLOW_ORIGIN` to the site address.
- Docker by hand: `docker build -t six-degrees .` (32.5 MB image with the graph inside), then `docker run --rm -p 8080:8080 -e ALLOW_ORIGIN=http://localhost:5173 six-degrees`.

## Frontend (Vercel)
- Build from `web/` with `VITE_API_URL` set to the backend address. Without it the site cannot reach the backend.
- Vercel does not deploy from `main` by itself:

```bash
cd web
vercel deploy --prod --build-env VITE_API_URL=https://six-degrees-of-scientific-discovery.onrender.com
```

## Rebuilding the graph
`go run ./cmd/build` builds `data/graph/graph.jsonl.gz` from Wikidata. It is slow and cached. The server loads the file given by `-snapshot`.

## Checks before every push
`make hooks` runs `make check` (Go lint, race tests and the web checks) before every push.

## Keeping the server awake
- Add an HTTP(s) monitor in [UptimeRobot](https://uptimerobot.com) for `https://six-degrees-of-scientific-discovery.onrender.com/api/meta`, checking every 5 minutes.
- Running all day uses about 744 of the free plan's 750 instance hours in a 31-day month, so it fits, with no room for a second free service on the same account.
- Monitor `/api/meta`, never `/healthz` (content blockers drop health paths). Render still uses `/healthz` for its own check.
