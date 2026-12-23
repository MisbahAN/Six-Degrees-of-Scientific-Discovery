import { expect, test } from "vitest";
import { adjacencyFrom, bidirectionalFrames, plainCount } from "./toySearch";

// a-b-c-d-e in a line, plus a wide fan hanging off a.
const edges: [string, string][] = [
  ["a", "b"],
  ["b", "c"],
  ["c", "d"],
  ["d", "e"],
  ...["x1", "x2", "x3", "x4", "x5"].map((x): [string, string] => ["a", x]),
];
const adjacency = adjacencyFrom(edges);

test("the sides meet on a node both have reached", () => {
  const last = bidirectionalFrames(adjacency, "e", "a").at(-1);
  expect(last?.meeting).not.toBeNull();
  expect(last?.startSeen.has(last?.meeting ?? "")).toBe(true);
  expect(last?.endSeen.has(last?.meeting ?? "")).toBe(true);
});

test("a wide fan at the target is never opened", () => {
  const last = bidirectionalFrames(adjacency, "e", "a").at(-1);
  expect(last?.endSeen.has("x1")).toBe(false);
  expect(plainCount(adjacency, "a", "e")).toBeGreaterThan(plainCount(adjacency, "e", "a"));
});

test("no meeting when the ends are not connected", () => {
  const split = adjacencyFrom([
    ["a", "b"],
    ["c", "d"],
  ]);
  expect(bidirectionalFrames(split, "a", "d").at(-1)?.meeting).toBeNull();
});
