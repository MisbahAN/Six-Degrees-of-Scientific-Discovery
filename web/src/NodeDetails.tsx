import { useEffect, useState } from "react";
import { type ApiNode, type Connection, getNode } from "./api";

interface Props {
  node: ApiNode;
  onClose(): void;
}

// NodeDetails shows what one idea is and a few real links out of it, with the Wikidata source.
export function NodeDetails({ node, onClose }: Props) {
  const [connections, setConnections] = useState<Connection[] | null>(null);

  useEffect(() => {
    let current = true;
    setConnections(null);
    getNode(node.id)
      .then((r) => current && setConnections(r.connections))
      .catch(() => current && setConnections([]));
    return () => {
      current = false;
    };
  }, [node.id]);

  return (
    <aside className="details" aria-label={`About ${node.label}`}>
      <button type="button" className="close" onClick={onClose} aria-label="Close details">
        ×
      </button>
      <h2>{node.label}</h2>
      <p className="meta">{[node.type, node.year || null].filter(Boolean).join(" · ")}</p>
      {node.description && <p>{node.description}</p>}
      {connections && connections.length > 0 && (
        <>
          <h3>Linked to</h3>
          <ul>
            {connections.map((c) => (
              <li key={c.node.id + c.phrase}>
                <span>{c.phrase}</span> {c.node.label} <code>{c.source}</code>
              </li>
            ))}
          </ul>
        </>
      )}
      <a href={node.url} target="_blank" rel="noreferrer">
        Source: Wikidata {node.id}
      </a>
    </aside>
  );
}
