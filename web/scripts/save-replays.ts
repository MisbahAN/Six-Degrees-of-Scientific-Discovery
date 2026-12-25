// Saves the rounds of every example search, so they play at once while the server sleeps.
// Run a local server on the same graph version first, then: node scripts/save-replays.ts
import { mkdirSync, writeFileSync } from "node:fs";
import type { FoundPath, ServerMessage } from "../src/api.ts";
import { buildReplay, type LevelMessage } from "../src/graph/replay.ts";
import saved from "../src/savedPaths.json" with { type: "json" };

const url = process.env.API_WS ?? "ws://localhost:8080/api/ws";
const origin = process.env.ALLOW_ORIGIN ?? "http://localhost:5173";

function run(from: string, to: string): Promise<{ levels: LevelMessage[]; ends: [any, any]; path: FoundPath }> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, { headers: { Origin: origin } } as never);
    const levels: LevelMessage[] = [];
    let ends: [any, any] | null = null;
    socket.onopen = () => socket.send(JSON.stringify({ type: "search", from, to }));
    socket.onerror = () => reject(new Error(`cannot reach ${url}`));
    socket.onmessage = (e) => {
      const msg = JSON.parse(String(e.data)) as ServerMessage;
      if (msg.type === "start") ends = [msg.from, msg.to];
      else if (msg.type === "level") levels.push(msg);
      else if (msg.type === "path" && ends) {
        socket.close();
        resolve({ levels, ends, path: msg });
      } else reject(new Error(`${from} to ${to}: ${msg.type}`));
    };
  });
}

mkdirSync(new URL("../public/replays/", import.meta.url), { recursive: true });
for (const p of saved.paths as FoundPath[]) {
  const from = p.nodes[0]?.id as string;
  const to = p.nodes[p.nodes.length - 1]?.id as string;
  const { levels, ends, path } = await run(from, to);
  const replay = buildReplay(ends[0], ends[1], levels, path);
  writeFileSync(new URL(`../public/replays/${from}-${to}.json`, import.meta.url), JSON.stringify(replay));
  console.log(from, to, replay.n.length, "nodes", replay.lv.length, "rounds");
}
