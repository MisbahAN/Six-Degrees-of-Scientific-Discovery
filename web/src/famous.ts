import type { ApiNode } from "./api";
import data from "./famous.json";

// About fifty well-known scientists and ideas. Every pair was checked against graph version 9a0d09d30ced
// and has a path, so "Surprise me" never ends in "no path".
const famous = data as ApiNode[];

export function surprisePair(random: () => number = Math.random): { from: ApiNode; to: ApiNode } {
  const i = Math.floor(random() * famous.length);
  const j = (i + 1 + Math.floor(random() * (famous.length - 1))) % famous.length;
  return { from: famous[i] as ApiNode, to: famous[j] as ApiNode };
}
