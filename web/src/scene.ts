import Graph from "graphology";
import Sigma from "sigma";
import type { ApiNode, Constellation, LevelNode } from "./api";
import { childPosition, type Point } from "./positions";

type Side = "start" | "end";
type Kind = "base" | "explored" | "path" | "endpoint";

interface Attrs {
  x: number;
  y: number;
  size: number;
  label: string;
  kind: Kind;
  side?: Side;
  degree: number;
  hubLabel: string;
  [key: string]: unknown;
}

const hubLabels = 12;

// Scene is the drawing: a faint map of well-connected nodes, with the live search
// lit up on top of it. All colours come from the page's CSS variables.
export class Scene {
  private graph = new Graph<Attrs>({ type: "undirected" });
  private sigma: Sigma<Attrs>;
  private ends: { from: string; to: string } | null = null;
  private added = new Set<string>(); // nodes this search created; the backdrop keeps the rest
  private live = new Set<string>(); // edges this search created
  private pathNodes = new Set<string>();
  private pathEdges = new Set<string>();
  private colors = readColors();
  private onTheme = () => {
    this.colors = readColors();
    this.sigma.setSetting("labelColor", { color: this.colors.text });
  };

  constructor(container: HTMLElement, backdrop: Constellation) {
    const hubIds = new Set(
      [...backdrop.nodes]
        .sort((a, b) => b.degree - a.degree)
        .slice(0, hubLabels)
        .map((n) => n.id),
    );
    for (const n of backdrop.nodes) {
      this.graph.addNode(n.id, {
        x: n.x,
        y: n.y,
        size: 1.5 + Math.min(3, Math.log10(n.degree + 1)),
        label: hubIds.has(n.id) ? n.label : "",
        hubLabel: hubIds.has(n.id) ? n.label : "",
        kind: "base",
        degree: n.degree,
      });
    }
    for (const [a, b] of backdrop.edges) {
      const from = backdrop.nodes[a]?.id;
      const to = backdrop.nodes[b]?.id;
      if (from && to) this.graph.mergeEdge(from, to);
    }
    this.sigma = new Sigma(this.graph, container, {
      renderEdgeLabels: false,
      zIndex: true,
      labelRenderedSizeThreshold: 0,
      labelColor: { color: this.colors.text },
      labelFont: "Geist Variable, system-ui, sans-serif",
      labelSize: 13,
      defaultEdgeColor: this.colors.edge,
      nodeReducer: (id, attrs) => this.nodeStyle(id, attrs),
      edgeReducer: (id, attrs) => this.edgeStyle(id, attrs),
    });
    matchMedia("(prefers-color-scheme: light)").addEventListener("change", this.onTheme);
  }

  /** Starts a new search: clears the last one and marks both ends. */
  begin(from: ApiNode, to: ApiNode) {
    this.clear();
    const spots: Point[] = [from, to].map((n, i) => this.position(n.id) ?? { x: i === 0 ? -0.7 : 0.7, y: 0 });
    for (const [i, n] of [from, to].entries()) {
      this.place(n.id, n.label, "endpoint", i === 0 ? "start" : "end", spots[i] as Point);
      this.graph.setNodeAttribute(n.id, "label", n.label);
    }
    this.ends = { from: from.id, to: to.id };
    void this.sigma.getCamera().animatedReset();
    this.sigma.refresh();
  }

  /** Lights up one slice of a breadth-first level. */
  reveal(nodes: LevelNode[], side: Side, depth: number) {
    if (!this.ends) return;
    const toward = this.position(side === "start" ? this.ends.to : this.ends.from) as Point;
    for (const n of nodes) {
      if (this.graph.hasNode(n.id)) {
        if (this.graph.getNodeAttribute(n.id, "kind") === "base") this.mark(n.id, side);
      } else {
        const parent = this.position(n.parent) ?? toward;
        this.place(n.id, n.label, "explored", side, childPosition(parent, n.id, depth, toward));
      }
      if (n.parent && this.graph.hasNode(n.parent)) this.link(n.parent, n.id);
    }
    this.sigma.refresh();
  }

