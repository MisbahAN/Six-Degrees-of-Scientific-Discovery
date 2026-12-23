import { expect, test } from "vitest";
import { childPosition, hash01 } from "./positions";

test("hash is steady and in range", () => {
  expect(hash01("Q42")).toBe(hash01("Q42"));
  for (const id of ["Q1", "Q2", "Q99999"]) {
    expect(hash01(id)).toBeGreaterThanOrEqual(0);
    expect(hash01(id)).toBeLessThan(1);
  }
});

test("children land on the side of the node the search is heading for", () => {
  const parent = { x: 0, y: 0 };
  for (const toward of [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
  ]) {
    for (let i = 0; i < 50; i++) {
      const child = childPosition(parent, `Q${i}`, 1, toward);
      expect(child.x * toward.x + child.y * toward.y).toBeGreaterThan(0);
    }
  }
});
