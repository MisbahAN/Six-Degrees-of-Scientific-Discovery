export type NodeType = "person" | "discovery" | "astronomical" | "field";

export interface ApiNode {
  id: string;
  label: string;
  description?: string;
  type: NodeType;
  year?: number;
  url: string;
}

export interface Hop {
  property: string;
  phrase: string;
  out: boolean;
}

export interface LevelNode {
  id: string;
  label: string;
  type: NodeType;
  parent: string;
}

export interface Connection {
  node: ApiNode;
  phrase: string;
  source: string;
}

export interface FoundPath {
  nodes: ApiNode[];
  hops: Hop[];
  visited: number;
  millis: number;
}

// Messages the server streams for one search. A "level" is one breadth-first round.
export type ServerMessage =
  | { type: "start"; from: ApiNode; to: ApiNode }
  | { type: "level"; side: "start" | "end"; depth: number; reached: number; nodes: LevelNode[] }
  | ({ type: "path" } & FoundPath)
  | { type: "no_path"; visited: number }
  | { type: "error"; message: string };

// Set VITE_API_URL when the API is on another host; empty means same origin (the dev proxy).
const base: string = import.meta.env.VITE_API_URL ?? "";

async function getJSON<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(base + path, { signal });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export const searchNodes = (q: string, signal?: AbortSignal) =>
  getJSON<{ results: ApiNode[] }>(`/api/search?q=${encodeURIComponent(q)}&limit=8`, signal).then(
    (r) => r.results,
  );

export const getPath = (from: string, to: string, signal?: AbortSignal) =>
  getJSON<{ found: boolean; from: ApiNode; to: ApiNode } & Partial<FoundPath>>(
    `/api/path?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    signal,
  );

export const getHealth = (signal?: AbortSignal) => getJSON<{ status: string }>("/healthz", signal);

export const getSurprise = () => getJSON<{ from: ApiNode; to: ApiNode }>("/api/surprise");

export const getNode = (id: string) =>
  getJSON<{ node: ApiNode; degree: number; connections: Connection[] }>(
    `/api/node/${encodeURIComponent(id)}`,
  );

export const getMeta = () =>
  getJSON<{ version: string; builtAt: string; stats: Record<string, unknown> }>("/api/meta");

export interface SearchHandle {
  close(): void;
}

// openSearch streams one search. onClose fires once, with true when the socket ended without a final message.
export function openSearch(
  from: string,
  to: string,
  onMessage: (msg: ServerMessage) => void,
  onClose: (dropped: boolean) => void,
): SearchHandle {
  const origin = base ? base.replace(/^http/, "ws") : location.origin.replace(/^http/, "ws");
  const socket = new WebSocket(`${origin}/api/ws`);
  let finished = false;
  socket.onopen = () => socket.send(JSON.stringify({ type: "search", from, to }));
  socket.onmessage = (event) => {
    const msg = JSON.parse(String(event.data)) as ServerMessage;
    if (msg.type === "path" || msg.type === "no_path" || msg.type === "error") finished = true;
    onMessage(msg);
    if (finished) socket.close(1000);
  };
  socket.onclose = () => onClose(!finished);
  socket.onerror = () => socket.close();
  return { close: () => socket.close(1000) };
}