  /** Dims everything but the answer. Nodes the sample missed are placed along the straight line. */
  showPath(path: ApiNode[]) {
    this.pathNodes = new Set(path.map((n) => n.id));
    this.pathEdges.clear();
    const a = this.position(path[0]?.id ?? "");
    const b = this.position(path.at(-1)?.id ?? "");
    // place every missing node before linking: mergeEdge would create an unplaced one
    for (const [i, n] of path.entries()) {
      if (!this.graph.hasNode(n.id) && a && b) {
        const t = i / (path.length - 1);
        this.place(n.id, n.label, "path", "start", {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t + Math.sin(t * Math.PI) * 0.2,
        });
      }
    }
    for (const [i, n] of path.entries()) {
      this.graph.setNodeAttribute(n.id, "label", n.label);
      const next = path[i + 1];
      if (next) this.pathEdges.add(this.link(n.id, next.id));
    }
    this.sigma.refresh();
    this.frame(path);
  }

  // Zooms in so the path fills the screen: it is the answer, the rest is context.
  private frame(path: ApiNode[]) {
    const spots = path.flatMap((n) => this.sigma.getNodeDisplayData(n.id) ?? []);
    if (spots.length === 0) return;
    const xs = spots.map((p) => p.x);
    const ys = spots.map((p) => p.y);
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 800;
    void this.sigma.getCamera().animate(
      {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2,
        ratio: Math.min(1.6, Math.max(0.1, span * (innerWidth < innerHeight ? 2.2 : 2.8))),
      },
      { duration },
    );
  }

  /** Removes every node a search added and returns the map to its resting state. */
  clear() {
    for (const id of this.added) this.graph.dropNode(id);
    this.added.clear();
    this.graph.forEachNode((id) =>
      this.graph.mergeNodeAttributes(id, {
        kind: "base",
        side: undefined,
        label: this.graph.getNodeAttribute(id, "hubLabel"),
      }),
    );
    for (const id of this.live) if (this.graph.hasEdge(id)) this.graph.dropEdge(id);
    this.live.clear();
    this.ends = null;
    this.pathNodes.clear();
    this.pathEdges.clear();
    this.sigma.refresh();
  }

  destroy() {
    matchMedia("(prefers-color-scheme: light)").removeEventListener("change", this.onTheme);
    this.sigma.kill();
  }

  private position(id: string): Point | null {
    if (!this.graph.hasNode(id)) return null;
    return { x: this.graph.getNodeAttribute(id, "x"), y: this.graph.getNodeAttribute(id, "y") };
  }

  private place(id: string, label: string, kind: Kind, side: Side, at: Point) {
    if (this.graph.hasNode(id)) return this.mark(id, side);
    this.added.add(id);
    this.graph.addNode(id, {
      ...at,
      size: kind === "endpoint" ? 9 : 3,
      label: kind === "endpoint" ? label : "",
      kind,
      side,
      degree: 0,
      hubLabel: "",
    });
  }

  private link(a: string, b: string): string {
    const [key, created] = this.graph.mergeEdge(a, b);
    if (created) this.live.add(key);
    return key;
  }

  private mark(id: string, side: Side) {
    this.graph.mergeNodeAttributes(id, { kind: "explored", side });
  }

  private nodeStyle(id: string, a: Attrs) {
    const c = this.colors;
    const sideColor = a.side === "end" ? c.endpoint : c.path;
    if (this.pathNodes.size > 0) {
      if (this.pathNodes.has(id)) {
        const isEnd = id === this.ends?.from || id === this.ends?.to;
        return {
          ...a,
          color: isEnd ? c.endpoint : c.path,
          size: isEnd ? 11 : 8,
          forceLabel: true,
          zIndex: 3,
        };
      }
      return { ...a, color: c.node, size: a.size * 0.7, label: "", zIndex: 0 };
    }
    if (id === this.ends?.from || id === this.ends?.to)
      return { ...a, color: c.endpoint, size: 10, forceLabel: true, zIndex: 3 };
    if (a.kind === "explored") return { ...a, color: sideColor, size: Math.max(a.size, 3.5), zIndex: 2 };
    return { ...a, color: c.node, zIndex: 1 };
  }

  private edgeStyle(id: string, a: { color?: string; size?: number }) {
    if (this.pathEdges.has(id)) return { ...a, color: this.colors.path, size: 3, zIndex: 3 };
    if (this.pathNodes.size > 0) return { ...a, color: this.colors.edge, hidden: false, size: 0.6 };
    return this.live.has(id)
      ? { ...a, color: this.colors.edgeLive, size: 1.2 }
      : { ...a, color: this.colors.edge, size: 0.6 };
  }
}

function readColors() {
  const css = getComputedStyle(document.documentElement);
  const get = (name: string) => css.getPropertyValue(name).trim();
  return {
    text: get("--text"),
    path: get("--path"),
    endpoint: get("--endpoint"),
    edge: get("--edge"),
    edgeLive: get("--text-faint"),
    node: get("--node"),
  };
}
