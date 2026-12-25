import { clamp, type Layout, mix } from "./layout";

const outCubic = (t: number) => 1 - (1 - t) ** 3;
const outQuint = (t: number) => 1 - (1 - t) ** 5;
const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

const RGB: [number, number, number][] = [
  [115, 152, 255],
  [255, 125, 102],
];
export const background = "11,12,15";

// One soft dot per colour, drawn once and stamped thousands of times.
function sprite(r: number, g: number, b: number, soft: boolean): HTMLCanvasElement {
  const s = document.createElement("canvas");
  s.width = s.height = 64;
  const x = s.getContext("2d") as CanvasRenderingContext2D;
  const grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (soft) {
    grad.addColorStop(0, `rgba(${r},${g},${b},.55)`);
    grad.addColorStop(0.25, `rgba(${r},${g},${b},.18)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  } else {
    grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(0.7, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  }
  x.fillStyle = grad;
  x.fillRect(0, 0, 64, 64);
  return s;
}

interface Sprites {
  dot: HTMLCanvasElement[];
  glow: HTMLCanvasElement[];
  white: HTMLCanvasElement;
  halo: HTMLCanvasElement;
}
let sprites: Sprites | null = null;
const getSprites = (): Sprites =>
  (sprites ??= {
    dot: RGB.map((c) => sprite(...c, false)),
    glow: RGB.map((c) => sprite(...c, true)),
    white: sprite(255, 255, 255, false),
    halo: sprite(255, 255, 255, true),
  });

// draw paints the graph at time t (ms since the search began). pulse drives the breathing ends, which
// keep going while the server wakes and t stands still. hover is a node index or -1.
export function draw(
  ctx: CanvasRenderingContext2D,
  s: Layout,
  t: number,
  pulse: number,
  hover: number,
  calm: boolean,
  dpr: number,
): void {
  const { dot: DOT, glow: GLOW, white: WHITE, halo: HALO } = getSprites();
  const { count, anchor, P } = s;
  const n = s.replay.n;
  const pose = inOut(clamp((t - s.poseAt) / 1000));
  const settled = clamp((t - s.poseAt - 200) / 900);
  for (let k = 0; k < P; k++) {
    const [ax, ay] = s.A[k] as [number, number];
    const [bx, by] = s.B[k] as [number, number];
    s.px[k] = mix(ax, bx, pose);
    s.py[k] = mix(ay, by, pose);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, s.W, s.H);

  // Clouds turn very slowly, so the picture is never quite still.
  const cos: number[] = [];
  const sin: number[] = [];
  const grow = mix(1, s.vertical ? 1.1 : 1.32, pose);
  for (let k = 0; k < P; k++) {
    const a = calm ? 0 : (t / 1000) * 0.022 * (k % 2 ? 1 : -1);
    cos[k] = Math.cos(a) * grow;
    sin[k] = Math.sin(a) * grow;
  }
  const mx = s.px[s.meet] as number;
  const my = s.py[s.meet] as number;
  const ring = (t - s.meetAt) / 1000;
  const ringR = outCubic(clamp(ring / 1.1)) * s.W * 0.8;
  const ringA = ring > 0 ? 1 - clamp(ring / 1.1) : 0;

  const still = [new Path2D(), new Path2D()];
  const live = [new Path2D(), new Path2D()];
  const boost = new Float32Array(count);
  const alpha = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const node = n[i] as (typeof n)[number];
    const k = anchor[i] as number;
    const c = cos[k] as number;
    const sn = sin[k] as number;
    const tx = (s.px[k] as number) + (s.ox[i] as number) * c - (s.oy[i] as number) * sn;
    const ty = (s.py[k] as number) + (s.ox[i] as number) * sn + (s.oy[i] as number) * c;
    const age = t - (s.birth[i] as number);
    if (age < 0) {
      alpha[i] = 0;
      s.x[i] = tx;
      s.y[i] = ty;
      continue;
    }
    const go = outQuint(clamp(age / 620));
    const p = node[3];
    if (p >= 0 && go < 1) {
      s.x[i] = mix(s.x[p] as number, tx, go);
      s.y[i] = mix(s.y[p] as number, ty, go);
    } else {
      s.x[i] = tx;
      s.y[i] = ty;
    }
    let b = 1 - clamp(age / 700);
    if (ringA > 0) {
      const d = Math.hypot((s.x[i] as number) - mx, (s.y[i] as number) - my);
      b = Math.max(b, (1 - clamp(Math.abs(d - ringR) / 60)) * ringA * 1.2);
    }
    boost[i] = b;
    // Once the answer is up, dots near the row fade back so names stay readable.
    const near = s.vertical ? 0.22 : mix(0.24, 1, clamp((Math.abs((s.y[i] as number) - s.cy) - 80) / 150));
    alpha[i] = clamp(age / 120) * mix(1, near, settled);
    if (p >= 0) {
      const line = (b > 0.12 ? live : still)[node[4]] as Path2D;
      line.moveTo(s.x[p] as number, s.y[p] as number);
      line.lineTo(s.x[i] as number, s.y[i] as number);
    }
  }
  ctx.globalCompositeOperation = "lighter";
  for (const side of [0, 1]) {
    const c = (RGB[side] as number[]).join();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = `rgba(${c},${mix(0.24, 0.15, settled)})`;
    ctx.stroke(still[side] as Path2D);
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${c},${mix(0.42, 0.16, settled)})`;
    ctx.stroke(live[side] as Path2D);
  }
  for (let i = 0; i < count; i++) {
    if (!alpha[i]) continue;
    const x = s.x[i] as number;
    const y = s.y[i] as number;
    const side = (n[i] as (typeof n)[number])[4];
    const hub = (s.kids[i] as number[]).length;
    const bi = boost[i] as number;
    const r = (hub ? 2.4 + Math.min(3.2, Math.sqrt(hub) * 0.22) : 1.85) + bi * 1.4;
    if (bi > 0.05 || hub > 3) {
      const g = r * (hub > 3 ? 7 : 5);
      ctx.globalAlpha = (alpha[i] as number) * clamp(bi + (hub > 3 ? 0.45 : 0));
      ctx.drawImage(GLOW[side] as HTMLCanvasElement, x - g, y - g, g * 2, g * 2);
    }
    ctx.globalAlpha = (alpha[i] as number) * 0.92;
    ctx.drawImage(DOT[side] as HTMLCanvasElement, x - r, y - r, r * 2, r * 2);
    if (bi > 0.4) {
      ctx.globalAlpha = (alpha[i] as number) * (bi - 0.4);
      ctx.drawImage(WHITE, x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
    }
  }

  // The two ends breathe from the first frame.
  for (const k of [0, P - 1]) {
    const g = 34 + Math.sin(pulse / 420) * 5;
    const x = s.px[k] as number;
    const y = s.py[k] as number;
    ctx.globalAlpha = 1 - settled;
    ctx.drawImage(GLOW[k ? 1 : 0] as HTMLCanvasElement, x - g, y - g, g * 2, g * 2);
    ctx.drawImage(WHITE, x - 5, y - 5, 10, 10);
  }

  // The meeting: a flash, a ring through the whole graph, then the path catches fire both ways.
  if (ringA > 0) {
    ctx.globalAlpha = ringA * 0.5;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#fff";
    ctx.beginPath();
    ctx.arc(mx, my, ringR, 0, 7);
    ctx.stroke();
    const f = 40 + 150 * outCubic(clamp(ring / 0.35));
    ctx.globalAlpha = (1 - clamp(ring / 0.7)) * 0.95;
    ctx.drawImage(HALO, mx - f, my - f, f * 2, f * 2);
  }
  for (let k = 0; k < P - 1; k++) {
    const right = k >= s.meet;
    const far = right ? k - s.meet : s.meet - k - 1;
    const u = outCubic(clamp((t - s.meetAt - 120 - far * 170) / 300));
    if (u <= 0) continue;
    const a = right ? k : k + 1;
    const b = right ? k + 1 : k;
    const ax = s.px[a] as number;
    const ay = s.py[a] as number;
    const ex = mix(ax, s.px[b] as number, u);
    const ey = mix(ay, s.py[b] as number, u);
    ctx.lineCap = "round";
    ctx.strokeStyle = "#fff";
    for (const [w, o] of [
      [14, 0.06],
      [7, 0.12],
      [2.2, 0.95],
    ] as const) {
      ctx.globalAlpha = o * (w > 3 ? 1 - settled * 0.4 : 1);
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    if (u < 1) {
      ctx.globalAlpha = 1;
      ctx.drawImage(HALO, ex - 30, ey - 30, 60, 60);
    }
    if (u > 0.95 || k + 1 === s.meet || k === s.meet) {
      for (const q of [a, b]) {
        ctx.globalAlpha = 1 - settled;
        ctx.drawImage(HALO, (s.px[q] as number) - 24, (s.py[q] as number) - 24, 48, 48);
        ctx.drawImage(WHITE, (s.px[q] as number) - 6, (s.py[q] as number) - 6, 12, 12);
      }
    }
  }

  if (hover >= 0) {
    const hx = s.x[hover] as number;
    const hy = s.y[hover] as number;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    for (let q = (n[hover] as (typeof n)[number])[3]; q >= 0; q = (n[q] as (typeof n)[number])[3]) {
      ctx.lineTo(s.x[q] as number, s.y[q] as number);
    }
    ctx.stroke();
    ctx.drawImage(HALO, hx - 16, hy - 16, 32, 32);
    ctx.drawImage(WHITE, hx - 4, hy - 4, 8, 8);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  // Keep the heading clean.
  const fade = ctx.createLinearGradient(0, 0, 0, s.top + 46);
  fade.addColorStop(0, `rgba(${background},.96)`);
  fade.addColorStop(0.72, `rgba(${background},.86)`);
  fade.addColorStop(1, `rgba(${background},0)`);
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, s.W, s.top + 46);
}

// place moves the tiles and the relation words to where the answer puts them.
export function place(
  s: Layout,
  t: number,
  tiles: (HTMLElement | null)[],
  rels: (HTMLElement | null)[],
  relW: number,
) {
  tiles.forEach((el, k) => {
    if (!el) return;
    const u = outQuint(clamp((t - s.poseAt - 330 - Math.abs(k - s.meet) * 90) / 620));
    el.style.opacity = String(u);
    el.style.transform = `translate(${(s.px[k] as number) - s.tile / 2}px,${(s.py[k] as number) - s.tileH / 2}px) scale(${mix(0.55, 1, u)})`;
    el.style.pointerEvents = u > 0.9 ? "auto" : "none";
  });
  rels.forEach((el, k) => {
    if (!el) return;
    const u = clamp((t - s.poseAt - 900 - k * 70) / 350);
    el.style.opacity = String(u);
    const [x, y, x2] = [s.px[k] as number, s.py[k] as number, s.px[k + 1] as number];
    el.style.transform = s.vertical
      ? `translate(${x + 18}px,${(y + (s.py[k + 1] as number)) / 2 - 9}px)`
      : `translate(${(x + x2) / 2 - relW / 2}px,${y + 10}px)`;
  });
}

// What the counter says at time t: it climbs with the rounds, then reads the answer.
export function tally(s: Layout, t: number, visited: number): { done: boolean; bold: string; rest: string } {
  const done = t > s.meetAt;
  let seen = 2;
  if (!done) {
    s.replay.lv.forEach(([, , reached], k) => {
      const a = 350 + k * ((s.meetAt - 610) / s.replay.lv.length);
      seen += reached * outCubic(clamp((t - a) / 520));
    });
  } else seen = visited;
  const v = Math.round(seen).toLocaleString("en-US");
  const hops = s.P - 1;
  return done
    ? { done, bold: `${hops} ${hops === 1 ? "step" : "steps"}`, rest: ` apart. ${v} ideas searched.` }
    : { done, bold: v, rest: " ideas searched" };
}

// The dot nearest the pointer, within 14 px; path nodes are the tiles and are not picked.
export function pick(s: Layout, mouse: [number, number]): number {
  let best = -1;
  let near = 14 * 14;
  for (let i = 0; i < s.count; i++) {
    if ((s.order[i] as number) >= 0) continue;
    const d = ((s.x[i] as number) - mouse[0]) ** 2 + ((s.y[i] as number) - mouse[1]) ** 2;
    if (d < near) {
      near = d;
      best = i;
    }
  }
  return best;
}
