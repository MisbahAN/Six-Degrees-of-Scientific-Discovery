import { useEffect, useRef, useState } from "react";
import { type ApiNode, type Connection, getNode } from "./api";
import { years } from "./relations";

interface Props {
  node: ApiNode;
  onClose(): void;
}

// NodeDetails is a side panel (a bottom sheet on phones): what one idea is, a few links out, and its source.
export function NodeDetails({ node, onClose }: Props) {
  const [connections, setConnections] = useState<Connection[] | null>(null);
  const close = useRef<HTMLButtonElement>(null);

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

  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside className="details" aria-label={`About ${node.label}`}>
      <button ref={close} type="button" className="close" onClick={onClose} aria-label="Close details">
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      <h2>{node.label}</h2>
      <p className="meta">{[node.type, years(node)].filter(Boolean).join(", ")}</p>
      {node.description && <p>{node.description}</p>}
      {connections && connections.length > 0 && (
        <>
          <h3>Linked to</h3>
          <ul>
            {connections.map((c) => (
              <li key={c.node.id + c.phrase}>
                {c.phrase} <b>{c.node.label}</b>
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
