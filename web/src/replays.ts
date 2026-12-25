import type { ApiNode, FoundPath } from "./api";
import { buildReplay, type Replay } from "./graph/replay";

// The example searches are saved with their rounds, so they play at once while the server sleeps.
// If a saved file is missing, the answer alone still plays, just without the clouds.
export async function loadReplay(from: ApiNode, to: ApiNode, found: FoundPath): Promise<Replay> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}replays/${from.id}-${to.id}.json`);
    if (res.ok) {
      const replay = (await res.json()) as Replay;
      if (Array.isArray(replay.n) && Array.isArray(replay.path)) return replay;
    }
  } catch {
    // fall through to the answer alone
  }
  return buildReplay(from, to, [], found);
}
