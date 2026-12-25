import { useEffect, useState } from "react";
import { type ApiNode, getSurprise } from "./api";
import { NodeSearch } from "./NodeSearch";
import { shortName } from "./relations";
import { first, last, savedPaths } from "./saved";

interface Props {
  busy: boolean;
  from: ApiNode | null;
  to: ApiNode | null;
  onTrace(from: ApiNode, to: ApiNode): void;
}

export function SearchBar({ busy, from: startFrom, to: startTo, onTrace }: Props) {
  const [from, setFrom] = useState(startFrom);
  const [to, setTo] = useState(startTo);

  // The shown path can change from outside (links, back and forward); the boxes follow it.
  useEffect(() => {
    setFrom(startFrom);
    setTo(startTo);
  }, [startFrom, startTo]);

  const trace = (a: ApiNode, b: ApiNode) => {
    setFrom(a);
    setTo(b);
    onTrace(a, b);
  };
  const surprise = () =>
    getSurprise()
      .then((pair) => trace(pair.from, pair.to))
      .catch(() => {});

  return (
    <div className="search">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (from && to) onTrace(from, to);
        }}
      >
        <NodeSearch label="From" value={from} onChange={setFrom} />
        <button
          type="button"
          className="swap"
          aria-label="Swap From and To"
          onClick={() => {
            setFrom(to);
            setTo(from);
          }}
        >
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            aria-hidden="true"
          >
            <path d="M4 8h14M18 8l-3-3M18 8l-3 3M20 16H6M6 16l3-3M6 16l3 3" />
          </svg>
        </button>
        <NodeSearch label="To" value={to} onChange={setTo} />
        <button type="submit" className="trace" disabled={!from || !to || busy}>
          Trace
        </button>
      </form>
      <p className="examples">
        <span>Try</span>
        {savedPaths.map((p) => (
          <button key={first(p).id + last(p).id} type="button" onClick={() => trace(first(p), last(p))}>
            {shortName(first(p))} to {shortName(last(p))}
          </button>
        ))}
        <button type="button" onClick={surprise} className="quiet">
          Surprise me
        </button>
      </p>
    </div>
  );
}
