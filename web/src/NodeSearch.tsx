import { useEffect, useId, useRef, useState } from "react";
import { type ApiNode, searchNodes } from "./api";

interface Props {
  label: string;
  value: ApiNode | null;
  onChange(node: ApiNode | null): void;
}

// NodeSearch is a labelled combobox: type, pick with arrows or a tap, Enter confirms.
export function NodeSearch({ label, value, onChange }: Props) {
  const id = useId();
  const [text, setText] = useState(value?.label ?? "");
  const [options, setOptions] = useState<ApiNode[]>([]);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const typed = useRef(false);

  // A picked value fills the box. Clearing the value while typing must not wipe what was typed.
  useEffect(() => {
    if (value) {
      typed.current = false;
      setText(value.label);
    } else if (!typed.current) setText("");
  }, [value]);

  useEffect(() => {
    const q = text.trim();
    if (!typed.current || q.length < 2) {
      setOptions([]);
      return;
    }
    const abort = new AbortController();
    const timer = setTimeout(() => {
      searchNodes(q, abort.signal)
        .then((found) => {
          setOptions(found);
          setActive(0);
        })
        .catch(() => {});
    }, 120);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [text]);

  const pick = (node: ApiNode) => {
    setOpen(false);
    onChange(node);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + options.length) % Math.max(options.length, 1));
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
          setOpen(true);
          if (value) onChange(null);
        }}
        onFocus={(e) => e.target.select()}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {showList && (
        <div id={`${id}-list`} role="listbox" className="options">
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
              <small>{[o.type, o.year || null].filter(Boolean).join(" · ")}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
