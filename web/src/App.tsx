import { useEffect, useRef, useState } from "react";
import type { ApiNode, FoundPath } from "./api";
import { Brief } from "./Brief";
import { Page } from "./Chrome";
import { Examples } from "./Examples";
import { GraphView } from "./graph/GraphView";
import { HowItWorks } from "./HowItWorks";
import { fetchLabels, namedStub } from "./labels";
import { NodeDetails } from "./NodeDetails";
import { usePortraits } from "./portraits";
import { loadReplay } from "./replays";
import { SearchBar } from "./SearchBar";
import { first, last, savedPathFor } from "./saved";
import { serverUp, whenUp } from "./server";
import { pairToSearch, parsePair } from "./urlState";
import { type Answer, useSearch } from "./useSearch";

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

// Curie to Darwin plays by itself the first time someone visits.
const startPair = { from: "Q7186", to: "Q1035" };
const seenKey = "sixdeg-seen";
const firstVisit = () => {
  try {
    return !localStorage.getItem(seenKey);
  } catch {
    return true;
  }
};
const wasFirstVisit = firstVisit(); // read once: React runs effects twice in development
const markSeen = () => {
  try {
    localStorage.setItem(seenKey, "1");
  } catch {
    // private mode: the animation plays again next time
  }
};

const fromSaved = (path: FoundPath): Answer => ({
  from: first(path),
  to: last(path),
  path,
  visited: path.visited,
  replay: null,
});

function Explorer() {
  const initialPair = parsePair(location.search) ?? startPair;
  const initialSaved = savedPathFor(initialPair.from, initialPair.to);
  const { answer, phase, play, search, show, attach, again, cancel } = useSearch(
    initialSaved ? fromSaved(initialSaved) : null,
  );
  const [selected, setSelected] = useState<ApiNode | null>(null);
  const [want, setWant] = useState<{ from: ApiNode; to: ApiNode } | null>(null);
  const latest = useRef(0);

  // A shared link names both ends at once; the server's answer replaces the names when it comes.
  const nameShared = (pair: { from: string; to: string }) => {
    setWant(null);
    fetchLabels([pair.from, pair.to])
      .then((labels) => {
        const from = labels.get(pair.from);
        const to = labels.get(pair.to);
        if (from && to) setWant({ from: namedStub(pair.from, from), to: namedStub(pair.to, to) });
      })
      .catch(() => {});
  };

  // Every search plays its picture. The saved examples bring their rounds with them and need no server.
  const go = (from: string, to: string, instant = false) => {
    setSelected(null);
    const saved = savedPathFor(from, to);
    const id = ++latest.current;
    if (!saved) return search(from, to, instant);
    setWant(null);
    const answer = fromSaved(saved);
    show(answer, instant);
    loadReplay(answer.from, answer.to, saved).then((replay) => {
      if (latest.current === id) attach(replay, answer.from.id + answer.to.id);
    });
  };

  const trace = (from: ApiNode, to: ApiNode) => {
    history.pushState(null, "", pairToSearch({ from: from.id, to: to.id }));
    setWant({ from, to });
    go(from.id, to.id);
  };

  // A shared link and the back and forward buttons both land here. The server is woken early.
  // biome-ignore lint/correctness/useExhaustiveDependencies: set up once; go only closes over stable setters
  useEffect(() => {
    if (!serverUp()) whenUp().catch(() => {});
    const fromUrl = (instant: boolean) => {
      const pair = parsePair(location.search) ?? startPair;
      if (!savedPathFor(pair.from, pair.to)) nameShared(pair);
      go(pair.from, pair.to, instant);
    };
    // Repeat visitors see the start pair finished; anyone arriving by a link, or the first time, watches it.
    fromUrl(!parsePair(location.search) && !wasFirstVisit);
    markSeen();
    const onPop = () => fromUrl(true);
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);

  const busy = phase.name === "searching" || phase.name === "waking";
  useEffect(() => {
    if (!busy) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cancel();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [busy, cancel]);

  const boxFrom = busy ? (want?.from ?? answer?.from ?? null) : (answer?.from ?? want?.from ?? null);
  const boxTo = busy ? (want?.to ?? answer?.to ?? null) : (answer?.to ?? want?.to ?? null);
  const path = answer?.path ?? null;
  const portraits = usePortraits(path?.nodes ?? []);
  const scene =
    answer?.path && answer.replay && !busy
      ? { replay: answer.replay, found: answer.path, visited: answer.visited }
      : null;

  return (
    <main id="main">
      <GraphView
        scene={scene}
        from={boxFrom}
        to={boxTo}
        playKey={play.key}
        instant={play.instant}
        portraits={portraits}
        selected={selected?.id ?? null}
        onSelect={setSelected}
        onAgain={again}
      >
        <div className="hero wrap">
          <h1>How are two scientific ideas connected?</h1>
          <SearchBar from={boxFrom} to={boxTo} onTrace={trace} />
          <Examples className="top" onTrace={trace} />
          <p className="status" role="status">
            <Status phase={phase} answer={answer} onRetry={(f, t) => search(f, t)} onCancel={cancel} />
          </p>
        </div>
      </GraphView>
      <Brief />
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
      return (
        <span className="sr">{`${hops} ${hops === 1 ? "hop" : "hops"}, ${answer.visited.toLocaleString()} ideas explored`}</span>
      );
    }
  }
}

// Phones have no Escape key, so they get a button.
const cancelButton = (onCancel: () => void) => (
  <button type="button" className="link cancel" onClick={onCancel}>
    Cancel
  </button>
);
