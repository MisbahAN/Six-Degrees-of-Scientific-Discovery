import { Link } from "./Link";
import measured from "./measured.json";
import { Columns } from "./Stage";

const { example } = measured;

// Brief is the short explanation under the answer: the same dot columns, with plain captions.
export function Brief() {
  return (
    <section className="brief wrap" aria-labelledby="brief-title">
      <h2 id="brief-title">How a search runs</h2>
      <figure>
        <Columns levels={example.levels as never} />
        <figcaption>
          {example.from} to {example.to}: {example.visited.toLocaleString()} ideas looked at, 4 hops.
        </figcaption>
      </figure>
      <ol>
        <li>The search starts at both ideas at once.</li>
        <li>Each side grows one step at a time. A column is everything one step reached.</li>
        <li>When the two sides touch, the steps between them are the shortest chain.</li>
      </ol>
      <p className="measured">
        The graph holds {measured.nodes.toLocaleString()} ideas and {measured.edges.toLocaleString()} links.
        The median search takes {measured.searchMedianMicros} microseconds, measured over{" "}
        {measured.searchPairs.toLocaleString()} random pairs in memory on an {measured.machine}, without the
        network. <Link to="/how-it-works">Read how it works.</Link>
      </p>
    </section>
  );
}
