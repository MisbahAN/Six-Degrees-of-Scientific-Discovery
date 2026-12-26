import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ApiNode, FoundPath } from "../api";
import type { Portrait } from "../portraits";
import { initials, relationWords, years } from "../relations";
import { endsReplay } from "./ends";
import { type Layout, layoutGraph } from "./layout";
import { draw, pick, place, tally } from "./paint";
import type { Replay } from "./replay";
import { prefersCalm, useFrames } from "./useFrames";

export interface Scene {
  replay: Replay;
  found: FoundPath;
  visited: number;
}

interface Props {
  scene: Scene | null; // the answer; null shows the two ends glowing
  from: ApiNode | null; // the ends, named while waiting
  to: ApiNode | null;
  playKey: number; // a new key plays the scene from the start
  instant: boolean; // show the answer straight away
  portraits: Map<string, Portrait>;
  selected: string | null;
  onSelect(node: ApiNode): void;
  onAgain(): void;
  children: ReactNode; // the search form, kept above the graph
}

const typeWord: Record<string, string> = {
  discovery: "discovery",
  astronomical: "astronomical object",
  field: "field",
};
const caption = (node: ApiNode) =>
  node.type === "person" ? years(node) : [typeWord[node.type], years(node)].filter(Boolean).join(", ");

