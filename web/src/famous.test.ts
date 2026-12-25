import { expect, test } from "vitest";
import { surprisePair } from "./famous";

test("surprise picks two different ideas", () => {
  for (const r of [0, 0.5, 0.999]) {
    const { from, to } = surprisePair(() => r);
    expect(from.id).not.toBe(to.id);
  }
});
