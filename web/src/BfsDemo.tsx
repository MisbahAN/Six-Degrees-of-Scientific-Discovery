import { useEffect, useMemo, useState } from "react";
import { adjacencyFrom, bidirectionalFrames, plainCount } from "./toySearch";

// A made-up graph, drawn by hand so the two sides have room to grow.
const spots: Record<string, [number, number]> = {
  s: [60, 180],
  a1: [160, 80],
  a2: [160, 150],
  a3: [160, 215],
  a4: [160, 285],
  b1: [270, 40],
  b2: [270, 95],
  b3: [270, 150],
  b4: [270, 205],
  b5: [270, 260],
  b6: [270, 315],
  c1: [380, 150],
  c2: [380, 90],
  c3: [380, 255],
  d1: [490, 150],
  d2: [490, 90],
  d3: [490, 255],
  e1: [600, 120],
  e2: [600, 190],
  e3: [600, 270],
  t: [720, 180],
};
const edges: [string, string][] = [
  ["s", "a1"],
  ["s", "a2"],
  ["s", "a3"],
  ["s", "a4"],
  ["a1", "b1"],
  ["a1", "b2"],
  ["a2", "b3"],
  ["a3", "b4"],
  ["a3", "b5"],
  ["a4", "b6"],
  ["b2", "c2"],
  ["b3", "c1"],
  ["b4", "c1"],
  ["b5", "c3"],
  ["c1", "d1"],
  ["c2", "d2"],
  ["c3", "d3"],
  ["d1", "e1"],
  ["d1", "e2"],
  ["d2", "e1"],
  ["d3", "e3"],
  ["e1", "t"],
  ["e2", "t"],
  ["e3", "t"],
];

export function BfsDemo() {
  const adjacency = useMemo(() => adjacencyFrom(edges), []);
  const frames = useMemo(() => bidirectionalFrames(adjacency, "s", "t"), [adjacency]);
  const oneSided = useMemo(() => plainCount(adjacency, "s", "t"), [adjacency]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = step === frames.length - 1;
  const frame = frames[step] ?? frames[0];

  useEffect(() => {
    if (!playing) return;
    if (last) return setPlaying(false);
    const timer = setTimeout(() => setStep((n) => n + 1), 900);
    return () => clearTimeout(timer);
  }, [playing, last]);

  const togglePlay = () => {
    if (last) setStep(0);
    setPlaying(last ? true : !playing);
  };

  if (!frame) return null;
  const touched = frame.startSeen.size + frame.endSeen.size - (frame.meeting ? 1 : 0);
  const color = (id: string) =>
    id === frame.meeting
      ? "var(--text)"
      : frame.startSeen.has(id)
        ? "var(--path)"
        : frame.endSeen.has(id)
          ? "var(--endpoint)"
          : "var(--node)";

  return (
    <figure className="demo">
      <svg viewBox="0 0 780 350" role="img" aria-label="A small graph searched from both ends at once">
        {edges.map(([a, b]) => (
          <line
            key={a + b}
            x1={spots[a]?.[0]}
            y1={spots[a]?.[1]}
            x2={spots[b]?.[0]}
            y2={spots[b]?.[1]}
            stroke="var(--edge)"
            strokeWidth="2"
          />
        ))}
        {Object.entries(spots).map(([id, [x, y]]) => (
          <circle
            key={id}
            cx={x}
            cy={y}
            r={id === "s" || id === "t" ? 13 : 8}
            fill={color(id)}
            className="dot"
          />
        ))}
      </svg>
      <div className="demo-bar">
        <button
          type="button"
          className="ghost"
          onClick={() => setStep((n) => Math.max(0, n - 1))}
          disabled={step === 0}
        >
          Back
        </button>
        <button type="button" className="cta" onClick={togglePlay}>
          {playing ? "Pause" : last ? "Replay" : "Play"}
        </button>
        <button
          type="button"
          className="ghost"
          onClick={() => setStep((n) => Math.min(frames.length - 1, n + 1))}
          disabled={last}
        >
          Step
        </button>
      </div>
      <figcaption role="status" aria-live="polite">
        {frame.meeting
          ? `The two sides touch after ${touched} nodes. One side alone would have visited ${oneSided}.`
          : `Round ${step}: ${touched} nodes visited so far.`}
      </figcaption>
    </figure>
  );
}
