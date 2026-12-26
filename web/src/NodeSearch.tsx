import { useEffect, useId, useMemo, useRef, useState } from "react";
import { type ApiNode, searchNodes } from "./api";
import { type LocalName, loadNames, matchNames } from "./names";
import { years } from "./relations";

interface Props {
  label: string;
  value: ApiNode | null;
  onChange(node: ApiNode | null): void;
}

const maxOptions = 8;
const slowAfterMs = 1_000;
const retryAfterMs = 2_000;
const giveUpAfterMs = 60_000;

type Server =
  { name: "idle" } | { name: "pending" } | { name: "done"; found: ApiNode[] } | { name: "failed" };

// NodeSearch is a labelled combobox: type, pick with arrows or a tap, Enter confirms.
// Stored names answer at once; the server's results are added below them when they arrive.
export function NodeSearch({ label, value, onChange }: Props) {
  const id = useId();
  const [text, setText] = useState(value?.label ?? "");
  const [names, setNames] = useState<LocalName[]>([]);
  const [server, setServer] = useState<Server>({ name: "idle" });
  const [slow, setSlow] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const typed = useRef(false);

  // Load the stored names after the first paint.
  useEffect(() => {
    const timer = setTimeout(() => loadNames().then(setNames), 200);
    return () => clearTimeout(timer);
  }, []);

  // A picked value fills the box. Clearing the value while typing must not wipe what was typed.
  useEffect(() => {
    if (value) {
      typed.current = false;
      setText(value.label);
    } else if (!typed.current) setText("");
  }, [value]);

  const query = typed.current ? text.trim() : "";
  const local = useMemo(() => matchNames(names, query, maxOptions), [names, query]);

  useEffect(() => {
    if (!typed.current || query.length < 2) {
      setServer({ name: "idle" });
      setSlow(false);
      return;
    }
    setServer({ name: "pending" });
    setSlow(false);
    const abort = new AbortController();
    const timers: ReturnType<typeof setTimeout>[] = [];
    const began = Date.now();
    const ask = () => {
      searchNodes(query, abort.signal)
        .then((found) => setServer({ name: "done", found }))
        .catch(() => {
          if (abort.signal.aborted) return;
          if (Date.now() - began > giveUpAfterMs) setServer({ name: "failed" });
          else timers.push(setTimeout(ask, retryAfterMs));
        });
    };
    timers.push(
      setTimeout(ask, 120),
      setTimeout(() => setSlow(true), slowAfterMs),
    );
    return () => {
      abort.abort();
      for (const timer of timers) clearTimeout(timer);
    };
  }, [query]);

  // Stored names first; the server's extra results go below without repeating one.
  const options = useMemo(() => {
    const seen = new Set(local.map((o) => o.id));
    const extra = server.name === "done" ? server.found.filter((o) => !seen.has(o.id)) : [];
    return [...local, ...extra].slice(0, maxOptions);
  }, [local, server]);

  // The highlight follows its row when the list changes, so it does not jump under the pointer.
  const found = options.findIndex((o) => o.id === activeId);
  const active = found === -1 ? 0 : found;

  const note =
    options.length > 0 || query.length < 2
      ? ""
      : server.name === "done"
        ? `No match for \u201c${query}\u201d`
        : server.name === "failed"
          ? "The server is not answering. Try again in a moment."
          : slow
            ? "Searching more names, the server is waking up"
            : "";

  const pick = (node: ApiNode) => {
    setOpen(false);
    onChange(node);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      const next = (active + step + options.length) % Math.max(options.length, 1);
      setActiveId(options[next]?.id ?? null);
    } else if (e.key === "Enter" && open && options[active]) {
      e.preventDefault();
      pick(options[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const showList = open && options.length > 0;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-activedescendant={showList ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder="Idea or scientist…"
        name={label.toLowerCase()}
        spellCheck={false}
        value={text}
        onChange={(e) => {
          typed.current = true;
          setText(e.target.value);
          setActiveId(null);
          setOpen(true);
          if (value) onChange(null);
        }}
        onFocus={(e) => e.target.select()}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {open && (showList || note) && (
        <div className="options">
          {showList && (
            <div id={`${id}-list`} role="listbox">
              {options.map((o, i) => (
                // onMouseDown keeps the input focused, so blur does not close the list before the pick.
                <div
                  key={o.id}
                  id={`${id}-${i}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === active}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(o);
                  }}
                >
                  <span>{o.label}</span>
                  <small>{[o.type, years(o)].filter(Boolean).join(" \u00b7 ")}</small>
                </div>
              ))}
            </div>
          )}
          {note && (
            <p className="note" role="status">
              {note}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
