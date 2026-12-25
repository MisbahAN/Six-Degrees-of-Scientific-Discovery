import { describe, expect, it } from "vitest";
import { initials, relationWords, years } from "./relations";

const node = { id: "Q1", label: "x", type: "person" as const, url: "" };

describe("relations", () => {
  it("words a relation as a sentence", () => {
    expect(relationWords("influenced by")).toBe("was influenced by");
    expect(relationWords("something new")).toBe("something new");
  });
  it("reads a lifespan from the description", () => {
    expect(years({ ...node, description: "physicist (1879–1955)", year: 1879 })).toBe("1879–1955");
    expect(years({ ...node, description: "Scottish philosopher (1711-1776)" })).toBe("1711–1776");
    expect(years({ ...node, year: 1971 })).toBe("born 1971");
    expect(years({ ...node, description: "mathematician (1934–)" })).toBe("born 1934");
    expect(years({ ...node, type: "discovery", year: 1957 })).toBe("1957");
    expect(years({ ...node, year: -383 })).toBe("born 384 BC");
    expect(years({ ...node, year: -286 })).toBe("born 287 BC");
  });
  it("takes first and last initials", () => {
    expect(initials("Johann Wilhelm Ritter")).toBe("JR");
    expect(initials("Aristotle")).toBe("A");
  });
});
