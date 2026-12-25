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

// PathStory is the answer: an ordered list, read as "A was influenced by B, who influenced C".
export function PathStory({ path, animate, portraits, selected, onSelect }: Props) {
  const count = path.nodes.length;
  const { perRow, tile, gap } = useLayout(count);
  const rows = Math.ceil(count / perRow);
  const wide = perRow > 1;

  const item = (node: ApiNode, i: number, showRelation: boolean) => {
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
        {hop && showRelation && (
          <p className="relation">
            <span>{relationWords(hop.phrase)}</span>
          </p>
        )}
      </li>
    );
  };

  const style = { "--tile": `${tile}px`, "--gap": `${gap}px` } as React.CSSProperties;
  const cls = `story${wide ? " row" : ""}${animate ? " enter" : ""}`;
  if (!wide) {
    return (
      <ol className={cls} data-count={count} style={style} aria-label="The path">
        {path.nodes.map((node, i) => item(node, i, true))}
      </ol>
    );
  }
  return (
    <div className="story-rows" data-dense={tile < 112} data-tight={gap < 120} style={style}>
      {Array.from({ length: rows }, (_, r) => {
        const first = r * perRow;
        const last = Math.min(count, first + perRow) - 1;
        return (
          <div key={first}>
            <ol
              className={cls}
              start={first + 1}
              data-count={count}
              aria-label={rows === 1 ? "The path" : `The path, row ${r + 1}`}
            >
              {path.nodes.slice(first, last + 1).map((node, k) => item(node, first + k, first + k < last))}
            </ol>
            {r < rows - 1 && path.hops[last] && (
              <p className="relation turn">
                <span>{relationWords(path.hops[last].phrase)}</span>
              </p>
            )}
          </div>
        );
      })}
    </div>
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
    <span className="tile idea" style={{ "--chars": longestWord(node.label) } as React.CSSProperties}>
      <span>{node.label}</span>
    </span>
  );
}

const longestWord = (label: string) => Math.max(...label.split(/\s+/).map((w) => w.length));

const typeWord: Record<string, string> = {
  discovery: "discovery",
  astronomical: "astronomical object",
  field: "field",
};

function caption(node: ApiNode): string {
  return node.type === "person" ? years(node) : [typeWord[node.type], years(node)].filter(Boolean).join(", ");
}

// The biggest tile each row length reads well at. Rows hold up to seven steps and longer paths wrap
// onto more rows, read left to right. Only phones stack the path in one column.
const maxTile: Record<number, number> = { 2: 176, 3: 176, 4: 176, 5: 152, 6: 128, 7: 112 };
const roomyGap = 128; // a relation fits on one line
const tightGap = 80; // it wraps, but the row still fits
const minTile = (perRow: number) => (perRow >= 6 ? 88 : 120);

function fitRow(room: number, perRow: number): { tile: number; gap: number } | null {
  const cap = maxTile[perRow] ?? 112;
  for (const minGap of [roomyGap, tightGap]) {
    const tile = Math.min(cap, Math.floor((room - (perRow - 1) * minGap) / perRow));
    if (tile >= minTile(perRow)) return { tile, gap: (room - perRow * tile) / (perRow - 1) };
  }
  return null;
}

function useLayout(count: number): { perRow: number; tile: number; gap: number } {
  const width = useSyncExternalStore(
    (notify) => {
      addEventListener("resize", notify);
      return () => removeEventListener("resize", notify);
    },
    () => innerWidth,
  );
  if (width < 720) return { perRow: 1, tile: 120, gap: 0 };
  const room = Math.min(1120, width - 48);
  for (let perRow = Math.min(count, 7); perRow >= 2; perRow--) {
    if (!fitRow(room, perRow)) continue;
    const rows = Math.ceil(count / perRow);
    const even = Math.ceil(count / rows);
    const evenFit = fitRow(room, even);
    if (evenFit) return { perRow: even, ...evenFit };
    return { perRow, ...(fitRow(room, perRow) as { tile: number; gap: number }) };
  }
  return { perRow: 1, tile: 120, gap: 0 };
}
