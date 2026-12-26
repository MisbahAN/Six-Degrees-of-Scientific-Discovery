import { getMeta } from "./api";

// The free host sleeps when idle and can take about a minute to wake. whenUp only warms it up in the
// background, so a search never waits on it. It asks /api/meta, because content blockers drop paths like /healthz.
let up = false;
let waiting: Promise<void> | null = null;

export const serverUp = () => up;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function poll(): Promise<void> {
  const deadline = Date.now() + 120_000;
  for (;;) {
    try {
      await getMeta(AbortSignal.timeout(20_000));
      up = true;
      return;
    } catch {
      if (Date.now() > deadline) throw new Error("The server did not wake up. Try again in a minute.");
      await sleep(2_000);
    }
  }
}

export function whenUp(): Promise<void> {
  if (up) return Promise.resolve();
  waiting ??= poll().finally(() => {
    waiting = null;
  });
  return waiting;
}
