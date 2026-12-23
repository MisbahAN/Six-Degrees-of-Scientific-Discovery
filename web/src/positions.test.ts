import { expect, test } from "vitest";
import { childPosition, hash01 } from "./positions";

test("hash is steady and in range", () => {
  expect(hash01("Q42")).toBe(hash01("Q42"));
  for (const id of ["Q1", "Q2", "Q99999"]) {
    expect(hash01(id)).toBeGreaterThanOrEqual(0);
    expect(hash01(id)).toBeLessThan(1);
  }
});

test("children of the start side lean right, of the end side lean left", () => {
  const parent = { x: 0, y: 0 };
  let right = 0;
  let left = 0;
  for (let i = 0; i < 50; i++) {
    right += childPosition(parent, `Q${i}`, 1, 1).x > 0 ? 1 : 0;
    left += childPosition(parent, `Q${i}`, 1, -1).x < 0 ? 1 : 0;
  }
  expect(right).toBe(50);
  expect(left).toBe(50);
});
