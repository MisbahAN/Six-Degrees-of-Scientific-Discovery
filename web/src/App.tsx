import { useCallback, useEffect, useRef, useState } from "react";
import { type ApiNode, type FoundPath, getPath } from "./api";
import { Page } from "./Chrome";
import { HowItWorks } from "./HowItWorks";
import { NodeDetails } from "./NodeDetails";
import { PathStory } from "./PathStory";
import { SearchBar } from "./SearchBar";
import { first, last, savedPathFor, savedPaths } from "./saved";
import { pairToSearch, parsePair } from "./urlState";

export function App() {
  const [page, setPage] = useState(location.hash);
  useEffect(() => {
    const onHash = () => {
      setPage(location.hash);
      scrollTo(0, 0);
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  return <Page>{page === "#how-it-works" ? <HowItWorks /> : <Explorer />}</Page>;
}

interface Answer {
  from: ApiNode;
  to: ApiNode;
  path: FoundPath | null;
}

const start = savedPaths[0] as FoundPath;
const startAnswer: Answer = { from: first(start), to: last(start), path: start };

function Explorer() {
  const [answer, setAnswer] = useState(startAnswer);
  const [status, setStatus] = useState<"idle" | "searching" | "error">("idle");
  const [selected, setSelected] = useState<ApiNode | null>(null);
  const abort = useRef<AbortController | null>(null);

  const show = useCallback((from: string, to: string) => {
    abort.current?.abort();
    setSelected(null);
    const saved = savedPathFor(from, to);
    if (saved) {
      setAnswer({ from: first(saved), to: last(saved), path: saved });
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    setStatus("searching");
    getPath(from, to, controller.signal)
      .then((r) => {
        setAnswer({ from: r.from, to: r.to, path: r.found ? (r as FoundPath) : null });
        setStatus("idle");
      })
      .catch((err: Error) => err.name !== "AbortError" && setStatus("error"));
  }, []);

  const trace = (from: ApiNode, to: ApiNode) => {
    history.pushState(null, "", pairToSearch({ from: from.id, to: to.id }));
    show(from.id, to.id);
  };

  // A shared link and the back and forward buttons both land here.
  useEffect(() => {
    const fromUrl = () => {
      const pair = parsePair(location.search);
      if (pair) show(pair.from, pair.to);
      else {
        setAnswer(startAnswer);
        setStatus("idle");
      }
    };
    fromUrl();
    addEventListener("popstate", fromUrl);
    return () => removeEventListener("popstate", fromUrl);
  }, [show]);

  const { path } = answer;
  const hops = path?.hops.length ?? 0;
  return (
    <main>
      <section className="hero wrap">
        <h1>How are two scientific ideas connected?</h1>
        <p className="lede">
          The shortest chain of real Wikidata relations between any two ideas or scientists.
        </p>
        <SearchBar busy={status === "searching"} from={answer.from} to={answer.to} onTrace={trace} />
      </section>
      <section className="result wrap" aria-label="Result" data-busy={status === "searching"}>
        <p className="status" role="status">
          {status === "searching"
            ? "Searching…"
            : status === "error"
              ? "The search failed. Try again."
              : path
                ? `${hops} ${hops === 1 ? "hop" : "hops"}, ${path.visited.toLocaleString()} ideas explored`
                : `No chain connects ${answer.from.label} and ${answer.to.label} in the data we hold.`}
        </p>
        {path && <PathStory path={path} selected={selected?.id ?? null} onSelect={setSelected} />}
      </section>
      {selected && <NodeDetails node={selected} onClose={() => setSelected(null)} />}
    </main>
  );
}
