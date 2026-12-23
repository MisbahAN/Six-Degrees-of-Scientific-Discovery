// Where a freshly found node is drawn when the backdrop map does not know it:
// near the node it was found from, fanned out so siblings do not stack.
export interface Point {
  x: number;
  y: number;
}

// hash01 turns an id into a steady number in [0, 1), so a replay looks the same every time.
export function hash01(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

// childPosition fans children around the parent, leaning away from the side the
// search started on, so the two searches grow towards each other.
export function childPosition(parent: Point, id: string, depth: number, lean: 1 | -1): Point {
  const spread = hash01(id);
  const angle = (lean === 1 ? 0 : Math.PI) + (spread - 0.5) * Math.PI * 0.9;
  const radius = (0.16 / Math.sqrt(depth)) * (0.55 + hash01(`${id}:r`) * 0.9);
  return { x: parent.x + Math.cos(angle) * radius, y: parent.y + Math.sin(angle) * radius };
}
