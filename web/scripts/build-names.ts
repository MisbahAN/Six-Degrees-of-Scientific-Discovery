// Builds public/names.json: the best-known people, fields and discoveries, for suggestions that work while the
// server sleeps. Ranked by how many Wikipedias cover each item (Wikidata sitelinks); asteroids are left out.
// Run once per graph build, from web/, with the snapshot in ../data: node scripts/build-names.ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const minDegree = 2; // nodes with fewer links are rarely worth suggesting; sitelinks are counted for the rest
const parallel = 2;
const cacheFile = process.env.NAMES_CACHE ?? "/tmp/names-cache.json"; // lets an interrupted run resume
const keep = 5_000;

interface Row {
  id: string;
  label: string;
  type: number;
  year?: number;
  description?: string;
}

const nodes: Row[] = [];
const degree: number[] = [];
for (const line of gunzipSync(readFileSync("../data/graph/graph.jsonl.gz")).toString().split("\n")) {
  if (!line) continue;
  const row = JSON.parse(line);
  if (row.k === "n") {
    nodes.push({ id: row.id, label: row.l, type: row.t, year: row.y, description: row.d });
    degree.push(0);
  } else if (row.k === "e") {
    degree[row.s]++;
    degree[row.o]++;
  }
}

const best = nodes
  .map((node, i) => ({ node, degree: degree[i] as number }))
  .filter(({ node, degree }) => node.type !== 3 && degree >= minDegree)
  .map(({ node }) => node);

// A Wikipedia is a site key ending in "wiki" that is not one of the shared projects.
const notWikipedia = new Set(["commonswiki", "wikidatawiki", "specieswiki", "metawiki", "mediawikiwiki", "wikimaniawiki", "sourceswiki"]);
const languages = (sitelinks: Record<string, unknown>) =>
  Object.keys(sitelinks).filter((site) => site.endsWith("wiki") && !notWikipedia.has(site)).length;

const idToLanguages = new Map<string, number>(existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : []);
async function count(ids: string[]) {
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&props=sitelinks&format=json&ids=${ids.join("|")}`;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "six-degrees-names/1.0 (https://github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery/issues)" },
      });
      if (res.status === 429) {
        await new Promise((resolve) => setTimeout(resolve, (Number(res.headers.get("retry-after")) || 30) * 1_000));
        throw new Error("429");
      }
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { entities: Record<string, { sitelinks?: Record<string, unknown> }> };
      for (const [id, entity] of Object.entries(body.entities)) idToLanguages.set(id, languages(entity.sitelinks ?? {}));
      return;
    } catch (err) {
      if (attempt === 10) throw err;
      await new Promise((resolve) => setTimeout(resolve, 2_000 * attempt));
    }
  }
}
const batches: string[][] = [];
for (let at = 0; at < best.length; at += 50) {
  const ids = best.slice(at, at + 50).map((node) => node.id);
  if (ids.some((id) => !idToLanguages.has(id))) batches.push(ids);
}
let next = 0;
await Promise.all(
  Array.from({ length: parallel }, async () => {
    while (next < batches.length) {
      await count(batches[next++] as string[]);
      if (next % 100 === 0) {
        writeFileSync(cacheFile, JSON.stringify([...idToLanguages]));
        console.log(`${next} of ${batches.length} batches`);
      }
    }
  }),
);

// One row per name: [id, label, type, year or 0, lifespan like "1642–1727" or ""]. Best known first.
const top = best
  .sort((a, b) => (idToLanguages.get(b.id) ?? 0) - (idToLanguages.get(a.id) ?? 0))
  .slice(0, keep)
  .map((node) => {
    const span = node.description?.match(/\((\d{3,4}\s*[–-]\s*\d{3,4})\)/)?.[1]?.replace(/\s*-\s*/, "–").replace(/\s/g, "");
    return [node.id, node.label, node.type, node.year ?? 0, span ?? ""];
  });
writeFileSync(new URL("../public/names.json", import.meta.url), `${JSON.stringify(top)}\n`);
console.log(`${top.length} names; least covered one has ${idToLanguages.get(top[top.length - 1]?.[0] as string)} Wikipedias`);
