type Level = { side: "start" | "end"; depth: number; reached: number };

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
