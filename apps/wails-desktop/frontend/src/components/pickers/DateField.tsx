import { ArrowLeft2, ArrowRight2, Calendar } from "iconsax-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { monthDays } from "../../lib/clockDial";
import { DAY_NAMES, dateField } from "../../lib/reminders";
import { PickerSheet } from "./PickerSheet";

/** Dates are "YYYY-MM-DD", which also sort as text. */
type DateFieldProps = { label: string; value: string; min: string; onChange: (value: string) => void };

const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];

const parse = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

function shown(value: string) {
  const date = parse(value);
  const now = new Date();
  const day = `${date.getDate()}-${MONTHS[date.getMonth()].toLowerCase()}`;
  if (value === dateField(now)) return `Bugun, ${day}`;
  if (value === dateField(addDays(now, 1))) return `Ertaga, ${day}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}

/** A day, chosen in a month calendar. */
export function DateField({ label, value, min, onChange }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="picker-field" aria-haspopup="dialog" aria-label={`${label}: ${shown(value)}`} onClick={() => setOpen(true)}>
        <span>{shown(value)}</span>
        <Calendar size={20} variant="Linear" color="currentColor" />
      </button>
      {open && <CalendarSheet label={label} value={value} min={min} onChange={onChange} onClose={() => setOpen(false)} />}
    </>
  );
}

function CalendarSheet({ label, value, min, onChange, onClose }: DateFieldProps & { onClose: () => void }) {
  /** The day the arrow keys stand on; its month is the one shown. */
  const [at, setAt] = useState(() => parse(value < min ? min : value));
  const grid = useRef<HTMLDivElement>(null);
  const year = at.getFullYear();
  const month = at.getMonth();
  const today = dateField(new Date());
  const first = parse(min);
  const isFirstMonth = year === first.getFullYear() && month === first.getMonth();

  const choose = (date: Date) => {
    onChange(dateField(date));
    onClose();
  };
  const move = (to: Date) => {
    const next = dateField(to) < min ? first : to;
    setAt(next);
    return next;
  };
  const turnMonth = (by: number) => {
    const lastDay = new Date(year, month + by + 1, 0).getDate();
    move(new Date(year, month + by, Math.min(at.getDate(), lastDay)));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (step) {
      const next = dateField(move(addDays(at, step)));
      // After the month has been drawn.
      requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus());
    } else if (e.key === "PageUp" || e.key === "PageDown") turnMonth(e.key === "PageUp" ? -1 : 1);
    else return;
    e.preventDefault();
  };

  return (
    <PickerSheet label={label} className="calendar-sheet" onClose={onClose}>
      <div className="calendar-top">
        <button type="button" aria-label="Oldingi oy" disabled={isFirstMonth} onClick={() => turnMonth(-1)}>
          <ArrowLeft2 size={18} variant="Linear" color="currentColor" />
        </button>
        <strong aria-live="polite">
          {MONTHS[month]} {year}
        </strong>
        <button type="button" aria-label="Keyingi oy" onClick={() => turnMonth(1)}>
          <ArrowRight2 size={18} variant="Linear" color="currentColor" />
        </button>
      </div>
      <div className="calendar-grid" ref={grid} onKeyDown={onKeyDown}>
        {DAY_NAMES.map((name) => (
          <span key={name} aria-hidden="true">
            {name}
          </span>
        ))}
        {monthDays(year, month).map((day, i) => {
          if (day === null) return <i key={`before-${i}`} />;
          const date = new Date(year, month, day);
          const id = dateField(date);
          const stands = day === at.getDate();
          return (
            <button
              key={id}
              type="button"
              data-day={id}
              data-autofocus={stands || undefined}
              tabIndex={stands ? 0 : -1}
              className={id === today ? "today" : ""}
              aria-label={`${day}-${MONTHS[month].toLowerCase()} ${year}${id === today ? ", bugun" : ""}`}
              aria-pressed={id === value}
              disabled={id < min}
              onClick={() => choose(date)}
            >
              {day}
            </button>
          );
        })}
      </div>
      <div className="calendar-quick">
        {["Bugun", "Ertaga"].map((name, days) => (
          <button key={name} type="button" onClick={() => choose(addDays(new Date(), days))}>
            {name}
          </button>
        ))}
      </div>
    </PickerSheet>
  );
}
