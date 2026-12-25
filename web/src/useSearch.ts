import { useCallback, useEffect, useRef, useState } from "react";
import { type ApiNode, type FoundPath, openSearch, type SearchHandle, type ServerMessage } from "./api";
import { markServerDown, serverUp, whenUp } from "./server";

export interface Answer {
  from: ApiNode;
  to: ApiNode;
  path: FoundPath | null;
  visited: number;
}

export interface StageLevel {
  side: "start" | "end";
  depth: number;
  reached: number;
  at: number; // when this column may appear, in performance.now() time
}

export type Phase =
  | { name: "idle" }
  | { name: "waking" }
  | { name: "searching"; from: ApiNode | null; to: ApiNode | null; levels: StageLevel[]; closing: boolean }
  | { name: "error"; message: string; retry: [string, string] };

// Levels appear 90 ms apart, each gap 15% shorter than the last, so any number of levels fits in
// about 0.6 s; the touch and fade add 0.4 s. A search with many levels still ends within 1.4 s.
const firstGap = 90;
const shrink = 0.85;
const touchMs = 420;
const fadeMs = 260;

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// useSearch owns what the result area shows: the last answer, and one running search at a time.
export function useSearch(initial: Answer | null) {
  const [answer, setAnswer] = useState(initial);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const run = useRef(0); // a search is current only while its number is
  const socket = useRef<SearchHandle | null>(null);
  const timers = useRef<number[]>([]);
  const running = useRef("");

  const stop = useCallback(() => {
    run.current++;
    running.current = "";
    socket.current?.close();
    socket.current = null;
    for (const t of timers.current) clearTimeout(t);
    timers.current = [];
  }, []);
  useEffect(() => stop, [stop]);

  const cancel = useCallback(() => {
    stop();
    setPhase({ name: "idle" });
  }, [stop]);

  const show = useCallback(
    (next: Answer | null) => {
      stop();
      setAnswer(next);
      setPhase({ name: "idle" });
    },
    [stop],
  );

  const search = useCallback(
    (from: string, to: string, retried = false) => {
      const key = `${from}>${to}`;
      if (running.current === key) return; // a double click
      stop();
      running.current = key;
      const id = run.current;
      const current = () => run.current === id;
      const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
      const fail = (message: string) => {
        stop();
        setPhase({ name: "error", message, retry: [from, to] });
      };

      const start = () => {
        let ends: { from: ApiNode; to: ApiNode } | null = null;
        let levels: StageLevel[] = [];
        let lastAt = performance.now();
        const animate = !reducedMotion();
        setPhase({ name: "searching", from: null, to: null, levels: [], closing: false });

        const finish = (msg: ServerMessage) => {
          if (!current()) return;
          if (msg.type === "error" || !ends)
            return fail(msg.type === "error" ? msg.message : "Unexpected reply.");
          const done: Answer =
            msg.type === "path"
              ? { ...ends, path: msg, visited: msg.visited }
              : { ...ends, path: null, visited: msg.type === "no_path" ? msg.visited : 0 };
          setAnswer(done);
          setPhase({ name: "idle" });
          running.current = "";
        };

        socket.current = openSearch(
          from,
          to,
          (msg) => {
            if (!current()) return;
            if (msg.type === "start") {
              ends = { from: msg.from, to: msg.to };
              setPhase((p) => (p.name === "searching" ? { ...p, from: msg.from, to: msg.to } : p));
            } else if (msg.type === "level") {
              if (!animate) return;
              const gap = firstGap * shrink ** levels.length;
              lastAt = Math.max(performance.now(), lastAt + gap);
              levels = [...levels, { side: msg.side, depth: msg.depth, reached: msg.reached, at: lastAt }];
              const shown = levels;
              setPhase((p) => (p.name === "searching" ? { ...p, levels: shown } : p));
            } else if (!animate || msg.type === "error") {
              finish(msg);
            } else {
              const wait = Math.max(0, lastAt - performance.now());
              later(
                () => setPhase((p) => (p.name === "searching" ? { ...p, closing: true } : p)),
                wait + touchMs - fadeMs,
              );
              later(() => finish(msg), wait + touchMs);
            }
          },
          (dropped) => {
            if (!dropped || !current()) return;
            // The host may have gone back to sleep since the last check: wake it once, then retry.
            if (!ends && !retried) {
              markServerDown();
              running.current = "";
              search(from, to, true);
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

  return { answer, phase, search, show, cancel };
}
