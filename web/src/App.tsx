import { useEffect, useState } from "react";
import type { ApiNode } from "./api";
import { HeroLines, Page } from "./Chrome";
import { GraphCanvas } from "./GraphCanvas";
import { HowItWorks } from "./HowItWorks";
import { NodeDetails } from "./NodeDetails";
import { PathPanel } from "./PathPanel";
import { SearchBar } from "./SearchBar";
import { Facts } from "./Stats";
import type { Scene } from "./scene";
import { pairToSearch, parsePair } from "./urlState";
import { useSearch } from "./useSearch";

export function App() {
  const [page, setPage] = useState(location.hash);
  useEffect(() => {
    const onHash = () => {
      setPage(location.hash);
      if (location.hash !== "#search") scrollTo(0, 0);
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  const onHow = page === "#how-it-works";
  return <Page onHow={onHow}>{onHow ? <HowItWorks /> : <Explorer />}</Page>;
}

function Explorer() {
  const [scene, setScene] = useState<Scene | null>(null);
  const { state, run, reset } = useSearch(scene);
  const [selected, setSelected] = useState<ApiNode | null>(null);
  const [initial, setInitial] = useState<{ from: ApiNode; to: ApiNode } | null>(null);

  const trace = (from: ApiNode, to: ApiNode) => {
    setSelected(null);
    history.pushState(null, "", pairToSearch({ from: from.id, to: to.id }));
    run(from.id, to.id);
  };

  // A shared link starts its search as soon as the map is ready.
  useEffect(() => {
    const pair = parsePair(location.search);
    if (scene && pair) run(pair.from, pair.to);
  }, [scene, run]);

  // The search streams the end points back; mirror them into the boxes.
  useEffect(() => {
    if (state.phase === "searching" || state.phase === "found" || state.phase === "no_path") {
      setInitial((prev) =>
        prev?.from.id === state.from.id && prev.to.id === state.to.id
          ? prev
          : { from: state.from, to: state.to },
      );
    }
  }, [state]);

  return (
    <main>
      <header className="hero" id="search">
        <HeroLines />
        <a className="pill" href="#how-it-works">
          <b>Live</b>
          <span>Searches real Wikidata relations</span>
          <i aria-hidden="true">→</i>
        </a>
        <h1>
          Six degrees of <em>scientific discovery</em>
        </h1>
        <p className="lede">
          Pick any two ideas, discoveries or scientists. See the shortest chain of real relations that
          connects them.
        </p>
        <SearchBar busy={state.phase === "searching"} initial={initial} onTrace={trace} />
      </header>
      <section className="window" aria-label="Map">
        <div className="window-bar" aria-hidden="true">
          <span />
          <span />
          <span />
          <small>constellation</small>
        </div>
        <div className="window-body">
          <GraphCanvas onScene={setScene} />
          <PathPanel
            state={state}
            selected={selected?.id ?? null}
            onSelect={setSelected}
            onRetry={() => (state.phase === "error" && initial ? trace(initial.from, initial.to) : reset())}
          />
          {selected && <NodeDetails node={selected} onClose={() => setSelected(null)} />}
        </div>
      </section>
      <Facts />
      <section className="bento" aria-label="What makes it different">
        <article>
          <small>Sourced</small>
          <h2>Every hop is a real statement</h2>
          <p>
            No guessing and no model. Each link is a Wikidata property, and every idea links back to its
            source page.
          </p>
        </article>
        <article>
          <small>Fast</small>
          <h2>Searched from both ends</h2>
          <p>
            The two sides grow towards each other, so the shortest chain turns up long before either side has
            covered much of the graph.
          </p>
        </article>
        <article>
          <small>Visible</small>
          <h2>Watch the search spread</h2>
          <p>
            The map lights up level by level as the server explores, until the two sides meet and the path
            appears.
          </p>
          <a href="#how-it-works">See how it works →</a>
        </article>
      </section>
    </main>
  );
}
