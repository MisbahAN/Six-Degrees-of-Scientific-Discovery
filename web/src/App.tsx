import { useEffect, useState } from "react";
import type { ApiNode } from "./api";
import { GraphCanvas } from "./GraphCanvas";
import { HowItWorks } from "./HowItWorks";
import { NodeDetails } from "./NodeDetails";
import { PathPanel } from "./PathPanel";
import { SearchBar } from "./SearchBar";
import type { Scene } from "./scene";
import { pairToSearch, parsePair } from "./urlState";
import { useSearch } from "./useSearch";

export function App() {
  const [page, setPage] = useState(location.hash);
  useEffect(() => {
    const onHash = () => setPage(location.hash);
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  return page === "#how-it-works" ? <HowItWorks /> : <Explorer />;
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
    <main className="stage">
      <GraphCanvas onScene={setScene} />
      <header className="top">
        <b>Six Degrees of Science</b>
        <a href="#how-it-works">How it works</a>
      </header>
      <SearchBar busy={state.phase === "searching"} initial={initial} onTrace={trace} />
      <PathPanel
        state={state}
        selected={selected?.id ?? null}
        onSelect={setSelected}
        onRetry={() => (state.phase === "error" && initial ? trace(initial.from, initial.to) : reset())}
      />
      {selected && <NodeDetails node={selected} onClose={() => setSelected(null)} />}
    </main>
  );
}
