import type { ApiNode, FoundPath } from "./api";
import data from "./savedPaths.json";

// Real search results, saved at build time from the graph version below, so the example pairs
// show instantly and need no server.
export const graphVersion: string = data.graphVersion;
export const savedPaths = data.paths as FoundPath[];

export const first = (path: FoundPath): ApiNode => path.nodes[0] as ApiNode;
export const last = (path: FoundPath): ApiNode => path.nodes[path.nodes.length - 1] as ApiNode;

export function savedPathFor(from: string, to: string): FoundPath | undefined {
  return savedPaths.find((p) => first(p).id === from && last(p).id === to);
}
