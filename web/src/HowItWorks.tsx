import { useState } from "react";
import { Columns, total } from "./Columns";
import measured from "./measured.json";

const { example } = measured;
const levels = example.levels as { side: "start" | "end"; depth: number; reached: number }[];

const relations: [string, string][] = [
  ["Discoverer or inventor (P61)", "discovered or invented by"],
  ["Influenced by (P737)", "influenced by"],
  ["Student of (P1066)", "student of"],
  ["Doctoral advisor (P184)", "doctoral advisor"],
  ["Studied by (P2579)", "studied by"],
  ["Named after (P138)", "named after"],
  ["Field of work (P101)", "works in"],
  ["Part of (P361)", "part of"],
  ["Subclass of (P279)", "kind of"],
];

function Walkthrough() {
  const [step, setStep] = useState(0);
  const shown = levels.slice(0, step);
  const done = step > levels.length;
  const last = shown[shown.length - 1];
  const caption = done
    ? "The two sides touch. The steps between them are the path."
    : last
      ? `Step ${last.depth}: the ${last.side === "start" ? example.from : example.to} side reached ${last.reached.toLocaleString()} more ideas.`
      : `${example.from} is on the left and ${example.to} on the right. Each is one idea so far.`;
  return (
    <figure className="walk">
      <Columns levels={shown} closing={done} />
      <p className="totals">
        <span data-side="start">
          <b>{example.from}</b> {total(shown, "start").toLocaleString()} reached
        </span>
        <span data-side="end">
          {total(shown, "end").toLocaleString()} reached <b>{example.to}</b>
        </span>
      </p>
      <figcaption aria-live="polite">{caption}</figcaption>
      <p>
        <button type="button" className="outline" onClick={() => setStep(done ? 0 : step + 1)}>
          {done ? "Start over" : "Step"}
        </button>
      </p>
    </figure>
  );
}

export function HowItWorks() {
  return (
    <main id="main" className="prose wrap">
      <h1>How it works</h1>
      <p className="lede">
        There is no model and no guessing. A chain is a path through statements that people have written into
        Wikidata.
      </p>

      <h2>Where the data comes from</h2>
      <p>
        Wikidata is a free knowledge base that anyone can edit, shared under CC0. A build step asks it for
        pairs of ideas joined by nine kinds of statement, then saves them as one versioned file.
      </p>
      <dl>
        {relations.map(([property, shown]) => (
          <div key={property}>
            <dt>{property}</dt>
            <dd>shown as “{shown}”</dd>
          </div>
        ))}
      </dl>

      <h2>How the graph is built</h2>
      <p>
        Every item is a node and every statement a link. The current build, version {measured.graphVersion}{" "}
        from {measured.builtAt}, has {measured.nodes.toLocaleString()} nodes and{" "}
        {measured.edges.toLocaleString()} links: {measured.people.toLocaleString()} people,{" "}
        {measured.fields.toLocaleString()} fields and {measured.discoveries.toLocaleString()} discoveries. Of
        those discoveries, {measured.astronomicalObjects.toLocaleString()} are mostly asteroids, so only{" "}
        {measured.discoveriesWithoutAstronomical.toLocaleString()} are ideas, laws and inventions.
      </p>
      <p>
        Each link keeps its real direction, so a chain is worded the true way round: “was influenced by” or
        “influenced”. The search itself ignores direction, because a chain of ideas is useful both ways.
      </p>

      <h2>How a search runs</h2>
      <p>
        The search grows from both ends at once and stops when the two sides touch. That finds the fewest hops
        while looking at far fewer ideas than a search from one end. This is a real search, replayed step by
        step.
      </p>
      <Walkthrough />
      <p>
        On the live site the same columns appear as the server finds each step, and then the chain replaces
        them.
      </p>

      <h2>What it cannot do</h2>
      <ul>
        <li>It only knows the nine kinds of statement above, and Wikidata is missing many real links.</li>
        <li>
          The shortest chain often passes through a broad field like physics, so some chains read better than
          others.
        </li>
        <li>Photos come from Wikimedia Commons when the licence is clear. Otherwise you see initials.</li>
      </ul>

      <h2>How fast it is</h2>
      <p>
        The median search takes {measured.searchMedianMicros} microseconds, measured over{" "}
        {measured.searchPairs.toLocaleString()} random pairs on an {measured.machine}. It runs in memory and
        leaves out the network. Random pairs are not the pairs people will pick.
      </p>
    </main>
  );
}
