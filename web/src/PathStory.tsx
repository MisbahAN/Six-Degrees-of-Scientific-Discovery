import { useState, useSyncExternalStore } from "react";
import type { ApiNode, FoundPath } from "./api";
import type { Portrait } from "./portraits";
import { initials, relationWords, years } from "./relations";

interface Props {
  path: FoundPath;
  animate: boolean;
  portraits: Map<string, Portrait>;
  selected: string | null;
  onSelect(node: ApiNode): void;
}

// PathStory is the answer: one ordered list, read as "A was influenced by B, who influenced C".
export function PathStory({ path, animate, portraits, selected, onSelect }: Props) {
  const count = path.nodes.length;
  const row = useFits(count);
  return (
    <ol
      className={`story${row ? " row" : ""}${animate ? " enter" : ""}`}
      data-count={count}
      aria-label="The path"
    >
      {path.nodes.map((node, i) => {
        const hop = path.hops[i];
        return (
          <li key={node.id} style={{ "--i": i } as React.CSSProperties}>
            <button
              type="button"
              className="step"
              data-side={i === 0 ? "start" : i === count - 1 ? "end" : undefined}
              aria-pressed={selected === node.id}
              onClick={() => onSelect(node)}
            >
              <Tile node={node} portrait={portraits.get(node.id)} />
              <span className="caption">
                {node.type === "person" && <b>{node.label}</b>}
                <small>{caption(node)}</small>
              </span>
            </button>
            {hop && (
              <p className="relation">
                <span>{relationWords(hop.phrase)}</span>
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// The initials are always there; a photo fades in over them, so the tile never changes size.
function Tile({ node, portrait }: { node: ApiNode; portrait?: Portrait }) {
  const [loaded, setLoaded] = useState(false);
  if (node.type === "person") {
    return (
      <span className="tile person" aria-hidden="true">
        {initials(node.label)}
        {portrait && (
          <img
            src={portrait.src}
            alt=""
            width={120}
            height={150}
            decoding="async"
            referrerPolicy="no-referrer"
            data-loaded={loaded}
            onLoad={() => setLoaded(true)}
          />
        )}
      </span>
    );
  }
  return <span className="tile idea">{node.label}</span>;
}

const typeWord: Record<string, string> = {
  discovery: "discovery",
  astronomical: "astronomical object",
  field: "field",
};

function caption(node: ApiNode): string {
  return node.type === "person" ? years(node) : [typeWord[node.type], years(node)].filter(Boolean).join(", ");
}

// A path reads as one row only when it fits the width; otherwise it stacks. It never scrolls sideways.
function useFits(count: number): boolean {
  const query = count <= 4 ? "(min-width: 880px)" : count <= 6 ? "(min-width: 1180px)" : "(max-width: 0px)";
  return useSyncExternalStore(
    (notify) => {
      const list = matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => matchMedia(query).matches,
  );
}
