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

// childPosition fans a child out from its parent, leaning towards the node the
// search is heading for, so both ends grow towards each other.
export function childPosition(parent: Point, id: string, depth: number, toward: Point): Point {
  const heading = Math.atan2(toward.y - parent.y, toward.x - parent.x);
  const angle = heading + (hash01(id) - 0.5) * Math.PI * 0.9;
  const radius = (0.16 / Math.sqrt(depth)) * (0.55 + hash01(`${id}:r`) * 0.9);
  return { x: parent.x + Math.cos(angle) * radius, y: parent.y + Math.sin(angle) * radius };
}
