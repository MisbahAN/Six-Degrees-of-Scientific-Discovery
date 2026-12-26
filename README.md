# Six Degrees of Scientific Discovery

Pick two scientists or ideas and see the shortest chain of real links between them.

**[Try it live](https://six-degrees-of-scientific-discovery.vercel.app)**

![Marie Curie to Niels Bohr in three steps](docs/img/demo.gif)

## Why I built it

It started with two Veritasium videos, [Can you really reach anyone in 6 steps?](https://www.youtube.com/watch?v=CYlon2tvywA) and [The Science of Six Degrees of Separation](https://www.youtube.com/watch?v=TcxZSmzPw8k). They show how any two people can be linked through about six others. I wanted to see if that holds for scientific discoveries too.

I tried 1,000 random pairs of well-known names, and 82.1% connected in six steps or fewer. See [how it was measured](bench/README.md#six-steps).

Every link is a real statement from Wikidata, like "influenced by" or "taught". There's no AI and no guessing. [UptimeRobot](https://uptimerobot.com) checks the server every 5 minutes, which also keeps it awake.

## How it works

1. **Build the graph.** A Go job pulls nine kinds of links from Wikidata and saves them as one file.
2. **Search from both ends.** The server holds the graph in memory and runs a two-sided breadth-first search. It stops when the two sides meet.
3. **Stream it live.** Each round goes to the browser over a WebSocket, and the search is drawn as it grows from both ends until the two sides meet.

**Built with** Go, React, TypeScript, WebSockets and a canvas graph. Hosted on Render and Vercel.

## Numbers

| | |
|---|---|
| Graph | 301,082 ideas, 446,225 links |
| Median search | 131 µs |
| Compared to a one-sided search | 46x faster on average |
| Load test | 1,000 simulated users, 0 failed searches |

Measured on an Apple M3 with 16 GB, without network time. See [how it was tested](bench/README.md).

## Run it

You need Go and Node.js.

```bash
# get the graph (9 MB)
mkdir -p data/graph
curl -L https://github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/releases/download/snapshot-9a0d09d30ced/graph.jsonl.gz -o data/graph/graph.jsonl.gz

# start the server
go run ./cmd/server -snapshot data/graph/graph.jsonl.gz

# in a second terminal, start the site
cd web && npm ci && npm run dev
```

Run `make check` for the tests. To host your own, see [the deploy guide](docs/DEPLOY.md).

## Limits

- It only knows nine kinds of links, and Wikidata is missing plenty.
- Some chains pass through broad fields like physics, so they're less interesting.

## License

MIT. Data from Wikidata (CC0). Photos from Wikimedia Commons, credited in the app.
