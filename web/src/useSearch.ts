import { useCallback, useEffect, useRef, useState } from "react";
import { type ApiNode, type FoundPath, openSearch, type SearchHandle } from "./api";
import { Replay } from "./replay";
import type { Scene } from "./scene";

export type SearchState =
  | { phase: "idle" }
  | { phase: "searching"; from: ApiNode; to: ApiNode; explored: number; depth: number }
  | { phase: "found"; from: ApiNode; to: ApiNode; path: FoundPath }
  | { phase: "no_path"; from: ApiNode; to: ApiNode; visited: number }
  | { phase: "error"; message: string };

// A level is shown for this long, however fast the server found it.
const levelMs = 900;
const stepsPerLevel = 6;

// useSearch runs one search at a time: it streams levels from the server and
// replays them onto the scene at a pace people can follow.
export function useSearch(scene: Scene | null) {
  const [state, setState] = useState<SearchState>({ phase: "idle" });
  const socket = useRef<SearchHandle | null>(null);
  const replay = useRef<Replay | null>(null);

  const stop = useCallback(() => {
    socket.current?.close();
    replay.current?.stop();
    socket.current = replay.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const run = useCallback(
    (from: string, to: string) => {
      if (!scene) return;
      stop();
      let ends: { from: ApiNode; to: ApiNode } | null = null;
      let explored = 0;
      const player = new Replay(
        {
          onNodes: (nodes, level) => {
            scene.reveal(nodes, level.side, level.depth);
            explored += nodes.length;
            if (ends) setState({ phase: "searching", ...ends, explored, depth: level.depth });
          },
          onDone: (last) => {
            if (!ends) return;
            if (last.type === "path") {
              scene.showPath(last.nodes);
              setState({ phase: "found", ...ends, path: last });
            } else if (last.type === "no_path")
              setState({ phase: "no_path", ...ends, visited: last.visited });
            else if (last.type === "error") setState({ phase: "error", message: last.message });
          },
        },
        levelMs,
        stepsPerLevel,
      );
      replay.current = player;
      socket.current = openSearch(
        from,
        to,
        (msg) => {
          if (msg.type === "start") {
            ends = { from: msg.from, to: msg.to };
            scene.begin(msg.from, msg.to);
            setState({ phase: "searching", ...ends, explored: 0, depth: 0 });
          }
          player.push(msg);
        },
        (dropped) => {
          if (dropped) setState({ phase: "error", message: "Connection lost. Try again." });
        },
      );
    },
    [scene, stop],
  );

  const reset = useCallback(() => {
    stop();
    scene?.clear();
    setState({ phase: "idle" });
  }, [scene, stop]);

  return { state, run, reset };
}
