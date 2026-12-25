import type { Replay } from "./replay";

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export interface View {
  W: number; // width of the graph area
  minH: number; // the graph fills at least this much
  top: number; // where the search form ends; the graph starts below it
  compact?: boolean; // no room for the answer row: the graph is just minH tall
}

export interface Layout {
  replay: Replay;
  W: number;
  H: number;
  top: number;
  count: number;
  kids: number[][];
  order: Int32Array; // position on the path, or -1
  anchor: Int32Array; // the path node each node hangs from
  A: [number, number][]; // where path nodes sit while the search runs
  B: [number, number][]; // and when they are the answer
  ox: Float32Array;
  oy: Float32Array;
  birth: Float32Array;
  gapMs: number;
  meet: number;
  meetAt: number;
  poseAt: number;
  end: number;
  tile: number;
  tileH: number;
  vertical: boolean;
  cy: number;
  P: number;
  x: Float32Array;
  y: Float32Array;
  px: Float32Array;
  py: Float32Array;
}

// Path nodes are anchors. Everything else hangs off the path node it was reached through, so
// moving an anchor carries its whole cloud. Leaves burst around their parent like a firework.
export function layoutGraph(replay: Replay, view: View): Layout {
  const { n, path, lv } = replay;
  const { W, top } = view;
  const count = n.length;
  const vertical = W < 700;
  const P = path.length;
  const tile = vertical ? 92 : Math.round(clamp((Math.min(W - 80, 1240) - (P - 1) * 118) / P, 92, 158));
  const tileH = Math.round(tile * 1.25);
  const H = view.compact
    ? view.minH
    : vertical
      ? Math.max(view.minH, top + 40 + P * (tileH + 52) + 80)
      : Math.max(view.minH, top + 480);
  const cy = vertical ? 0 : mix(top, H, 0.47);

  const kids: number[][] = Array.from({ length: count }, () => []);
  for (let i = 0; i < count; i++) {
    const parent = (n[i] as Replay["n"][number])[3];
    if (parent >= 0) (kids[parent] as number[]).push(i);
  }
  const order = new Int32Array(count).fill(-1);
  path.forEach((id, k) => {
    order[id] = k;
  });
  const parentOf = (i: number) => (n[i] as Replay["n"][number])[3];
  const sideOf = (i: number) => (n[i] as Replay["n"][number])[4];
  const anchor = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    anchor[i] =
      (order[i] as number) >= 0
        ? (order[i] as number)
        : parentOf(i) >= 0
          ? (anchor[parentOf(i)] as number)
          : sideOf(i)
            ? P - 1
            : 0;
  }

  // Where the path sits while the search runs (A) and when it is the answer (B).
  const A: [number, number][] = [];
  const B: [number, number][] = [];
  for (let k = 0; k < P; k++) {
    const u = P === 1 ? 0.5 : k / (P - 1);
    const wave = Math.sin(u * Math.PI * 2 + 0.5) * (P > 3 ? 1 : 0.8) + (k % 2 ? 0.35 : -0.35);
    if (vertical) {
      // On a phone the search plays inside the first screen; the answer then runs down the page.
      A.push([
        W / 2 + wave * W * 0.2,
        mix(top + 90, Math.min(H - 130, Math.max(top + 200, view.minH - 70)), u),
      ]);
      B.push([24 + tile / 2, top + 40 + k * (tileH + 52) + tileH / 2]);
    } else {
      A.push([mix(W * 0.16, W * 0.84, u), cy + wave * (H - top) * 0.17]);
      const span =
        P * tile + (P - 1) * Math.min(150, (Math.min(W - 80, 1240) - P * tile) / Math.max(1, P - 1));
      B.push([W / 2 - span / 2 + tile / 2 + u * (span - tile), cy - 14]);
    }
  }

  // Discs: one per node with leaves. Bigger families get bigger bursts.
  const inner: number[] = [];
  const leaf = (i: number) => (kids[i] as number[]).length === 0 && (order[i] as number) < 0;
  for (let i = 0; i < count; i++) if (!leaf(i)) inner.push(i);
  const unit = clamp(Math.sqrt((W * (H - top)) / (count * 62)), 2.8, 11);
  const R = new Float32Array(count);
  const X = new Float32Array(count);
  const Y = new Float32Array(count);
  for (const i of inner) {
    const c = (kids[i] as number[]).filter(leaf).length;
    R[i] = 8 + unit * Math.sqrt(c) * (c < 30 ? 1.75 : c < 200 ? 1.35 : 1.12);
  }
  for (const i of inner) {
    if ((order[i] as number) >= 0) {
      const [ax, ay] = A[order[i] as number] as [number, number];
      X[i] = ax;
      Y[i] = ay;
      continue;
    }
    const p = parentOf(i);
    const lean = sideOf(i) ? Math.PI : 0;
    const a = (vertical ? 0 : lean) + (hash(i) - 0.5) * Math.PI * 1.7;
    const d = (R[p] as number) + (R[i] as number) + 20;
    X[i] = (X[p] as number) + Math.cos(a) * d;
    Y[i] = (Y[p] as number) + Math.sin(a) * d * 0.8;
  }
  const free = inner.filter((i) => (order[i] as number) < 0);
  const lo = vertical ? top + 30 : top + 20;
  const hi = H - 50;
  for (let round = 0; round < 140; round++) {
    for (const i of free) {
      let fx = 0;
      let fy = 0;
      for (const j of inner) {
        if (i === j) continue;
        const dx = (X[i] as number) - (X[j] as number);
        const dy = (Y[i] as number) - (Y[j] as number);
        const d = Math.hypot(dx, dy) + 0.01;
        const gap = ((R[i] as number) + (R[j] as number)) * 0.96 + 14 - d;
        if (gap > 0) {
          fx += (dx / d) * gap * 0.32;
          fy += (dy / d) * gap * 0.32;
        }
      }
      const p = parentOf(i);
      const dx = (X[p] as number) - (X[i] as number);
      const dy = (Y[p] as number) - (Y[i] as number);
      const d = Math.hypot(dx, dy) + 0.01;
      const pull = (d - (R[p] as number) - (R[i] as number) - 18) * 0.045;
      const drift = vertical ? 0 : sideOf(i) ? -0.35 : 0.35;
      const r = R[i] as number;
      X[i] = clamp(
        (X[i] as number) + clamp(fx + (dx / d) * pull + drift, -14, 14),
        r * 0.7 + 10,
        W - r * 0.7 - 10,
      );
      Y[i] = clamp((Y[i] as number) + clamp(fy + (dy / d) * pull, -14, 14), lo + r * 0.6, hi - r * 0.6);
    }
  }
  for (const i of inner) {
    const own = (kids[i] as number[]).filter(leaf);
    const turn = hash(i + 9) * 6.28;
    own.forEach((c, k) => {
      const r = (R[i] as number) * (0.3 + 0.7 * Math.sqrt((k + 0.5) / own.length)) * mix(0.9, 1.12, hash(c));
      const a = turn + k * GOLDEN;
      X[c] = (X[i] as number) + Math.cos(a) * r;
      Y[c] = (Y[i] as number) + Math.sin(a) * r;
    });
  }

  // Timing. Rounds play in the order the server ran them, and get quicker so any search fits.
  const rounds = lv.length;
  // The explainer steps through the rounds by hand, so each one gets time to be read.
  const gapMs = view.compact ? 1400 : Math.min(620, 2500 / Math.max(1, rounds));
  const startAt: Record<string, number> = {};
  const birth = new Float32Array(count);
  lv.forEach(([side, depth], k) => {
    startAt[`${side}:${depth}`] = 350 + k * gapMs;
  });
  for (let i = 0; i < count; i++) {
    const s = startAt[`${sideOf(i)}:${(n[i] as Replay["n"][number])[5]}`];
    birth[i] = s === undefined ? 0 : s + ((order[i] as number) >= 0 ? 0.55 : hash(i + 3)) * gapMs * 0.6;
  }
  const last = lv[rounds - 1];
  const meetId = last
    ? (path.find(
        (id) =>
          sideOf(id) !== last[0] &&
          path.some(
            (o) =>
              parentOf(o) !== id &&
              sideOf(o) === last[0] &&
              Math.abs((order[o] as number) - (order[id] as number)) === 1,
          ),
      ) ?? (path[P >> 1] as number))
    : (path[P >> 1] as number);
  const meet = order[meetId] as number;
  const meetAt = 350 + rounds * gapMs + 260;
  const poseAt = meetAt + 620 + P * 60;

  const ox = new Float32Array(count);
  const oy = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const [ax, ay] = A[anchor[i] as number] as [number, number];
    ox[i] = (X[i] as number) - ax;
    oy[i] = (Y[i] as number) - ay;
  }
  return {
    replay,
    W,
    H,
    top,
    count,
    kids,
    order,
    anchor,
    A,
    B,
    ox,
    oy,
    birth,
    gapMs,
    meet,
    meetAt,
    poseAt,
    end: poseAt + 1500,
    tile,
    tileH,
    vertical,
    cy,
    P,
    x: new Float32Array(count),
    y: new Float32Array(count),
    px: new Float32Array(P),
    py: new Float32Array(P),
  };
}

// The time at which step k of a hand-stepped replay is shown: round k has begun, round k + 1 has not.
export const roundStepTime = (layout: Layout, k: number) => 350 + k * layout.gapMs - 1;
