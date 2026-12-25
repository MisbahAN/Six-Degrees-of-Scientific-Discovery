import { useCallback, useEffect, useRef, useState } from "react";
import { type ApiNode, type FoundPath, openSearch, type SearchHandle, type ServerMessage } from "./api";
import { buildReplay, type LevelMessage, type Replay } from "./graph/replay";
import { markServerDown, serverUp, whenUp } from "./server";

export interface Answer {
  from: ApiNode;
  to: ApiNode;
  path: FoundPath | null;
  visited: number;
  replay: Replay | null; // how the search ran, for the picture; null while a saved one loads
}

export type Phase =
  | { name: "idle" }
  | { name: "waking" }
  | { name: "searching" }
  | { name: "error"; message: string; retry: [string, string] };

// useSearch owns what the result shows: the last answer, and one running search at a time.
export function useSearch(initial: Answer | null) {
  const [answer, setAnswer] = useState(initial);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  // Each new answer plays from the start; instant means it is shown finished.
  const [play, setPlay] = useState({ key: 0, instant: false });
  const run = useRef(0); // a search is current only while its number is
  const socket = useRef<SearchHandle | null>(null);
  const running = useRef("");

  const stop = useCallback(() => {
    run.current++;
    running.current = "";
    socket.current?.close();
    socket.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const cancel = useCallback(() => {
    stop();
    setPhase({ name: "idle" });
  }, [stop]);

  const show = useCallback(
    (next: Answer | null, instant = false) => {
      stop();
      setAnswer(next);
      setPlay((p) => ({ key: p.key + 1, instant }));
      setPhase({ name: "idle" });
    },
    [stop],
  );

  // A saved replay arrives after its answer is already showing; it replaces it without a restart.
  const attach = useCallback((replay: Replay, id: string) => {
    setAnswer((a) => (a && !a.replay && a.from.id + a.to.id === id ? { ...a, replay } : a));
  }, []);

  const again = useCallback(() => setPlay((p) => ({ key: p.key + 1, instant: false })), []);

  const search = useCallback(
    (from: string, to: string, instant = false, retried = false) => {
      const key = `${from}>${to}`;
      if (running.current === key) return; // a double click
      stop();
      running.current = key;
      const id = run.current;
      const current = () => run.current === id;
      const fail = (message: string) => {
        stop();
        setPhase({ name: "error", message, retry: [from, to] });
      };

      const start = () => {
        let ends: { from: ApiNode; to: ApiNode } | null = null;
        const levels: LevelMessage[] = [];
        setPhase({ name: "searching" });

        const finish = (msg: ServerMessage) => {
          if (!current()) return;
          if (msg.type === "error" || !ends)
            return fail(msg.type === "error" ? msg.message : "Unexpected reply.");
          const done: Answer =
            msg.type === "path"
              ? {
                  ...ends,
                  path: msg,
                  visited: msg.visited,
                  replay: buildReplay(ends.from, ends.to, levels, msg),
                }
              : { ...ends, path: null, visited: msg.type === "no_path" ? msg.visited : 0, replay: null };
          setAnswer(done);
          setPlay((p) => ({ key: p.key + 1, instant }));
          setPhase({ name: "idle" });
          running.current = "";
        };

        socket.current = openSearch(
          from,
          to,
          (msg) => {
            if (!current()) return;
            if (msg.type === "start") ends = { from: msg.from, to: msg.to };
            else if (msg.type === "level") levels.push(msg);
            else finish(msg);
          },
          (dropped) => {
            if (!dropped || !current()) return;
            // The host may have gone back to sleep since the last check: wake it once, then retry.
            if (!ends && !retried) {
              markServerDown();
              running.current = "";
              search(from, to, instant, true);
            } else fail("Connection lost. Try again.");
          },
        );
      };

      if (serverUp()) return start();
      setPhase({ name: "waking" });
      whenUp().then(
        () => current() && start(),
        (err: Error) => current() && fail(err.message),
      );
    },
    [stop],
  );

  return { answer, phase, play, search, show, attach, again, cancel };
}
