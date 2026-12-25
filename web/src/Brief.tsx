import { RoundsDemo } from "./graph/RoundsDemo";
import { Link } from "./Link";
import measured from "./measured.json";

// Brief is the short explanation under the answer: the same graph, one round at a time.
export function Brief() {
  return (
    <section className="brief wrap" aria-labelledby="brief-title">
      <h2 id="brief-title">How a search runs</h2>
      <RoundsDemo />
      <ol>
        <li>The search starts at both ideas at once.</li>
        <li>Each side grows one step at a time. A round is everything one more step reached.</li>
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
