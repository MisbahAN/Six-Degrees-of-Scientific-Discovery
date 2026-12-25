import { useEffect, useState } from "react";
import { getMeta } from "./api";

interface Counts {
  nodes: number;
  edges: number;
  people: number;
  fields: number;
  discoveries: number;
  discoveriesExclAstro: number;
  astronomicalObjects: number;
  edgesByRelation: Record<string, number>;
}

const fmt = (n: number) => n.toLocaleString();

type Meta = { version: string; builtAt: string; stats: Counts };

function useMeta() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    getMeta()
      .then((m) => setMeta(m as unknown as Meta))
      .catch(() => setFailed(true));
  }, []);
  return { meta, failed };
}

// Facts is the strip under the map: the size of the graph the server holds right now.
export function Facts() {
  const { meta } = useMeta();
  const s = meta?.stats;
  if (!s?.nodes) return null;
  const items: [string, number][] = [
    ["ideas, people and fields", s.nodes],
    ["links between them", s.edges],
    ["discoveries", s.discoveries],
    ["people", s.people],
  ];
  return (
    <dl className="facts">
      {items.map(([label, n]) => (
        <div key={label}>
          <dd>{fmt(n)}</dd>
          <dt>{label}</dt>
        </div>
      ))}
    </dl>
  );
}

// Stats shows what the running server actually holds, read from its own metadata.
export function Stats() {
  const { meta, failed } = useMeta();
  if (failed) return <p className="note">Live numbers are unavailable right now.</p>;
  if (!meta?.stats?.nodes) return <p className="note">Loading the numbers…</p>;
  const s = meta.stats;
  return (
    <div className="stats">
      <dl>
        <div>
          <dt>Ideas, people and fields</dt>
          <dd>{fmt(s.nodes)}</dd>
        </div>
        <div>
          <dt>Links between them</dt>
          <dd>{fmt(s.edges)}</dd>
        </div>
        <div>
          <dt>Discoveries</dt>
          <dd>{fmt(s.discoveries)}</dd>
        </div>
        <div>
          <dt>…without astronomical objects</dt>
          <dd>{fmt(s.discoveriesExclAstro)}</dd>
        </div>
        <div>
          <dt>People</dt>
          <dd>{fmt(s.people)}</dd>
        </div>
        <div>
          <dt>Fields</dt>
          <dd>{fmt(s.fields)}</dd>
        </div>
      </dl>
      <table>
        <thead>
          <tr>
            <th>Wikidata property</th>
            <th>Links</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(s.edgesByRelation)
            .sort((a, b) => b[1] - a[1])
            .map(([prop, n]) => (
              <tr key={prop}>
                <td>
                  <a href={`https://www.wikidata.org/wiki/Property:${prop}`} target="_blank" rel="noreferrer">
                    {prop}
                  </a>
                </td>
                <td>{fmt(n)}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <p className="note">
        Graph version {meta.version}, built {meta.builtAt.slice(0, 10)}. Read live from the server.
      </p>
    </div>
  );
}
