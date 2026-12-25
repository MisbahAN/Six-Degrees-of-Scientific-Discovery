import type { ApiNode, Connection } from "./api";

export interface ExploreNode {
  id: string;
  label: string;
  x: number;
  y: number;
  step: number | null; // position on the path; null for a neighbour
  side: "start" | "end" | null;
}

export interface ExploreEdge {
  from: string;
  to: string;
  onPath: boolean;
}

const maxNodes = 99; // fewer than 100, all worth reading
const perStepLimit = 12;

// layoutExplore puts the path on a line, step by step, and each step's neighbours on a ring around it.
// So position means something: along the line is progress along the path, near a step is linked to it.
// A vertical layout is for tall screens, so labels beside the line never meet.
export function layoutExplore(
  path: ApiNode[],
  neighbours: Connection[][],
  vertical: boolean,
): { nodes: ExploreNode[]; edges: ExploreEdge[] } {
  const perStep = Math.max(0, Math.min(perStepLimit, Math.floor((maxNodes - path.length) / path.length)));
  const place = (along: number, across: number) =>
    vertical ? { x: across, y: along } : { x: along, y: across };
  const nodes: ExploreNode[] = [];
  const edges: ExploreEdge[] = [];
  const seen = new Set(path.map((n) => n.id));

  path.forEach((node, i) => {
    const wobble = i % 2 === 0 ? -0.12 : 0.12; // alternate sides so neighbouring labels do not touch
    nodes.push({
      id: node.id,
      label: node.label,
      ...place(i, wobble),
      step: i,
      side: i === 0 ? "start" : i === path.length - 1 ? "end" : null,
    });
    const next = path[i + 1];
    if (next) edges.push({ from: node.id, to: next.id, onPath: true });
  });

  path.forEach((node, i) => {
    const fresh = (neighbours[i] ?? []).filter((c) => !seen.has(c.node.id)).slice(0, perStep);
    fresh.forEach((c, k) => {
      seen.add(c.node.id);
      // Fan the neighbours over the free half circles above and below the line.
      const above = k % 2 === 0;
      const slot = Math.floor(k / 2);
      const slots = Math.ceil(fresh.length / 2);
      const angle = (above ? 1 : -1) * (Math.PI * (0.18 + (0.64 * (slot + 0.5)) / slots));
      const wobble = i % 2 === 0 ? -0.12 : 0.12;
      nodes.push({
        id: c.node.id,
        label: c.node.label,
        ...place(i + Math.cos(angle) * 0.42, wobble + Math.sin(angle) * 0.42),
        step: null,
        side: null,
      });
      edges.push({ from: node.id, to: c.node.id, onPath: false });
    });
  });
  return { nodes, edges };
}
