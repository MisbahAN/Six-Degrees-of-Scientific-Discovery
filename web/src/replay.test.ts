import { expect, test } from "vitest";
import type { LevelNode, ServerMessage } from "./api";
import { Replay } from "./replay";

const node = (id: string): LevelNode => ({ id, label: id, type: "discovery", parent: "Q0" });
const level = (depth: number, ids: string[]): ServerMessage => ({
  type: "level",
  side: "start",
  depth,
  reached: ids.length,
  nodes: ids.map(node),
});

test("plays levels in order in small steps, then the final message", async () => {
  const seen: string[] = [];
  let done: ServerMessage | null = null;
  const replay = new Replay(
    { onNodes: (nodes) => seen.push(nodes.map((n) => n.id).join("+")), onDone: (m) => (done = m) },
    100,
    2,
    async () => {},
  );
  replay.push({ type: "start", from: {} as never, to: {} as never });
  replay.push(level(1, ["a", "b", "c"]));
  replay.push(level(2, ["d"]));
  replay.push({ type: "no_path", visited: 4 });
  await new Promise((r) => setTimeout(r, 10));
  expect(seen).toEqual(["a+b", "c", "d"]);
  expect(done).toEqual({ type: "no_path", visited: 4 });
});

test("stop ends the replay without a final message", async () => {
  let done = false;
  const replay = new Replay({ onNodes: () => {}, onDone: () => (done = true) }, 100, 1, async () => {});
  replay.stop();
  replay.push(level(1, ["a"]));
  replay.push({ type: "no_path", visited: 1 });
  await new Promise((r) => setTimeout(r, 10));
  expect(done).toBe(false);
});
