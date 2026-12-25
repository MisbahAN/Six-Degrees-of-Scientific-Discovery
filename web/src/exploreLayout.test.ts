import { describe, expect, it } from "vitest";
import type { ApiNode, Connection } from "./api";
import { layoutExplore } from "./exploreLayout";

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
