// A tiny model of the server's search, small enough to watch. It mirrors the
// real thing: breadth-first from both ends, always growing the smaller side one
// whole level, until the two sides touch.
export type Adjacency = Map<string, string[]>;

export interface Frame {
  startSeen: ReadonlySet<string>;
  endSeen: ReadonlySet<string>;
  meeting: string | null;
}

export function adjacencyFrom(edges: [string, string][]): Adjacency {
  const adjacency: Adjacency = new Map();
  for (const [a, b] of edges) {
    adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
    adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
  }
  return adjacency;
}

// bidirectionalFrames returns one frame per level grown, the last one holding the meeting node.
export function bidirectionalFrames(adjacency: Adjacency, from: string, to: string): Frame[] {
  const startSeen = new Set([from]);
  const endSeen = new Set([to]);
  let startFront = [from];
  let endFront = [to];
  const frames: Frame[] = [{ startSeen: new Set(startSeen), endSeen: new Set(endSeen), meeting: null }];
  while (startFront.length > 0 && endFront.length > 0) {
    const growStart = startFront.length <= endFront.length;
    const [front, seen, other] = growStart
      ? [startFront, startSeen, endSeen]
      : [endFront, endSeen, startSeen];
    const next: string[] = [];
    let meeting: string | null = null;
    for (const node of front) {
      for (const neighbor of adjacency.get(node) ?? []) {
        if (seen.has(neighbor)) continue;
        seen.add(neighbor);
        next.push(neighbor);
        if (other.has(neighbor)) meeting ??= neighbor;
      }
    }
    if (growStart) startFront = next;
    else endFront = next;
    frames.push({ startSeen: new Set(startSeen), endSeen: new Set(endSeen), meeting });
    if (meeting) break;
  }
  return frames;
}

// plainCount is how many nodes a one-sided search touches before it reaches the target.
export function plainCount(adjacency: Adjacency, from: string, to: string): number {
  const seen = new Set([from]);
  let front = [from];
  while (front.length > 0 && !seen.has(to)) {
    const next: string[] = [];
    for (const node of front) {
      for (const neighbor of adjacency.get(node) ?? []) {
        if (!seen.has(neighbor)) {
          seen.add(neighbor);
          next.push(neighbor);
        }
      }
    }
    front = next;
  }
  return seen.size;
}
