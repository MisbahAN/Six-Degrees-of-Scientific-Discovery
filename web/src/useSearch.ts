import { useCallback, useEffect, useRef, useState } from "react";
import { type ApiNode, type FoundPath, openSearch, type SearchHandle, type ServerMessage } from "./api";
import { buildReplay, type LevelMessage, type Replay } from "./graph/replay";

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

const wakingAfterMs = 1_000;
const giveUpAfterMs = 60_000;

// useSearch owns what the result shows: the last answer, and one running search at a time.
export function useSearch(initial: Answer | null) {
  const [answer, setAnswer] = useState(initial);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  // Each new answer plays from the start; instant means it is shown finished.
  const [play, setPlay] = useState({ key: 0, instant: false });
  const run = useRef(0); // a search is current only while its number is
  const socket = useRef<SearchHandle | null>(null);
  const running = useRef("");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const stop = useCallback(() => {
    run.current++;
    running.current = "";
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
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
    (from: string, to: string, instant = false) => {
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
      let ends: { from: ApiNode; to: ApiNode } | null = null;
      const levels: LevelMessage[] = [];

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
        stop();
        setAnswer(done);
        setPlay((p) => ({ key: p.key + 1, instant }));
        setPhase({ name: "idle" });
      };

      // The socket opens at once and is retried until the host answers, so no separate wake-up
      // request can block a search. A sleeping host takes up to a minute to answer.
      const attempt = () => {
        socket.current = openSearch(
          from,
          to,
          (msg) => {
            if (!current()) return;
            if (msg.type === "start") {
              ends = { from: msg.from, to: msg.to };
              setPhase({ name: "searching" });
            } else if (msg.type === "level") levels.push(msg);
            else finish(msg);
          },
          (dropped) => {
            if (!dropped || !current()) return;
            if (ends) return fail("Connection lost. Try again.");
            timers.current.push(setTimeout(() => current() && attempt(), 2_000));
          },
        );
      };

      setPhase({ name: "searching" });
      timers.current.push(
        setTimeout(() => current() && !ends && setPhase({ name: "waking" }), wakingAfterMs),
        setTimeout(() => current() && fail("The server did not answer in a minute."), giveUpAfterMs),
      );
      attempt();
    },
    [stop],
  );

  return { answer, phase, play, search, show, attach, again, cancel };
}
