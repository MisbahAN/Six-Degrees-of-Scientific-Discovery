import { useEffect, useState } from "react";
import { type ApiNode, getSurprise } from "./api";
import { examples } from "./examples";
import { NodeSearch } from "./NodeSearch";

interface Props {
  busy: boolean;
  initial: { from: ApiNode; to: ApiNode } | null;
  onTrace(from: ApiNode, to: ApiNode): void;
}

export function SearchBar({ busy, initial, onTrace }: Props) {
  const [from, setFrom] = useState<ApiNode | null>(null);
  const [to, setTo] = useState<ApiNode | null>(null);

  useEffect(() => {
    if (initial) {
      setFrom(initial.from);
      setTo(initial.to);
    }
  }, [initial]);

  const surprise = () =>
    getSurprise()
      .then((pair) => {
        setFrom(pair.from);
        setTo(pair.to);
        onTrace(pair.from, pair.to);
      })
      .catch(() => {});

  return (
    <form
      className="bar"
      onSubmit={(e) => {
        e.preventDefault();
        if (from && to) onTrace(from, to);
      }}
    >
      <NodeSearch label="From" value={from} onChange={setFrom} />
      <span className="arrow" aria-hidden="true">
        ⟶
      </span>
      <NodeSearch label="To" value={to} onChange={setTo} />
      <button type="submit" className="cta" disabled={!from || !to || busy}>
        Trace the path
      </button>
      <button type="button" className="ghost" onClick={surprise} disabled={busy}>
        Surprise me
      </button>
      <div className="examples">
        <span>Try</span>
        {examples.map((pair) => (
          <button
            key={pair.from.id + pair.to.id}
            type="button"
            disabled={busy}
            onClick={() => {
              setFrom(pair.from);
              setTo(pair.to);
              onTrace(pair.from, pair.to);
            }}
          >
            {pair.from.label} → {pair.to.label}
          </button>
        ))}
      </div>
    </form>
  );
}