// GraphView is the whole result: a search drawn as it ran, then the answer as a row of tiles.
export function GraphView({
  scene,
  from,
  to,
  playKey,
  instant,
  portraits,
  selected,
  onSelect,
  onAgain,
  children,
}: Props) {
  const section = useRef<HTMLElement>(null);
  const topEl = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLOutputElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const tiles = useRef<(HTMLElement | null)[]>([]);
  const rels = useRef<(HTMLElement | null)[]>([]);
  const labels = useRef<(HTMLElement | null)[]>([]);
  const state = useRef({
    layout: null as Layout | null,
    t0: 0,
    mouse: null as [number, number] | null,
    hover: -1,
    shownHover: -2,
    said: "",
    scrolled: false,
    dirty: true,
    dpr: 1,
    relW: 100,
    calm: prefersCalm(),
    mounted: performance.now(),
    scene: null as Scene | null,
    instant: false,
  });
  const [size, setSize] = useState({ w: 0, top: 0, minH: 420 });

  const waiting = !scene;
  const replay = useMemo(() => scene?.replay ?? endsReplay(from, to), [scene, from, to]);

  // The graph starts below the search form, and is as wide as the page.
  useLayoutEffect(() => {
    const el = section.current;
    const top = topEl.current;
    if (!el || !top) return;
    const measure = () => {
      const w = el.clientWidth;
      const t = top.offsetTop + top.offsetHeight;
      const minH = Math.max(420, innerHeight - (el.getBoundingClientRect().top + scrollY));
      setSize((s) => (s.w === w && s.top === t && s.minH === minH ? s : { w, top: t, minH }));
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    watcher.observe(top);
    return () => watcher.disconnect();
  }, []);

  const s = state.current;
  s.scene = scene;
  s.instant = instant;

  // Lay the graph out again whenever the scene or the room changes; the clock keeps its place.
  const layout = useMemo(
    () => (size.w ? layoutGraph(replay, { W: size.w, minH: size.minH, top: size.top }) : null),
    [replay, size],
  );
  useLayoutEffect(() => {
    const el = section.current;
    const cv = canvas.current;
    s.layout = layout;
    if (!el || !cv || !layout) return;
    s.dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = layout.W * s.dpr;
    cv.height = layout.H * s.dpr;
    cv.style.height = `${layout.H}px`;
    el.style.height = `${layout.H}px`;
    const [first, second] = layout.B;
    s.relW = layout.vertical
      ? 200
      : Math.max(76, second && first ? second[0] - first[0] - layout.tile - 14 : 100);
    s.hover = -1;
    s.shownHover = -2;
    s.dirty = true;
  }, [layout, s]);

  // A new key plays the scene from its first frame, unless it should show the answer straight away.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new key or a new scene restarts the clock
  useLayoutEffect(() => {
    const end = s.layout?.end ?? 0;
    s.t0 = performance.now() - (s.instant || s.calm ? end + 1 : 0);
    s.said = "";
    s.scrolled = false;
    s.dirty = true;
    if (again.current) again.current.style.visibility = "hidden";
  }, [playKey, scene]);

  const skip = useCallback(() => {
    const L = state.current.layout;
    if (L && performance.now() - state.current.t0 < L.end) state.current.t0 = performance.now() - L.end - 1;
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && skip();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [skip]);

  const showTip = (L: Layout) => {
    const el = tip.current;
    if (!el) return;
    const i = s.hover;
    if (i === s.shownHover) return;
    s.shownHover = i;
    if (i < 0) {
      el.style.opacity = "0";
      return;
    }
    const [, label, , , side, depth] = L.replay.n[i] as Replay["n"][number];
    const endNode = L.replay.n[(L.replay.path[side ? L.P - 1 : 0] as number) ?? 0];
    el.textContent = "";
    el.append(label);
    const small = document.createElement("small");
    small.textContent = `${depth} ${depth === 1 ? "step" : "steps"} from ${endNode?.[1] ?? ""}`;
    el.append(small);
    const w = el.offsetWidth;
    el.style.opacity = "1";
    el.style.transform = `translate(${Math.min(Math.max((L.x[i] as number) + 14, 8), L.W - w - 8)}px,${(L.y[i] as number) - 46}px)`;
  };

  useFrames(
    (now) => {
      const L = s.layout;
      const cv = canvas.current;
      if (!L || !cv) return;
      const t = waiting ? 0 : s.calm ? L.end + 1 : now - s.t0;
      const done = !waiting && t > L.end;
      // A still picture needs no repainting, except when the pointer moves over it.
      if (s.calm && !s.dirty && s.hover === s.shownHover) return;
      s.dirty = false;
      const ctx = cv.getContext("2d") as CanvasRenderingContext2D;
      draw(ctx, L, t, waiting ? now - s.mounted : t, s.hover, s.calm, s.dpr);
      if (waiting) {
        labels.current.forEach((el, k) => {
          const at = k ? L.P - 1 : 0;
          if (el)
            el.style.transform = `translate(${(L.px[at] as number) - 100}px,${(L.py[at] as number) + 40}px)`;
        });
        return;
      }
      place(L, t, tiles.current, rels.current, s.relW);
      // On a phone the answer runs down the page: bring it into view once.
      if (L.vertical && !s.calm && !s.scrolled && t > L.poseAt) {
        s.scrolled = true;
        const el = section.current;
        const here = el ? el.getBoundingClientRect().top + scrollY : 0;
        if (el && scrollY < here + 40) scrollTo({ top: here + L.top - 8, behavior: "smooth" });
      }
      const sum = tally(L, t, s.scene?.visited ?? 0);
      const said = sum.bold + sum.rest;
      if (said !== s.said) {
        s.said = said;
        const strong = document.createElement("b");
        strong.textContent = sum.bold;
        count.current?.replaceChildren(strong, sum.rest);
      }
      if (again.current) again.current.style.visibility = done ? "visible" : "hidden";
      if (s.mouse && done) s.hover = pick(L, s.mouse);
      showTip(L);
    },
    (hiddenMs) => {
      s.t0 += hiddenMs;
    },
  );

  const pointer = (e: React.PointerEvent) => {
    const inUi = (e.target as Element).closest("button,.top,.step,.foot,a,input");
    const box = canvas.current?.getBoundingClientRect();
    if (inUi || !box) {
      s.mouse = null;
      s.hover = -1;
    } else s.mouse = [e.clientX - box.left, e.clientY - box.top];
    s.dirty = true;
  };
  const leave = () => {
    s.mouse = null;
    s.hover = -1;
    s.dirty = true;
  };

  const found = scene?.found;
  const last = (found?.nodes.length ?? 1) - 1;
  const list = found?.nodes ?? [];
  const ideaSize = layout
    ? ideaFontSize(
        list.filter((n) => n.type !== "person").map((n) => n.label),
        layout.tile,
      )
    : undefined;
  return (
    <section
      ref={section}
      className="graph"
      data-waiting={waiting}
      aria-label="Result"
      onPointerMove={pointer}
      onPointerDown={(e) => {
        pointer(e);
        if (!(e.target as Element).closest("button,.top,.step,.foot,a,input")) skip();
      }}
      onPointerLeave={leave}
    >
      <canvas ref={canvas} />
      <div className="top" ref={topEl}>
        {children}
      </div>
      <div className="plate">
        {waiting
          ? [from, to].map((node, k) => (
              <div
                key={k ? "end" : "start"}
                className="endname"
                ref={(el) => {
                  labels.current[k] = el;
                }}
              >
                {node?.label}
              </div>
            ))
          : null}
        {list.map((node, i) => (
          <div
            key={node.id}
            className="step"
            data-side={i === 0 ? "start" : i === last ? "end" : undefined}
            ref={(el) => {
              tiles.current[i] = el;
            }}
          >
            <button
              type="button"
              className="stepbutton"
              title={node.label}
              aria-pressed={selected === node.id}
              onClick={() => onSelect(node)}
            >
              <Tile node={node} portrait={portraits.get(node.id)} size={layout} ideaSize={ideaSize} />
              <span className="cap" data-vertical={layout?.vertical} style={capStyle(layout)}>
                {node.type === "person" && <b>{node.label}</b>}
                <small>{caption(node)}</small>
              </span>
            </button>
          </div>
        ))}
        {(found?.hops ?? []).map((hop, k) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: hops are positional
            key={k}
            className="rel"
            style={{ width: layout?.vertical ? "auto" : s.relW }}
            ref={(el) => {
              rels.current[k] = el;
            }}
          >
            {relationWords(hop.phrase)}
          </div>
        ))}
      </div>
      {!waiting && (
        <div className="foot">
          <output ref={count} aria-hidden="true" />
          <button ref={again} type="button" onClick={onAgain} style={{ visibility: "hidden" }}>
            Watch again
          </button>
        </div>
      )}
      <div className="tip" ref={tip} aria-hidden="true" />
    </section>
  );
}

// Under the tile on wide screens, beside it on a phone.
function capStyle(layout: Layout | null): CSSProperties | undefined {
  if (!layout) return undefined;
  return layout.vertical
    ? { width: layout.W - layout.tile - 66, left: layout.tile + 18 }
    : { width: layout.tile + 14 };
}

const measurer = document.createElement("canvas").getContext("2d");

// One text size for all idea cards in a row: the largest from 11 to 14px at which every word fits a card
// (12px padding each side). The 8% margin covers measuring before the web font has loaded.
export function ideaFontSize(labels: string[], tile: number): number {
  if (!measurer) return 12;
  measurer.font = "500 100px Hanken Grotesk, sans-serif";
  const longest = Math.max(
    1,
    ...labels.flatMap((label) => label.split(/\s+/).map((w) => measurer.measureText(w).width)),
  );
  return Math.max(11, Math.min(14, Math.floor(((tile - 24) / longest) * 92)));
}

// The initials are always there; a photo fades in over them.
function Tile({
  node,
  portrait,
  size,
  ideaSize,
}: {
  node: ApiNode;
  portrait?: Portrait;
  size: Layout | null;
  ideaSize?: number;
}) {
  const [loaded, setLoaded] = useState(false);
  const style = size ? ({ width: size.tile, height: size.tileH } as CSSProperties) : undefined;
  if (node.type !== "person") {
    return (
      <span className="tile idea" style={{ ...style, fontSize: ideaSize }}>
        {node.label}
      </span>
    );
  }
  return (
    <span className="tile" style={style} aria-hidden="true">
      {initials(node.label)}
      {portrait && (
        <img
          src={portrait.src}
          alt=""
          decoding="async"
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
          className={loaded ? "on" : undefined}
          onLoad={() => setLoaded(true)}
        />
      )}
    </span>
  );
}
