import { useEffect, useState } from "react";
import type { ApiNode } from "./api";
import type { StageLevel } from "./useSearch";

type Level = Pick<StageLevel, "side" | "depth" | "reached">;

const maxDots = 14;
// Dots grow with the log of the real count, so one idea and ten thousand both read.
const dotsFor = (reached: number) => Math.min(maxDots, Math.ceil(Math.log2(reached + 1)));

export const total = (levels: Level[], side: string) =>
  levels.filter((l) => l.side === side).reduce((sum, l) => sum + l.reached, 1);

// Columns draws a search as it happened: each breadth-first round is a column of dots. The start side
// grows from the left, the end side from the right, and distance from the edge is steps taken.
export function Columns({ levels, closing = false }: { levels: Level[]; closing?: boolean }) {
  const all: Level[] = [
    { side: "start", depth: 0, reached: 1 },
    { side: "end", depth: 0, reached: 1 },
    ...levels,
  ];
  // Each side spreads over its own half, so the last two columns always meet in the middle.
  const reach = { start: 1, end: 1 };
  for (const l of all) reach[l.side as "start" | "end"] = Math.max(reach[l.side as "start" | "end"], l.depth);
  return (
    <div className="columns" data-closing={closing} aria-hidden="true">
      {all.map((l) => (
        <div
          key={`${l.side}${l.depth}`}
          className="col"
          data-side={l.side}
          style={{ "--f": l.depth / reach[l.side as "start" | "end"] } as React.CSSProperties}
        >
          <span className="dots">
            {Array.from({ length: dotsFor(l.reached) }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the dots are identical and never reorder
              <i key={i} />
            ))}
          </span>
          <small>{l.reached.toLocaleString()}</small>
        </div>
      ))}
    </div>
  );
}

interface Props {
  from: ApiNode | null;
  to: ApiNode | null;
  levels: StageLevel[];
  closing: boolean;
}

// Stage shows a running search: columns appear when their time comes, and the totals count up with them.
export function Stage({ from, to, levels, closing }: Props) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 40);
    return () => clearInterval(id);
  }, []);
  const shown = levels.filter((l) => l.at <= now);

  return (
    <div className="stage" data-closing={closing} aria-hidden="true">
      <Columns levels={shown} closing={closing} />
      <p className="totals">
        <span data-side="start">
          <b>{from?.label ?? "Start"}</b> {total(shown, "start").toLocaleString()} reached
        </span>
        <span data-side="end">
          {total(shown, "end").toLocaleString()} reached <b>{to?.label ?? "End"}</b>
        </span>
      </p>
    </div>
  );
}
