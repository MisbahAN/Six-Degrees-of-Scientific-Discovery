import { useEffect, useRef, useState } from "react";
import { type ApiNode, type Connection, getNode } from "./api";
import { type ExploreNode, layoutComb, layoutExplore } from "./exploreLayout";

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
  const [tapped, setTapped] = useState<ExploreNode | null>(null);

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
    const { clientWidth: width, clientHeight: height } = container;
    // Names are always shown on wide screens, where every step's column has room for one. Phones show a name on tap.
    const comb =
      width >= 720 && width / path.length >= minColumn ? layoutComb(path, neighbours, width, height) : null;
    const layout = comb ?? layoutExplore(path, neighbours, height > width);
    draw(
      container,
      layout.nodes,
      layout.edges,
      comb ? { width, height, pitch: comb.pitch } : null,
      setTapped,
    ).then((stop) => {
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
      {tapped && (
        <p className="explore-tap" role="status">
          <b>{tapped.label}</b>
          {tapped.phrase && <span>{tapped.phrase}</span>}
        </p>
      )}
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

const minColumn = 96;

interface Wide {
  width: number;
  height: number;
  pitch: number;
}

async function draw(
  container: HTMLElement,
  nodes: ExploreNode[],
  edges: { from: string; to: string; onPath: boolean }[],
  wide: Wide | null,
  onTap: (node: ExploreNode | null) => void,
) {
  const [{ default: Graph }, { default: Sigma }] = await Promise.all([import("graphology"), import("sigma")]);
  const colours = {
    text: css("--text"),
    muted: css("--muted"),
    border: css("--border"),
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
    });
  }
  // Two hidden corner nodes make the graph exactly the size of the stage, so one unit is one pixel.
  if (wide) {
    graph.addNode("corner-a", { x: 0, y: 0, size: 0, hidden: true });
    graph.addNode("corner-b", { x: wide.width, y: wide.height, size: 0, hidden: true });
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
    stagePadding: wide ? 0 : 30,
    renderLabels: false, // names are drawn as text below, so they can wrap and never overlap a line
    enableEdgeEvents: false,
    defaultDrawNodeHover: () => {},
    nodeReducer: (id, data) => (id === focus ? { ...data, highlighted: true } : data),
  });

  const names = new Map<string, HTMLElement>();
  let layer: HTMLElement | null = null;
  if (wide) {
    layer = document.createElement("div");
    layer.className = "explore-names";
    for (const n of nodes) {
      const el = document.createElement("span");
      el.textContent = n.label;
      el.title = n.label;
      el.className = n.step === null ? "neighbour" : "step";
      layer.append(el);
      names.set(n.id, el);
    }
    container.append(layer);
  }
  const place = () => {
    const ratio = sigma.getCamera().ratio;
    for (const n of nodes) {
      const el = names.get(n.id);
      if (!el || !wide) continue;
      const { x, y } = sigma.graphToViewport({ x: n.x, y: n.y });
      if (n.step === null) {
        el.style.maxWidth = `${Math.min((wide.pitch - 28) / ratio, wide.width - x - 18)}px`;
        el.style.transform = `translate(${x + 10}px, ${y - 10}px)`;
      } else {
        el.style.maxWidth = `${Math.min((wide.pitch - 24) / ratio, x - 18)}px`;
        el.style.transform = `translate(calc(${x - 10}px - 100%), ${y + 10}px)`;
      }
      el.dataset.on = String(n.id === focus);
    }
  };
  sigma.on("afterRender", place);
  place();

  const byId = new Map(nodes.map((n) => [n.id, n]));
  sigma.on("clickNode", ({ node }) => {
    focus = node;
    if (!wide) onTap(byId.get(node) ?? null);
    sigma.refresh();
  });
  sigma.on("clickStage", () => {
    focus = null;
    onTap(null);
    sigma.refresh();
  });
  return () => {
    layer?.remove();
    sigma.kill();
  };
}
