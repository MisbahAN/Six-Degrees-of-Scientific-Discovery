import { useEffect, useState } from "react";
import type { ApiNode } from "./api";
import { GraphCanvas } from "./GraphCanvas";
import { SearchBar } from "./SearchBar";
import type { Scene } from "./scene";
import { pairToSearch, parsePair } from "./urlState";
import { useSearch } from "./useSearch";

export function App() {
  const [scene, setScene] = useState<Scene | null>(null);
  const { state, run } = useSearch(scene);
  const [initial, setInitial] = useState<{ from: ApiNode; to: ApiNode } | null>(null);

  const trace = (from: ApiNode, to: ApiNode) => {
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
      </header>
      <SearchBar busy={state.phase === "searching"} initial={initial} onTrace={trace} />
      <p className="status" role="status" aria-live="polite">
        {state.phase === "searching" &&
          `Level ${state.depth} · ${state.explored.toLocaleString()} ideas explored`}
        {state.phase === "found" &&
          `${state.path.hops.length} hops · ${state.path.visited.toLocaleString()} ideas explored`}
        {state.phase === "no_path" && "No connection found"}
        {state.phase === "error" && state.message}
      </p>
    </main>
  );
}
