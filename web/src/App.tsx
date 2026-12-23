import { useEffect, useState } from "react";
import { GraphCanvas } from "./GraphCanvas";
import type { Scene } from "./scene";
import { parsePair } from "./urlState";
import { useSearch } from "./useSearch";

export function App() {
  const [scene, setScene] = useState<Scene | null>(null);
  const { state, run } = useSearch(scene);

  useEffect(() => {
    const pair = parsePair(location.search);
    if (scene && pair) run(pair.from, pair.to);
  }, [scene, run]);

  return (
    <main className="stage">
      <GraphCanvas onScene={setScene} />
      <header className="top">
        <b>Six Degrees of Science</b>
      </header>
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
