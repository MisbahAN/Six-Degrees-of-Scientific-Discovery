import type { ApiNode } from "./api";
import type { SearchState } from "./useSearch";

interface Props {
  state: SearchState;
  selected: string | null;
  onSelect(node: ApiNode): void;
  onRetry(): void;
}

// PathPanel is the answer: the chain of ideas, with the real relation on each link.
export function PathPanel({ state, selected, onSelect, onRetry }: Props) {
  if (state.phase === "idle") return null;
  return (
    <section className="panel" aria-label="Result">
      <p className="status" role="status" aria-live="polite">
        {message(state)}
      </p>
      {state.phase === "found" && (
        <ol className="chain">
          {state.path.nodes.map((node, i) => {
            const hop = state.path.hops[i];
            return (
              <li key={node.id}>
                <button
                  type="button"
                  className={`stop ${i === 0 || i === state.path.nodes.length - 1 ? "end" : ""}`}
                  aria-pressed={selected === node.id}
                  onClick={() => onSelect(node)}
                >
                  <b>{node.label}</b>
                  <small>{[node.type, node.year || null].filter(Boolean).join(" · ")}</small>
                </button>
                {hop && (
                  <span className="hop" title={`Wikidata ${hop.property}`}>
                    {hop.phrase}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {(state.phase === "no_path" || state.phase === "error") && (
        <button type="button" className="ghost" onClick={onRetry}>
          {state.phase === "error" ? "Try again" : "Pick other ideas"}
        </button>
      )}
    </section>
  );
}

function message(state: SearchState): string {
  switch (state.phase) {
    case "searching":
      return state.depth === 0
        ? "Searching…"
        : `Searching · step ${state.depth} · ${state.explored.toLocaleString()} ideas explored`;
    case "found": {
      const hops = state.path.hops.length;
      return `${hops} ${hops === 1 ? "hop" : "hops"} · ${state.path.visited.toLocaleString()} ideas explored · ${formatMs(state.path.millis)}`;
    }
    case "no_path":
      return `No chain connects these two in the data we hold (${state.visited.toLocaleString()} ideas checked).`;
    case "error":
      return state.message;
    case "idle":
      return "";
  }
}

function formatMs(ms: number): string {
  return ms < 1 ? "under 1 ms" : `${Math.round(ms)} ms`;
}
