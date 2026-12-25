import type { ApiNode, Connection } from "./api";

export interface ExploreNode {
  id: string;
  label: string;
  x: number;
  y: number;
  step: number | null; // position on the path; null for a neighbour
  side: "start" | "end" | null;
  phrase: string | null; // how a neighbour relates to its step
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
      phrase: null,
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
        phrase: c.phrase,
      });
      edges.push({ from: node.id, to: c.node.id, onPath: false });
    });
  });
  return { nodes, edges };
}

export interface Comb {
  nodes: ExploreNode[];
  edges: ExploreEdge[];
  pitch: number; // width of one step's column, in pixels
}

// layoutComb is for wide screens, in pixels so a label can never meet a line or a dot. Each step has a
// column. Its neighbours stack above and below it on a vertical line through the step, and their names sit
// to the right of the dots. The step's own name sits below-left of it, clear of both the line and the stack.
export function layoutComb(path: ApiNode[], neighbours: Connection[][], width: number, height: number): Comb {
  const margin = 96; // room for the first step's name, which sits to its left
  const pitch = (width - margin - 24) / path.length;
  const perStep = Math.max(0, Math.min(perStepLimit, Math.floor((maxNodes - path.length) / path.length)));
  const midY = height / 2;
  const perSide = Math.ceil(perStep / 2);
  const rowGap = Math.min(30, perSide ? (midY - 80) / perSide : 30);
  const nodes: ExploreNode[] = [];
  const edges: ExploreEdge[] = [];
  const seen = new Set(path.map((n) => n.id));

  path.forEach((node, i) => {
    const x = margin + (i + 0.5) * pitch;
    nodes.push({
      id: node.id,
      label: node.label,
      x,
      y: midY,
      step: i,
      side: i === 0 ? "start" : i === path.length - 1 ? "end" : null,
      phrase: null,
    });
    const next = path[i + 1];
    if (next) edges.push({ from: node.id, to: next.id, onPath: true });
    const fresh = (neighbours[i] ?? []).filter((c) => !seen.has(c.node.id)).slice(0, perStep);
    fresh.forEach((c, k) => {
      seen.add(c.node.id);
      const slot = Math.floor(k / 2);
      const dy = 64 + slot * rowGap;
      nodes.push({
        id: c.node.id,
        label: c.node.label,
        x,
        y: k % 2 === 0 ? midY - dy : midY + dy + 8,
        step: null,
        side: null,
        phrase: c.phrase,
      });
      edges.push({ from: node.id, to: c.node.id, onPath: false });
    });
  });
  return { nodes, edges, pitch };
}
