import type { LevelNode, ServerMessage } from "./api";

type LevelMessage = Extract<ServerMessage, { type: "level" }>;

// The server answers in a few milliseconds. A Replay plays its levels back at a
// pace people can follow: one level every levelMs, with that level's nodes
// revealed in small steps. The final message is held until the last level is shown.
export interface ReplayHandlers {
  onNodes(nodes: LevelNode[], level: LevelMessage): void;
  onDone(final: ServerMessage): void;
}

export class Replay {
  private queue: LevelMessage[] = [];
  private final: ServerMessage | null = null;
  private busy = false;
  private stopped = false;

  constructor(
    private handlers: ReplayHandlers,
    private levelMs: number,
    private steps: number,
    private wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  push(msg: ServerMessage) {
    if (msg.type === "level") this.queue.push(msg);
    else if (msg.type !== "start") this.final = msg;
    void this.run();
  }

  stop() {
    this.stopped = true;
  }

  private async run() {
    if (this.busy) return;
    this.busy = true;
    while (!this.stopped) {
      const level = this.queue.shift();
      if (!level) break;
      const chunk = Math.max(1, Math.ceil(level.nodes.length / this.steps));
      for (let at = 0; at < level.nodes.length && !this.stopped; at += chunk) {
        this.handlers.onNodes(level.nodes.slice(at, at + chunk), level);
        await this.wait(this.levelMs / this.steps);
      }
      if (level.nodes.length === 0) await this.wait(this.levelMs / this.steps);
    }
    this.busy = false;
    if (!this.stopped && this.final && this.queue.length === 0) {
      const final = this.final;
      this.final = null;
      this.handlers.onDone(final);
    }
  }
}
