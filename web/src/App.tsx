import { lazy, Suspense, useEffect, useState } from "react";
import type { ApiNode, FoundPath } from "./api";
import { Brief } from "./Brief";
import { Page } from "./Chrome";
import { Examples } from "./Examples";
import { HowItWorks } from "./HowItWorks";
import { fetchLabels, namedStub } from "./labels";
import { NodeDetails } from "./NodeDetails";
import { PathStory } from "./PathStory";
import { usePortraits } from "./portraits";
import { SearchBar } from "./SearchBar";
import { Stage } from "./Stage";
import { first, last, savedPathFor, savedPaths } from "./saved";
import { serverUp, whenUp } from "./server";
import { pairToSearch, parsePair } from "./urlState";
import { type Answer, useSearch } from "./useSearch";

const Explore = lazy(() => import("./Explore"));

export function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    if (location.hash === "#how-it-works") history.replaceState(null, "", "/how-it-works");
    const onPop = () => setPath(location.pathname);
    onPop();
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  return <Page>{path === "/how-it-works" ? <HowItWorks /> : <Explorer />}</Page>;
}

const start = savedPaths[0] as FoundPath;
const fromSaved = (path: FoundPath): Answer => ({
  from: first(path),
  to: last(path),
  path,
  visited: path.visited,
});

function Explorer() {
  const initialPair = parsePair(location.search);
  const initialSaved = initialPair ? savedPathFor(initialPair.from, initialPair.to) : start;
  const { answer, phase, search, show, cancel } = useSearch(initialSaved ? fromSaved(initialSaved) : null);
  const [selected, setSelected] = useState<ApiNode | null>(null);
  const [fresh, setFresh] = useState(false);
  const [exploring, setExploring] = useState(false);
  const [shared, setShared] = useState<{ from: ApiNode; to: ApiNode } | null>(null);

  // A shared link names both ends at once; the server's answer replaces the names when it comes.
  const nameShared = (pair: { from: string; to: string }) => {
    setShared(null);
    fetchLabels([pair.from, pair.to])
      .then((labels) => {
        const from = labels.get(pair.from);
        const to = labels.get(pair.to);
        if (from && to) setShared({ from: namedStub(pair.from, from), to: namedStub(pair.to, to) });
      })
      .catch(() => {});
  };

  const go = (from: string, to: string) => {
    setSelected(null);
    const saved = savedPathFor(from, to);
    if (saved) {
      setShared(null);
      setFresh(false);
      show(fromSaved(saved));
    } else {
      setFresh(true);
      search(from, to);
    }
  };

  const trace = (from: ApiNode, to: ApiNode) => {
    history.pushState(null, "", pairToSearch({ from: from.id, to: to.id }));
    go(from.id, to.id);
  };

  // A shared link and the back and forward buttons both land here. The server is woken early.
  // biome-ignore lint/correctness/useExhaustiveDependencies: set up once; go only closes over stable setters
  useEffect(() => {
    if (!serverUp()) whenUp().catch(() => {});
    const fromUrl = () => {
      const pair = parsePair(location.search);
      if (pair) {
        if (!savedPathFor(pair.from, pair.to)) nameShared(pair);
        go(pair.from, pair.to);
      } else go(start.nodes[0]?.id ?? "", start.nodes[start.nodes.length - 1]?.id ?? "");
    };
    if (initialPair && !initialSaved) fromUrl();
    addEventListener("popstate", fromUrl);
    return () => removeEventListener("popstate", fromUrl);
  }, []);

  const busy = phase.name === "searching" || phase.name === "waking";
  useEffect(() => {
    if (!busy) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cancel();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [busy, cancel]);

  const searching = phase.name === "searching";
  const waiting = phase.name === "waking" || (searching && !phase.from);
  const boxFrom =
    searching && phase.from
      ? phase.from
      : waiting
        ? (shared?.from ?? answer?.from ?? null)
        : (answer?.from ?? shared?.from ?? null);
  const boxTo =
    searching && phase.to
      ? phase.to
      : waiting
        ? (shared?.to ?? answer?.to ?? null)
        : (answer?.to ?? shared?.to ?? null);
  const path = answer?.path ?? null;
  const portraits = usePortraits(path?.nodes ?? []);

  return (
    <main id="main">
      <section className="hero wrap">
        <h1>How are two scientific ideas connected?</h1>
        <p className="lede">The shortest chain of real Wikidata relations between two ideas.</p>
        <SearchBar from={boxFrom} to={boxTo} onTrace={trace} />
        <Examples className="top" onTrace={trace} />
      </section>
      <section className="result wrap" aria-label="Result" data-busy={phase.name === "waking"}>
        <div className="result-head">
          <p className="status" role="status">
            <Status phase={phase} answer={answer} onRetry={(f, t) => search(f, t)} onCancel={cancel} />
          </p>
          {!searching && path && (
            <button type="button" className="outline" onClick={() => setExploring(true)}>
              Explore around this path
            </button>
          )}
        </div>
        {searching && <Stage from={phase.from} to={phase.to} levels={phase.levels} closing={phase.closing} />}
        {phase.name === "waking" && !path && (
          <div className="stage waiting">
            <p>The server sleeps when nobody is using it, so this first search can take up to a minute.</p>
          </div>
        )}
        {!searching && path && (
          <PathStory
            key={path.nodes.map((n) => n.id).join()}
            path={path}
            animate={fresh}
            portraits={portraits}
            selected={selected?.id ?? null}
            onSelect={setSelected}
          />
        )}
      </section>
      <div className="wrap">
        <Examples className="under" onTrace={trace} />
      </div>
      <Brief />
      {exploring && path && (
        <Suspense fallback={null}>
          <Explore path={path.nodes} onClose={() => setExploring(false)} />
        </Suspense>
      )}
      {selected && (
        <NodeDetails
          node={selected}
          portrait={portraits.get(selected.id)}
          onClose={() => setSelected(null)}
        />
      )}
    </main>
  );
}

function Status(props: {
  phase: ReturnType<typeof useSearch>["phase"];
  answer: Answer | null;
  onRetry(f: string, t: string): void;
  onCancel(): void;
}) {
  const { phase, answer } = props;
  switch (phase.name) {
    case "waking":
      return (
        <>
          Waking the server, up to a minute. <span className="hint">Esc cancels.</span>
          {cancelButton(props.onCancel)}
        </>
      );
    case "searching":
      return (
        <>
          Searching. <span className="hint">Esc cancels.</span>
          {cancelButton(props.onCancel)}
        </>
      );
    case "error":
      return (
        <>
          {phase.message}{" "}
          <button type="button" className="link" onClick={() => props.onRetry(...phase.retry)}>
            Try again
          </button>
        </>
      );
    case "idle": {
      if (!answer) return "";
      if (!answer.path)
        return `No chain connects ${answer.from.label} and ${answer.to.label} in the data we hold.`;
      const hops = answer.path.hops.length;
      return `${hops} ${hops === 1 ? "hop" : "hops"}, ${answer.visited.toLocaleString()} ideas explored`;
    }
  }
}

// Phones have no Escape key, so they get a button.
const cancelButton = (onCancel: () => void) => (
  <button type="button" className="link cancel" onClick={onCancel}>
    Cancel
  </button>
);
