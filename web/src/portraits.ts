import { useEffect, useState } from "react";
import type { ApiNode } from "./api";

export interface Portrait {
  src: string;
  credit: string;
  licence: string;
  page: string;
}

interface Claim {
  rank: string;
  mainsnak: { datavalue?: { value: string } };
}
interface WikidataReply {
  claims?: { P18?: Claim[] };
}
interface CommonsPage {
  title: string;
  imageinfo?: {
    thumburl: string;
    descriptionurl: string;
    extmetadata?: Record<string, { value: string } | undefined>;
  }[];
}
interface CommonsReply {
  query?: { pages: Record<string, CommonsPage> };
}

const api = (host: string, params: Record<string, string>) =>
  `https://${host}/w/api.php?${new URLSearchParams({ ...params, format: "json", origin: "*" })}`;

// Wikidata lists several images for some people; the one marked preferred wins.
export function pickFile(claims: Claim[] | undefined): string | undefined {
  const usable = (claims ?? []).filter((c) => c.mainsnak.datavalue);
  return (usable.find((c) => c.rank === "preferred") ?? usable.find((c) => c.rank === "normal"))?.mainsnak
    .datavalue?.value;
}

// Only licences that allow showing the photo with credit. Unclear, non-commercial and no-derivatives
// licences, and anything flagged non-free, mean no photo.
const freeLicence = /^(CC0|CC BY(-SA)?\b|Public domain|PD\b)/i;
const restricted = /\b(NC|ND)\b/i;

// The credit arrives as HTML; it is shown as plain text, so dropping the tags is enough.
const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
const plainText = (html: string) =>
  html.replace(/<[^>]*>/g, "").replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => entities[e] ?? "");

export function toPortrait(page: CommonsPage): Portrait | null {
  const info = page.imageinfo?.[0];
  const meta = info?.extmetadata;
  const licence = meta?.LicenseShortName?.value ?? "";
  if (!info || !freeLicence.test(licence) || restricted.test(licence)) return null;
  const nonFree = meta?.NonFree?.value;
  if (nonFree && nonFree !== "false") return null;
  const artist = meta?.Artist?.value;
  const credit = artist ? plainText(artist) : "";
  return {
    src: info.thumburl,
    credit: credit.trim() || "Unknown author",
    licence,
    page: info.descriptionurl,
  };
}

const cache = new Map<string, Portrait | null>();

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(4_000) });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}

// loadPortraits asks Wikidata for each person's image (P18) and Commons for its licence, once for the whole path. Any failure or slow reply just means no photo.
export async function loadPortraits(ids: string[]): Promise<Map<string, Portrait>> {
  const wanted = ids.filter((id) => !cache.has(id));
  if (wanted.length > 0) {
    try {
      // One small request each: asking for whole entities returns every claim, megabytes for a famous person.
      const replies = await Promise.all(
        wanted.map((id) =>
          getJSON<WikidataReply>(
            api("www.wikidata.org", { action: "wbgetclaims", entity: id, property: "P18" }),
          ),
        ),
      );
      const idToFile = new Map<string, string>();
      wanted.forEach((id, i) => {
        const file = pickFile(replies[i]?.claims?.P18);
        if (file) idToFile.set(id, file);
      });
      const titleToPortrait = new Map<string, Portrait | null>();
      if (idToFile.size > 0) {
        const titles = [...idToFile.values()].map((f) => `File:${f}`).join("|");
        const commons = await getJSON<CommonsReply>(
          api("commons.wikimedia.org", {
            action: "query",
            titles,
            prop: "imageinfo",
            iiprop: "url|extmetadata",
            iiurlwidth: "360",
            iilimit: "1",
          }),
        );
        for (const page of Object.values(commons.query?.pages ?? {}))
          titleToPortrait.set(page.title, toPortrait(page));
      }
      for (const id of wanted) {
        const file = idToFile.get(id);
        cache.set(id, file ? (titleToPortrait.get(`File:${file.replaceAll("_", " ")}`) ?? null) : null);
      }
    } catch {
      return new Map(); // not cached, so a later search can try again
    }
  }
  const found = new Map<string, Portrait>();
  for (const id of ids) {
    const p = cache.get(id);
    if (p) found.set(id, p);
  }
  return found;
}

export function usePortraits(nodes: ApiNode[]): Map<string, Portrait> {
  const [found, setFound] = useState(new Map<string, Portrait>());
  const ids = nodes
    .filter((n) => n.type === "person")
    .map((n) => n.id)
    .join();
  useEffect(() => {
    let current = true;
    setFound(new Map());
    if (ids) loadPortraits(ids.split(",")).then((m) => current && setFound(m));
    return () => {
      current = false;
    };
  }, [ids]);
  return found;
}
