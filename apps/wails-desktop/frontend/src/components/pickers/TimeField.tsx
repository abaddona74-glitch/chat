import { Clock } from "iconsax-react";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { angleOf, hourAt, minuteAt, nearestTurn, typeDigit } from "../../lib/clockDial";
import { PickerSheet } from "./PickerSheet";

type Part = "hour" | "minute";
type TimeFieldProps = { label: string; /** "HH:MM" */ value: string; onChange: (value: string) => void };

const two = (n: number) => String(n).padStart(2, "0");
const NUMBERS = Array.from({ length: 12 }, (_, i) => i);
const TICKS = Array.from({ length: 60 }, (_, i) => i);
const NUMBER_RADIUS = 86;

/** A time of day, chosen on a round clock. */
export function TimeField({ label, value, onChange }: TimeFieldProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="picker-field" aria-haspopup="dialog" aria-label={`${label}: ${value}`} onClick={() => setOpen(true)}>
        <span>{value}</span>
        <Clock size={20} variant="Linear" color="currentColor" />
      </button>
      {open && <ClockSheet label={label} value={value} onChange={onChange} onClose={() => setOpen(false)} />}
    </>
  );
}

function ClockSheet({ label, value, onChange, onClose }: TimeFieldProps & { onClose: () => void }) {
  const [hour, minute] = value.split(":").map(Number);
  const [part, setPart] = useState<Part>("hour");
  const [dragging, setDragging] = useState(false);
  const typed = useRef("");
  const hourBox = useRef<HTMLButtonElement>(null);
  const minuteBox = useRef<HTMLButtonElement>(null);

  const set = (h: number, m: number) => onChange(`${two(h)}:${two(m)}`);
  const goTo = (next: Part) => (next === "hour" ? hourBox : minuteBox).current?.focus();

  // Like a real clock, except that the hour hand stands on its number while it is being set.
  const hourTurn = useTurn((hour % 12) * 30 + (part === "hour" ? 0 : minute / 2));
  const minuteTurn = useTurn(minute * 6);

  const point = (e: PointerEvent<SVGSVGElement>, press: boolean) => {
    const box = e.currentTarget.getBoundingClientRect();
    const angle = angleOf(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
    if (part === "hour") set(hourAt(angle, hour), minute);
    else set(hour, minuteAt(angle, press));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const max = part === "hour" ? 23 : 59;
    const now = part === "hour" ? hour : minute;
    const put = (n: number) => (part === "hour" ? set(n, minute) : set(hour, n));
    if (/^\d$/.test(e.key)) {
      const next = typeDigit(typed.current, e.key, max);
      put(next.value);
      typed.current = next.done ? "" : next.typed;
      if (next.done && part === "hour") goTo("minute");
    } else if (e.key === "ArrowUp") put((now + 1) % (max + 1));
    else if (e.key === "ArrowDown") put((now + max) % (max + 1));
    else if (e.key === "ArrowRight" || e.key === ":") goTo("minute");
    else if (e.key === "ArrowLeft") goTo("hour");
    else if (e.key === "Enter") onClose();
    else return;
    e.preventDefault();
  };

  const box = (id: Part, name: string, now: number, max: number) => (
    <button
      ref={id === "hour" ? hourBox : minuteBox}
      type="button"
      role="spinbutton"
      aria-label={name}
      aria-valuenow={now}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuetext={two(now)}
      data-autofocus={id === "hour" || undefined}
      className={part === id ? "active" : ""}
      onFocus={() => {
        typed.current = "";
        setPart(id);
      }}
      onKeyDown={onKeyDown}
    >
      {two(now)}
    </button>
  );

  const chosen = part === "hour" ? hour % 12 : minute / 5;

  return (
    <PickerSheet label={label} className="clock-sheet" onClose={onClose}>
      <div className="clock-time">
        {box("hour", "Soat", hour, 23)}
        <span aria-hidden="true">:</span>
        {box("minute", "Daqiqa", minute, 59)}
      </div>
      <div className="clock-halves" role="radiogroup" aria-label="Kun yarmi">
        {["Tushgacha", "Tushdan keyin"].map((name, i) => (
          <button key={name} type="button" role="radio" aria-checked={hour >= 12 === (i === 1)} onClick={() => set((hour % 12) + i * 12, minute)}>
            {name}
          </button>
        ))}
      </div>
      <svg
        className={`clock-dial${dragging ? " dragging" : ""}`}
        viewBox="-120 -120 240 240"
        aria-hidden="true"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          // Keeps the focus, and with it the keyboard, on the numbers above.
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e, true);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId) || Math.hypot(e.movementX, e.movementY) < 1) return;
          setDragging(true);
          point(e, false);
        }}
        onPointerUp={() => {
          setDragging(false);
          if (part === "hour") goTo("minute");
        }}
        onPointerCancel={() => setDragging(false)}
      >
        <circle className="clock-face" r={118} />
        {TICKS.map((i) => (
          <line key={i} className={i % 5 ? "clock-tick" : "clock-tick major"} y1={-112} y2={i % 5 ? -109 : -106} transform={`rotate(${i * 6})`} />
        ))}
        {/* The hand being set is drawn last, over the other one. */}
        {(part === "hour" ? (["minute", "hour"] as const) : (["hour", "minute"] as const)).map((id) => {
          const active = id === part;
          return (
            <g key={id} className={`clock-hand ${id}${active ? " active" : ""}`} style={{ transform: `rotate(${id === "hour" ? hourTurn : minuteTurn}deg)` }}>
              <line y1={0} y2={active ? -NUMBER_RADIUS + 17 : id === "hour" ? -44 : -64} />
              {active && <circle cy={-NUMBER_RADIUS} r={18} />}
              {active && !Number.isInteger(chosen) && <circle className="clock-point" cy={-NUMBER_RADIUS} r={3} />}
            </g>
          );
        })}
        <circle className="clock-axis" r={5} />
        {NUMBERS.map((i) => (
          <text
            key={i}
            className={i === chosen ? "chosen" : ""}
            x={Math.sin((i * Math.PI) / 6) * NUMBER_RADIUS}
            y={-Math.cos((i * Math.PI) / 6) * NUMBER_RADIUS}
          >
            {part === "hour" ? i || 12 : two(i * 5)}
          </text>
        ))}
      </svg>
      <button type="button" className="picker-done" onClick={onClose}>
        Tayyor
      </button>
    </PickerSheet>
  );
}

/** Where a hand stands, counted on past a full turn so it always takes the short way. */
function useTurn(target: number) {
  const turn = useRef(target);
  turn.current = nearestTurn(turn.current, target);
  return turn.current;
}
