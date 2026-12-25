import { type ApiNode, getSurprise } from "./api";
import { shortName } from "./relations";
import { first, last, savedPaths } from "./saved";

interface Props {
  className: string;
  onTrace(from: ApiNode, to: ApiNode): void;
}

export function Examples({ className, onTrace }: Props) {
  const surprise = () =>
    getSurprise()
      .then((pair) => onTrace(pair.from, pair.to))
      .catch(() => {});
  return (
    <p className={`examples ${className}`}>
      <span>Try</span>
      {savedPaths.map((p) => (
        <button key={first(p).id + last(p).id} type="button" onClick={() => onTrace(first(p), last(p))}>
          {shortName(first(p))} to {shortName(last(p))}
        </button>
      ))}
      <button type="button" onClick={surprise} className="quiet">
        Surprise me
      </button>
    </p>
  );
}
