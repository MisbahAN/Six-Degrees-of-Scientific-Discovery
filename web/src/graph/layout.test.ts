import { expect, test } from "vitest";
import { layoutGraph, roundStepTime } from "./layout";
import { buildReplay, type LevelMessage } from "./replay";

const person = (id: string) => ({ id, label: id, type: "person" as const, url: "" });
const found = { nodes: [person("A"), person("M"), person("B")], hops: [], visited: 5, millis: 0 };
const levels: LevelMessage[] = [
  {
    side: "start",
    depth: 1,
    reached: 2,
    nodes: [
      { id: "M", label: "M", type: "person", parent: "A" },
      { id: "X", label: "X", type: "field", parent: "A" },
    ],
  },
  { side: "end", depth: 1, reached: 1, nodes: [{ id: "Y", label: "Y", type: "field", parent: "B" }] },
];

test("a replay keeps parents before children and the path in order", () => {
  const replay = buildReplay(person("A"), person("B"), levels, found);
  expect(replay.path.map((i) => replay.n[i]?.[0])).toEqual(["A", "M", "B"]);
  for (const [i, node] of replay.n.entries()) expect(node[3]).toBeLessThan(i);
});

test("a path node the server left out is still drawn", () => {
  const replay = buildReplay(person("A"), person("B"), [], found);
  expect(replay.n.map((n) => n[0])).toContain("M");
});

test("the layout puts every path node in a row and the clouds on their anchors", () => {
  const replay = buildReplay(person("A"), person("B"), levels, found);
  const layout = layoutGraph(replay, { W: 1200, minH: 700, top: 200 });
  expect(layout.B).toHaveLength(3);
  expect(layout.end).toBeGreaterThan(layout.poseAt);
  expect(layout.anchor[replay.n.findIndex((n) => n[0] === "X")]).toBe(0);
  expect(layout.anchor[replay.n.findIndex((n) => n[0] === "Y")]).toBe(2);
});

test("at each step of the explainer no later round has been born", () => {
  const replay = buildReplay(person("A"), person("B"), levels, found);
  const layout = layoutGraph(replay, { W: 1200, minH: 460, top: 0, compact: true });
  replay.lv.forEach((_, k) => {
    const t = roundStepTime(layout, k + 1);
    replay.n.forEach((node, i) => {
      const round = replay.lv.findIndex(([side, depth]) => side === node[4] && depth === node[5]);
      if (round > k) expect(layout.birth[i]).toBeGreaterThan(t);
    });
  });
});
