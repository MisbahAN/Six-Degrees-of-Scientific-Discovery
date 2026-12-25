import { useEffect, useMemo, useRef, useState } from "react";
import type { ApiNode, FoundPath } from "../api";
import { loadReplay } from "../replays";
import { savedPathFor } from "../saved";
import { endsReplay } from "./ends";
import { layoutGraph } from "./layout";
import { draw } from "./paint";
import type { Replay } from "./replay";
import { prefersCalm, useFrames } from "./useFrames";

const found = savedPathFor("Q7186", "Q1035") as FoundPath;
const [start, end] = [found.nodes[0] as ApiNode, found.nodes[found.nodes.length - 1] as ApiNode];

// RoundsDemo is the search graph again, run one round at a time under the reader's hand.
export function RoundsDemo() {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<(HTMLElement | null)[]>([]);
  const [replay, setReplay] = useState<Replay | null>(null);
  const [width, setWidth] = useState(0);
  const [step, setStep] = useState(0);
  const calm = useRef(prefersCalm());
  const clock = useRef({ t: 0, target: 0, last: 0, visible: true, mounted: performance.now() });

  useEffect(() => {
    loadReplay(start, end, found).then(setReplay);
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watcher = new ResizeObserver(() => setWidth(el.clientWidth));
    watcher.observe(el);
    const seen = new IntersectionObserver(([e]) => {
      clock.current.visible = Boolean(e?.isIntersecting);
    });
    seen.observe(el);
    return () => {
      watcher.disconnect();
      seen.disconnect();
    };
  }, []);

  const shown = useMemo(() => replay ?? endsReplay(start, end), [replay]);
  const height = width < 700 ? 420 : 460;
  const layout = useMemo(
    () => (width ? layoutGraph(shown, { W: width, minH: height, top: 0, compact: true }) : null),
    [shown, width, height],
  );
  const rounds = shown.lv.length;
  // The clock time at which round k has landed; the last step is the moment the two sides touch.
  const timeFor = (k: number) =>
    !layout || k === 0
      ? 0
      : k > rounds
        ? layout.meetAt + 700
        : 350 + k * layout.gapMs + layout.gapMs * 0.6 + 700;

  const go = (k: number) => {
    const c = clock.current;
    setStep(k);
    c.target = timeFor(k);
    if (calm.current || k < step) c.t = c.target;
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: lay out again only when the graph changes
  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !layout) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = layout.W * dpr;
    cv.height = layout.H * dpr;
    cv.style.height = `${layout.H}px`;
    clock.current.target = timeFor(step);
    clock.current.t = clock.current.target;
    clock.current.last = 0;
  }, [layout]);

  useFrames((now) => {
    const c = clock.current;
    const cv = canvas.current;
    if (!layout || !cv || !c.visible) return;
    const dt = c.last ? now - c.last : 0;
    c.last = now;
    if (c.t < c.target) c.t = Math.min(c.target, c.t + dt);
    else if (c.t > c.target) c.t = c.target;
    draw(
      cv.getContext("2d") as CanvasRenderingContext2D,
      layout,
      c.t,
      now - c.mounted,
      -1,
      calm.current,
      Math.min(2, devicePixelRatio || 1),
    );
    labels.current.forEach((el, k) => {
      const at = k ? layout.P - 1 : 0;
      if (el)
        el.style.transform = `translate(${(layout.px[at] as number) - 100}px,${(layout.py[at] as number) + 40}px)`;
    });
  });

  const lastRound = shown.lv[step - 1];
  const caption =
    step === 0
      ? "Two ideas, and nothing searched yet."
      : step > rounds
        ? `The two sides touch. The steps between them are the shortest chain: ${found.hops.length} hops.`
        : `Round ${step}: the ${lastRound?.[0] ? end.label : start.label} side takes one more step and reaches ${lastRound?.[2].toLocaleString() ?? 0} ideas.`;

  return (
    <figure className="demo">
      <div className="demobox" ref={box}>
        <canvas ref={canvas} />
        {[start, end].map((node, k) => (
          <div
            key={node.id}
            className="endname"
            ref={(el) => {
              labels.current[k] = el;
            }}
          >
            {node.label}
          </div>
        ))}
      </div>
      <figcaption aria-live="polite">{caption}</figcaption>
      <div className="demobuttons">
        <button type="button" onClick={() => go(step - 1)} disabled={step === 0}>
          Back
        </button>
        <button type="button" onClick={() => go(step > rounds ? 0 : step + 1)} disabled={!replay}>
          {step > rounds ? "Start again" : step === 0 ? "First round" : "Next round"}
        </button>
      </div>
    </figure>
  );
}
