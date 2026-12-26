import type { ApiNode, NodeType } from "./api";

// The best-known names ship as a static file, so suggestions work while the server sleeps.
// Rows are [id, label, type, year or 0, lifespan or ""], best known first (see scripts/build-names.ts).
type Row = [string, string, number, number, string];
export interface LocalName {
  node: ApiNode;
  key: string; // the label folded for matching
}

const typeWord: NodeType[] = ["person", "person", "discovery", "astronomical", "field"];

// Same folding the server does: lowercase, common accents removed.
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ß/g, "ss")
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(/[łøđı]/g, (c) => ({ ł: "l", ø: "o", đ: "d", ı: "i" })[c] ?? c);
}

let loading: Promise<LocalName[]> | null = null;

export function loadNames(): Promise<LocalName[]> {
  loading ??= fetch(`${import.meta.env.BASE_URL}names.json`)
    .then((res) => (res.ok ? (res.json() as Promise<Row[]>) : []))
    .then((rows) =>
      rows.map(([id, label, type, year, span]) => ({
        key: fold(label),
        node: {
          id,
          label,
          type: typeWord[type] ?? "field",
          year: year || undefined,
          description: span ? `(${span})` : undefined,
          url: `https://www.wikidata.org/wiki/${id}`,
        },
      })),
    )
    .catch(() => {
      loading = null; // try again on the next keystroke
      return [];
    });
  return loading;
}

// matchNames returns up to limit names whose label, or any word in it, starts with query.
// The list is already best known first; an exact label still goes before the rest.
export function matchNames(names: LocalName[], query: string, limit: number): ApiNode[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const exact: ApiNode[] = [];
  const rest: ApiNode[] = [];
  for (const { key, node } of names) {
    if (key === q) exact.push(node);
    else if (key.startsWith(q) || key.includes(` ${q}`)) rest.push(node);
  }
  return [...exact, ...rest].slice(0, limit);
}
