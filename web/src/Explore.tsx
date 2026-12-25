import { useEffect, useRef, useState } from "react";
import { type ApiNode, type Connection, getNode } from "./api";
import { type ExploreNode, layoutExplore } from "./exploreLayout";

interface Props {
  path: ApiNode[];
  onClose(): void;
}

// Explore is a full-screen view of a path and the ideas linked to each step. It is loaded only when
// opened, so the first page never pays for sigma.
export default function Explore({ path, onClose }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [neighbours, setNeighbours] = useState<Connection[][] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    close.current?.focus();
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      opener?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    let current = true;
    Promise.all(path.map((n) => getNode(n.id).then((r) => r.connections)))
      .then((all) => current && setNeighbours(all))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [path]);

  useEffect(() => {
    const container = stage.current;
    if (!neighbours || !container) return;
    let kill: (() => void) | undefined;
    const vertical = container.clientHeight > container.clientWidth;
    const { nodes, edges } = layoutExplore(path, neighbours, vertical);
    draw(container, nodes, edges).then((stop) => {
      kill = stop;
    });
    return () => kill?.();
  }, [neighbours, path]);

  return (
    <div className="explore" role="dialog" aria-modal="true" aria-label="Explore around this path">
      <header>
        <p>Each step of the path, with up to 12 ideas linked to it.</p>
        <button ref={close} type="button" className="outline" onClick={onClose}>
          Close
        </button>
      </header>
      <div ref={stage} className="explore-stage" />
      {!neighbours && !failed && <p className="explore-note">Loading neighbours…</p>}
      {failed && <p className="explore-note">Could not load the neighbours. Close and try again.</p>}
      {neighbours && (
        <ul className="sr-only">
          {path.map((n, i) => (
            <li key={n.id}>
              {n.label}: {(neighbours[i] ?? []).map((c) => `${c.phrase} ${c.node.label}`).join(", ")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

async function draw(
  container: HTMLElement,
  nodes: ExploreNode[],
  edges: { from: string; to: string; onPath: boolean }[],
) {
  const [{ default: Graph }, { default: Sigma }] = await Promise.all([import("graphology"), import("sigma")]);
  const colours = {
    text: css("--text"),
    muted: css("--muted"),
    border: css("--border"),
    bg: css("--bg"),
    start: css("--start"),
    end: css("--end"),
  };
  const graph = new Graph();
  for (const n of nodes) {
    const onPath = n.step !== null;
    graph.addNode(n.id, {
      label: n.label,
      x: n.x,
      y: n.y,
      size: onPath ? 9 : 5,
      color:
        n.side === "start"
          ? colours.start
          : n.side === "end"
            ? colours.end
            : onPath
              ? colours.text
              : colours.muted,
      forceLabel: onPath,
    });
  }
  for (const e of edges) {
    graph.addEdge(e.from, e.to, { size: e.onPath ? 2 : 1, color: e.onPath ? colours.text : colours.border });
  }

  let focus: string | null = null;
  const sigma = new Sigma(graph, container, {
    minCameraRatio: 0.2,
    maxCameraRatio: 1.2,
    cameraPanBoundaries: true,
    enableCameraRotation: false,
    labelFont: "Hanken Grotesk Variable, system-ui, sans-serif",
    labelSize: 14,
    labelColor: { color: colours.text },
    labelRenderedSizeThreshold: 1000, // other labels appear only on hover or tap
    defaultDrawNodeHover: (ctx, data, settings) => {
      const size = settings.labelSize;
      ctx.font = `${settings.labelWeight} ${size}px ${settings.labelFont}`;
      const w = ctx.measureText(data.label ?? "").width + 12;
      ctx.fillStyle = colours.bg;
      ctx.shadowColor = "rgb(0 0 0 / 0.2)";
      ctx.shadowBlur = 8;
      ctx.fillRect(data.x + data.size + 4, data.y - size, w, size * 2);
      ctx.shadowBlur = 0;
      ctx.fillStyle = colours.text;
      ctx.fillText(data.label ?? "", data.x + data.size + 10, data.y + size / 3);
    },
    nodeReducer: (id, data) => (id === focus ? { ...data, highlighted: true, forceLabel: true } : data),
  });
  sigma.on("clickNode", ({ node }) => {
    focus = node;
    sigma.refresh();
  });
  sigma.on("clickStage", () => {
    focus = null;
    sigma.refresh();
  });
  return () => sigma.kill();
}
