import { useEffect, useState } from "react";
import type { ApiNode } from "./api";
import type { StageLevel } from "./useSearch";

interface Props {
  from: ApiNode | null;
  to: ApiNode | null;
  levels: StageLevel[];
  closing: boolean;
}

const maxDots = 14;
// Dots grow with the log of the real count, so one idea and ten thousand both read.
const dotsFor = (reached: number) => Math.min(maxDots, Math.ceil(Math.log2(reached + 1)));

// Stage draws a search as it happened: each breadth-first round is a column of dots. The start side
// grows from the left, the end side from the right, and distance from the edge is steps taken.
export function Stage({ from, to, levels, closing }: Props) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 40);
    return () => clearInterval(id);
  }, []);

  const shown: Pick<StageLevel, "side" | "depth" | "reached">[] = [
    { side: "start", depth: 0, reached: 1 },
    { side: "end", depth: 0, reached: 1 },
    ...levels.filter((l) => l.at <= now),
  ];
  const total = (side: string) => shown.filter((l) => l.side === side).reduce((sum, l) => sum + l.reached, 0);

  return (
    <div className="stage" data-closing={closing} aria-hidden="true">
      <div className="columns">
        {shown.map((l) => (
          <div
            key={`${l.side}${l.depth}`}
            className="col"
            data-side={l.side}
            style={{ "--d": l.depth } as React.CSSProperties}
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
      <p className="totals">
        <span data-side="start">
          <b>{from?.label ?? "Start"}</b> {total("start").toLocaleString()} reached
        </span>
        <span data-side="end">
          {total("end").toLocaleString()} reached <b>{to?.label ?? "End"}</b>
        </span>
      </p>
    </div>
  );
}
