import type { ApiNode } from "./api";

// The server sends each relation worded in its true direction; this adds the verb for a sentence.
const sentence: Record<string, string> = {
  "influenced by": "was influenced by",
  influenced: "influenced",
  "discovered or invented by": "was discovered by",
  "discovered or invented": "discovered",
  "student of": "was a student of",
  "teacher of": "taught",
  "doctoral advisor": "had as doctoral advisor",
  "doctoral advisor of": "advised",
  "studied by": "is studied by",
  studies: "studies",
  "named after": "is named after",
  "namesake of": "is the namesake of",
  "works in": "works in",
  "field of": "is a field of",
  "part of": "is part of",
  includes: "includes",
  "kind of": "is a kind of",
  "has kind": "has the kind",
};

export const relationWords = (phrase: string) => sentence[phrase] ?? phrase;

// "(1879–1955)" in the description gives a lifespan; otherwise the single year we hold.
export function years(node: ApiNode): string {
  const span = node.description?.match(/\((\d{3,4})\s*[–-]\s*(\d{3,4})?\)/);
  if (span?.[2]) return `${span[1]}–${span[2]}`;
  if (span) return `born ${span[1]}`; // no end year: the person is alive
  if (!node.year) return "";
  // the snapshot counts astronomically (year 0 exists), so -383 is 384 BC
  const year = node.year <= 0 ? `${1 - node.year} BC` : String(node.year);
  return node.type === "person" ? `born ${year}` : year;
}

export function initials(label: string): string {
  const words = label.split(/\s+/).filter(Boolean);
  const pick = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return pick
    .map((w) => Array.from(w ?? "")[0])
    .join("")
    .toUpperCase();
}

export const shortName = (node: ApiNode) =>
  node.type === "person" ? (node.label.split(/\s+/).pop() ?? node.label) : node.label;
