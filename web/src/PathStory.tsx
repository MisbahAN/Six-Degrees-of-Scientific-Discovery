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
  const { row, tile } = useLayout(count);
  return (
    <ol
      className={`story${row ? " row" : ""}${animate ? " enter" : ""}`}
      data-count={count}
      style={{ "--tile": `${tile}px` } as React.CSSProperties}
      aria-label="The path"
    >
      {path.nodes.map((node, i) => {
        const hop = path.hops[i];
        return (
          <li key={node.id} style={{ "--i": i } as React.CSSProperties}>
            <button
              type="button"
              className="step"
              title={node.label}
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
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            data-loaded={loaded}
            onLoad={() => setLoaded(true)}
          />
        )}
      </span>
    );
  }
  return (
    <span className="tile idea">
      <span>{node.label}</span>
    </span>
  );
}

const typeWord: Record<string, string> = {
  discovery: "discovery",
  astronomical: "astronomical object",
  field: "field",
};

function caption(node: ApiNode): string {
  return node.type === "person" ? years(node) : [typeWord[node.type], years(node)].filter(Boolean).join(", ");
}

// The biggest tile each path length reads well at, and how much room a relation wants between tiles.
const maxTile: Record<number, number> = { 2: 176, 3: 176, 4: 176, 5: 152, 6: 128 };
const roomyGap = 128; // a relation fits on one line
const tightGap = 80; // it wraps, but the path still fits one row
const minTile = 120;

// A path reads as one row only when its tiles fit the width at a readable size, shrinking as it gets
// longer. Otherwise it stacks. It never scrolls sideways.
function useLayout(count: number): { row: boolean; tile: number } {
  const width = useSyncExternalStore(
    (notify) => {
      addEventListener("resize", notify);
      return () => removeEventListener("resize", notify);
    },
    () => innerWidth,
  );
  const room = Math.min(1120, width - 48);
  const cap = maxTile[count] ?? 0;
  const tileFor = (gap: number) => Math.min(cap, Math.floor((room - (count - 1) * gap) / count));
  const tile = tileFor(roomyGap) >= minTile ? tileFor(roomyGap) : tileFor(tightGap);
  return tile >= minTile ? { row: true, tile } : { row: false, tile: minTile };
}
