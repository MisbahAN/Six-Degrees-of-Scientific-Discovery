import { expect, test } from "vitest";
import { pairToSearch, parsePair } from "./urlState";

test("round trips a pair", () => {
  expect(parsePair(pairToSearch({ from: "Q937", to: "Q1" }))).toEqual({ from: "Q937", to: "Q1" });
});

test("rejects anything that is not two item ids", () => {
  for (const bad of ["", "?from=Q1", "?from=Q1&to=abc", "?from=Q1&to=Q0", "?from=<x>&to=Q2"]) {
    expect(parsePair(bad)).toBeNull();
  }
});
