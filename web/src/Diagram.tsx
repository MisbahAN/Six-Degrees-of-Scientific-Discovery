import { useState } from "react";

export interface Box {
  id: string;
  title: string;
  sub: string;
  x: number;
  y: number;
  detail: string;
}

interface Props {
  label: string;
  boxes: Box[];
  arrows: [string, string][];
  height: number;
}

const w = 168;
const h = 64;

// Diagram is a row-and-column flow chart. Boxes are buttons: pick one to read what it does.
export function Diagram({ label, boxes, arrows, height }: Props) {
  const [picked, setPicked] = useState(boxes[0]?.id);
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const current = byId.get(picked ?? "");
  return (
    <figure className="demo diagram" aria-label={label}>
      <div className="diagram-scroll">
        <svg viewBox={`0 0 780 ${height}`}>
          <title>{label}</title>
          <defs>
            <marker
              id="tip"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto"
            >
              <path d="M0 0L10 5L0 10z" fill="var(--text-faint)" />
            </marker>
          </defs>
          {arrows.map(([from, to]) => {
            const a = byId.get(from);
            const b = byId.get(to);
            if (!a || !b) return null;
            const horizontal = Math.abs(a.y - b.y) < 1;
            const [x1, y1, x2, y2] = horizontal
              ? [a.x + (b.x > a.x ? w : 0), a.y + h / 2, b.x + (b.x > a.x ? 0 : w), b.y + h / 2]
              : [a.x + w / 2, a.y + (b.y > a.y ? h : 0), b.x + w / 2, b.y + (b.y > a.y ? 0 : h)];
            return (
              <line
                key={from + to}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="var(--text-faint)"
                strokeWidth="1.5"
                markerEnd="url(#tip)"
              />
            );
          })}
          {boxes.map((b) => (
            <g key={b.id} transform={`translate(${b.x} ${b.y})`}>
              <foreignObject width={w} height={h}>
                <button
                  type="button"
                  className="box"
                  aria-pressed={picked === b.id}
                  onClick={() => setPicked(b.id)}
                >
                  <b>{b.title}</b>
                  <small>{b.sub}</small>
                </button>
              </foreignObject>
            </g>
          ))}
        </svg>
      </div>
      <figcaption role="status" aria-live="polite">
        {current?.detail}
      </figcaption>
    </figure>
  );
}
