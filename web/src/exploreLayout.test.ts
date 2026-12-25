import { describe, expect, it } from "vitest";
import type { ApiNode, Connection } from "./api";
import { layoutComb, layoutExplore } from "./exploreLayout";

const node = (id: string): ApiNode => ({ id, label: id, type: "person", url: "" });
const links = (...ids: string[]): Connection[] =>
  ids.map((id) => ({ node: node(id), phrase: "x", source: "P1" }));

describe("layoutExplore", () => {
  const path = [node("A"), node("B"), node("C")];
  const out = layoutExplore(path, [links("B", "n1", "n2"), links("n1", "n3"), []], false);

  it("keeps the path in order along the line and marks both sides", () => {
    const [a, b, c] = out.nodes;
    expect([a?.side, b?.side, c?.side]).toEqual(["start", null, "end"]);
    expect(a?.x).toBeLessThan(b?.x ?? 0);
    expect(b?.x).toBeLessThan(c?.x ?? 0);
  });

  it("skips path nodes and shares a neighbour once", () => {
    expect(out.nodes.map((n) => n.id)).toEqual(["A", "B", "C", "n1", "n2", "n3"]);
    expect(out.edges.filter((e) => e.onPath)).toHaveLength(2);
  });

  it("stays under 100 nodes for a long path", () => {
    const long = Array.from({ length: 10 }, (_, i) => node(`P${i}`));
    const many = long.map((_, i) => links(...Array.from({ length: 20 }, (_, k) => `N${i}_${k}`)));
    expect(layoutExplore(long, many, true).nodes.length).toBeLessThan(100);
  });
});

describe("layoutComb", () => {
  const path = [node("A"), node("B")];
  const many = [links(...Array.from({ length: 12 }, (_, k) => `a${k}`)), links("b0", "b1")];
  const { nodes, pitch } = layoutComb(path, many, 1000, 800);

  it("gives each step its own column", () => {
    const [a, b] = nodes.filter((n) => n.step !== null);
    expect((b?.x ?? 0) - (a?.x ?? 0)).toBeCloseTo(pitch);
  });

  it("keeps stacked dots at least 28px apart", () => {
    const column = nodes.filter((n) => n.x === nodes[0]?.x).map((n) => n.y);
    const sorted = [...column].sort((p, q) => p - q);
    for (let i = 1; i < sorted.length; i++)
      expect((sorted[i] ?? 0) - (sorted[i - 1] ?? 0)).toBeGreaterThanOrEqual(28);
  });
});
