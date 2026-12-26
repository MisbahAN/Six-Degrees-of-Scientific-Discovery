import { expect, test } from "vitest";
import { fold, type LocalName, matchNames } from "./names";

const name = (id: string, label: string): LocalName => ({
  key: fold(label),
  node: { id, label, type: "person", url: "" },
});
const list = [
  name("1", "Isaac Newton"),
  name("2", "Newton's laws of motion"),
  name("3", "Louis Pasteur"),
  name("4", "Newton"),
];

test("matches the start of any word and ignores accents", () => {
  expect(matchNames(list, "pásteur", 8).map((n) => n.id)).toEqual(["3"]);
  expect(matchNames(list, "motion", 8).map((n) => n.id)).toEqual(["2"]);
});

test("an exact label comes first, then the stored order", () => {
  expect(matchNames(list, "newton", 8).map((n) => n.id)).toEqual(["4", "1", "2"]);
});

test("one letter or nothing matches nothing", () => {
  expect(matchNames(list, "n", 8)).toEqual([]);
});
