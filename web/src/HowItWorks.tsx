import { BfsDemo } from "./BfsDemo";

export function HowItWorks() {
  return (
    <article className="how">
      <a href="#map" className="back">
        ← Back to the map
      </a>
      <h1>How it works</h1>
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
