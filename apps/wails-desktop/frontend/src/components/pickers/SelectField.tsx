import { ArrowDown2, TickCircle } from "iconsax-react";
import { Fragment, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

type Option<T> = { value: T; label: string };
type Group<T> = { title: string; options: Option<T>[] };
type SelectFieldProps<T> = {
  label: string;
  value: T;
  options: Option<T>[] | Group<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
};

const EDGE = 8;
const GAP = 4;
const MAX_HEIGHT = 340;

/** One choice out of a list, in place of the browser's <select>; the keyboard works the same way. */
export function SelectField<T extends string | number>({ label, value, options, onChange, disabled, className = "" }: SelectFieldProps<T>) {
  const [open, setOpen] = useState(false);
  /** The row the pointer or the arrow keys are on. */
  const [at, setAt] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", time: 0 });
  const id = useId();

  const groups: Group<T>[] = options.length > 0 && "options" in options[0] ? (options as Group<T>[]) : [{ title: "", options: options as Option<T>[] }];
  const flat = groups.flatMap((group) => group.options);
  const chosen = flat.findIndex((option) => option.value === value);

  const show = (row = chosen) => {
    setAt(Math.max(0, row));
    setOpen(true);
  };
  const choose = (row: number) => {
    setOpen(false);
    const option = flat[row];
    if (option && option.value !== value) onChange(option.value);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const top = layer.current!;
    const box = list.current!;
    // The browser's top layer: nothing cuts the list off and no window covers it.
    top.setAttribute("popover", "manual");
    top.showPopover?.();
    const place = () => {
      const field = button.current!.getBoundingClientRect();
      box.style.minWidth = `${field.width}px`;
      box.style.maxHeight = "";
      const below = window.innerHeight - field.bottom - GAP - EDGE;
      const above = field.top - GAP - EDGE;
      const height = Math.min(box.scrollHeight + 2, MAX_HEIGHT);
      const up = height > below && above > below;
      box.style.maxHeight = `${Math.min(MAX_HEIGHT, up ? above : below)}px`;
      box.style.top = up ? "" : `${field.bottom + GAP}px`;
      box.style.bottom = up ? `${window.innerHeight - field.top + GAP}px` : "";
      box.style.left = `${Math.max(EDGE, Math.min(field.left, window.innerWidth - box.offsetWidth - EDGE))}px`;
      box.dataset.up = String(up);
    };
    place();
    const close = () => setOpen(false);
    window.addEventListener("resize", close);
    return () => window.removeEventListener("resize", close);
  }, [open]);

  useLayoutEffect(() => {
    if (open) list.current?.querySelector(`[data-row="${at}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, at]);

  const typeAhead = (key: string) => {
    const now = Date.now();
    const text = (now - typed.current.time < 700 ? typed.current.text : "") + key.toLowerCase();
    typed.current = { text, time: now };
    // The same letter again goes on to the next row that starts with it.
    const from = (open ? at : chosen) + (text.length === 1 ? 1 : 0);
    const order = flat.map((_, i) => (i + Math.max(0, from)) % flat.length);
    const found = order.find((i) => flat[i].label.toLowerCase().startsWith(text));
    if (found === undefined) return;
    if (open) setAt(found);
    else show(found);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || (e.altKey && !e.key.startsWith("Arrow"))) return;
    const letter = e.key.length === 1 && e.key !== " ";
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) show();
      else if (letter) typeAhead(e.key);
      else return;
    } else {
      // The window below would close on the same Escape.
      e.stopPropagation();
      if (e.key === "Tab") return choose(at);
      if (e.key === "Escape") setOpen(false);
      else if (e.key === "Enter" || e.key === " ") choose(at);
      else if (e.key === "ArrowDown") setAt(Math.min(flat.length - 1, at + 1));
      else if (e.key === "ArrowUp") setAt(Math.max(0, at - 1));
      else if (e.key === "Home") setAt(0);
      else if (e.key === "End") setAt(flat.length - 1);
      else if (letter) typeAhead(e.key);
      else return;
    }
    e.preventDefault();
  };

  let row = -1;
  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        className={`select-field ${className}`}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open ? `${id}-${at}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      >
        <span className="select-value">
          <span>{flat[chosen]?.label ?? ""}</span>
          {/* As wide as the widest row, so choosing another one moves nothing. */}
          {flat.map((option) => (
            <span key={option.value} aria-hidden="true">
              {option.label}
            </span>
          ))}
        </span>
        <ArrowDown2 size={16} variant="Linear" color="currentColor" />
      </button>
      {open && (
        <div
          ref={layer}
          className="select-layer"
          // The focus stays on the field.
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div ref={list} id={`${id}-list`} className="select-list" role="listbox" aria-label={label}>
            {groups.map((group, g) => (
              <Fragment key={g}>
                {group.title && <div className="select-title">{group.title}</div>}
                {group.options.map((option) => {
                  const i = ++row;
                  return (
                    <div
                      key={option.value}
                      id={`${id}-${i}`}
                      data-row={i}
                      role="option"
                      aria-selected={i === chosen}
                      className={i === at ? "at" : ""}
                      onPointerMove={() => i !== at && setAt(i)}
                      onClick={() => choose(i)}
                    >
                      <span>{option.label}</span>
                      {i === chosen && <TickCircle size={18} variant="Bold" color="currentColor" />}
                    </div>
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
