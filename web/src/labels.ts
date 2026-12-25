import type { ApiNode } from "./api";

const endpoint = "https://www.wikidata.org/w/api.php";

// Names for a shared link, straight from Wikidata, so the boxes are filled before the server answers.
export async function fetchLabels(ids: string[], signal?: AbortSignal): Promise<Map<string, string>> {
  const url = `${endpoint}?action=wbgetentities&props=labels&languages=en&format=json&origin=*&ids=${ids.join("|")}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`labels ${res.status}`);
  const body = (await res.json()) as { entities?: Record<string, { labels?: { en?: { value: string } } }> };
  const idToLabel = new Map<string, string>();
  for (const [id, entity] of Object.entries(body.entities ?? {})) {
    const label = entity.labels?.en?.value;
    if (label) idToLabel.set(id, label);
  }
  return idToLabel;
}

// The boxes only need an id and a name; the server's own answer replaces them.
export const namedStub = (id: string, label: string): ApiNode => ({
  id,
  label,
  type: "person",
  url: `https://www.wikidata.org/wiki/${id}`,
});
