import type { ApiNode, FoundPath, LevelNode, NodeType } from "../api";

// A search as the server ran it, in the compact shape saved for the examples.
export type Side = 0 | 1;
export type Kind = 0 | 1 | 2 | 3; // person, field, discovery, astronomical object

// [id, label, kind, parent index or -1, side, depth]
export type ReplayNode = [string, string, Kind, number, Side, number];
// [side, depth, nodes reached that round]
export type Round = [Side, number, number];

export interface Replay {
  n: ReplayNode[];
  lv: Round[];
  path: number[]; // indices into n, from the start to the end
}

export interface LevelMessage {
  side: "start" | "end";
  depth: number;
  reached: number;
  nodes: LevelNode[];
}

const kindOf: Record<NodeType, Kind> = { person: 0, field: 1, discovery: 2, astronomical: 3 };

// Node 0 is the start and node 1 the end. Each round adds its sampled nodes under the node they were
// found from, so a parent always has a smaller index than its children.
export function buildReplay(from: ApiNode, to: ApiNode, levels: LevelMessage[], found: FoundPath): Replay {
  const n: ReplayNode[] = [
    [from.id, from.label, kindOf[from.type], -1, 0, 0],
    [to.id, to.label, kindOf[to.type], -1, 1, 0],
  ];
  const idToIndex = new Map<string, number>([
    [from.id, 0],
    [to.id, 1],
  ]);
  const lv: Round[] = [];
  for (const l of levels) {
    const side: Side = l.side === "start" ? 0 : 1;
    lv.push([side, l.depth, l.reached]);
    for (const node of l.nodes) {
      const parent = idToIndex.get(node.parent);
      if (parent === undefined || idToIndex.has(node.id)) continue;
      idToIndex.set(node.id, n.length);
      n.push([node.id, node.label, kindOf[node.type], parent, side, l.depth]);
    }
  }
  // An older server may not have sampled every node of the answer; the answer must still be drawn.
  const last = found.nodes.length - 1;
  found.nodes.forEach((node, k) => {
    if (idToIndex.has(node.id)) return;
    const side: Side = k * 2 < last ? 0 : 1;
    idToIndex.set(node.id, n.length);
    n.push([node.id, node.label, kindOf[node.type], side, side, side ? last - k : k]);
  });
  return { n, lv, path: found.nodes.map((node) => idToIndex.get(node.id) as number) };
}
