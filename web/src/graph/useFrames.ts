import { useEffect, useRef } from "react";

// useFrames calls tick on every animation frame while the tab is visible. A hidden tab draws nothing, and
// onResume is told how long it was hidden so a clock can skip that time.
export function useFrames(tick: (now: number) => void, onResume?: (hiddenMs: number) => void) {
  const latest = useRef({ tick, onResume });
  latest.current = { tick, onResume };
  useEffect(() => {
    let raf = 0;
    let hiddenAt = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      latest.current.tick(now);
    };
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
        hiddenAt = performance.now();
      } else if (!raf) {
        latest.current.onResume?.(performance.now() - hiddenAt);
        raf = requestAnimationFrame(frame);
      }
    };
    if (!document.hidden) raf = requestAnimationFrame(frame);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
}

export const prefersCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
