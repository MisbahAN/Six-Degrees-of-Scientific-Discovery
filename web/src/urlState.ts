// The address carries the search, so a result can be shared: /?from=Q937&to=Q1.
const itemId = /^Q[1-9][0-9]{0,9}$/;

export interface Pair {
  from: string;
  to: string;
}

export function parsePair(search: string): Pair | null {
  const params = new URLSearchParams(search);
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  return itemId.test(from) && itemId.test(to) ? { from, to } : null;
}

export function pairToSearch(pair: Pair): string {
  return `?from=${pair.from}&to=${pair.to}`;
}
