import type { ApiNode } from "../api";
import type { Kind, Replay } from "./replay";

const kinds: Record<string, Kind> = { person: 0, field: 1, discovery: 2, astronomical: 3 };

// Two nodes and no rounds: the picture while the server wakes, with just the two ends glowing.
export function endsReplay(from: ApiNode | null, to: ApiNode | null): Replay {
  return {
    n: [
      [from?.id ?? "", from?.label ?? "", kinds[from?.type ?? "person"] as Kind, -1, 0, 0],
      [to?.id ?? "", to?.label ?? "", kinds[to?.type ?? "person"] as Kind, -1, 1, 0],
    ],
    lv: [],
    path: [0, 1],
  };
}
