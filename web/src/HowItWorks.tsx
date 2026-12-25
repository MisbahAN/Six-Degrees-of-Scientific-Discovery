import { BfsDemo } from "./BfsDemo";
import { type Box, Diagram } from "./Diagram";
import { Stats } from "./Stats";

const pipeline: Box[] = [
  {
    id: "ask",
    title: "Ask Wikidata",
    sub: "11 SPARQL queries",
    x: 10,
    y: 20,
    detail:
      "Each query asks for pairs joined by one real property, such as discoverer or doctoral advisor. Big answers are fetched in pages with a stable order.",
  },
  {
    id: "polite",
    title: "Stay polite",
    sub: "rate limit, retries",
    x: 210,
    y: 20,
    detail:
      "One request per second, backing off when Wikidata asks us to wait, and every answer is cached on disk so a rerun does not ask twice.",
  },
  {
    id: "clean",
    title: "Clean up",
    sub: "dedupe, validate",
    x: 410,
    y: 20,
    detail:
      "Only real item ids are kept. Duplicates, self links and nodes without an English label are dropped, so every idea on screen has a name.",
  },
  {
    id: "snap",
    title: "Snapshot",
    sub: "versioned file",
    x: 610,
    y: 20,
    detail:
      "The graph is written as one compressed file. Its version is a hash of its content, so the same data always gives the same version.",
  },
];

const architecture: Box[] = [
  {
    id: "wd",
    title: "Wikidata",
    sub: "the source",
    x: 10,
    y: 20,
    detail:
      "A public knowledge base. Every link on the map is a statement someone entered there, and each node links back to its Wikidata page.",
  },
  {
    id: "build",
    title: "Build job",
    sub: "Go",
    x: 210,
    y: 20,
    detail: "Runs the pipeline above. Run it again any time to refresh the data; nothing is edited by hand.",
  },
  {
    id: "server",
    title: "Search server",
    sub: "Go, in memory",
    x: 410,
    y: 20,
    detail:
      "Loads the snapshot into a compact array graph. Autocomplete and the two-sided search run from memory, with timeouts, rate limits and clean shutdown.",
  },
  {
    id: "web",
    title: "Your browser",
    sub: "React, sigma.js",
    x: 610,
    y: 20,
    detail:
      "Draws a faint map of the best connected ideas and lights up the search as each level arrives over a WebSocket. The whole graph is never sent to the browser.",
  },
];

export function HowItWorks() {
  return (
    <article className="how">
      <small className="eyebrow">Under the hood</small>
      <h1>
        How it <em>works</em>
      </h1>
      <section>
        <h2>Where the data comes from</h2>
        <p>
          Everything comes from Wikidata, the open knowledge base behind Wikipedia. We ask it only about real
          relations between ideas, people and fields, then turn the answers into a graph: a map where each
          idea is a dot and each relation is a line. It is a plain graph, not machine learning.
        </p>
        <Diagram
          label="How the data is built"
          boxes={pipeline}
          arrows={[
            ["ask", "polite"],
            ["polite", "clean"],
            ["clean", "snap"],
          ]}
          height={104}
        />
        <Stats />
      </section>
      <section>
        <h2>How it fits together</h2>
        <Diagram
          label="System architecture"
          boxes={architecture}
          arrows={[
            ["wd", "build"],
            ["build", "server"],
            ["server", "web"],
          ]}
          height={104}
        />
      </section>
      <section>
        <h2>How a search runs</h2>
        <p>
          The server grows a search from both ideas at once, always widening the smaller side by one step.
          When the two sides touch, the shortest chain is found, usually long before either side has covered
          much of the graph.
        </p>
        <BfsDemo />
        <p className="note">A toy graph for illustration. The numbers are for this drawing only.</p>
      </section>
    </article>
  );
}
