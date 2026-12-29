/** Sums behind the round clock and the calendar; no screen in here. */

/** Degrees clockwise from 12 o'clock of a point seen from the middle of the dial. */
export const angleOf = (dx: number, dy: number) => ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;

/** The hour (0–23) at an angle, in the same half of the day as `hour`. */
export const hourAt = (angle: number, hour: number) => (Math.round(angle / 30) % 12) + (hour >= 12 ? 12 : 0);

/** The minute at an angle. A press close to a number means that number; a drag reaches every minute. */
export function minuteAt(angle: number, snap: boolean) {
  const minute = Math.round(angle / 6) % 60;
  if (!snap) return minute;
  const five = Math.round(minute / 5) * 5;
  return Math.abs(minute - five) <= 1 ? five % 60 : minute;
}

/** The turn to `target` that goes the short way round, so the hand never sweeps back over the dial. */
export const nearestTurn = (from: number, target: number) => from + ((((target - from + 180) % 360) + 360) % 360) - 180;

/** One more digit typed into a two-digit part; `done` when no other digit can follow. */
export function typeDigit(typed: string, digit: string, max: number) {
  const both = typed + digit;
  const text = typed && Number(both) <= max ? both : digit;
  return { typed: text, value: Number(text), done: text.length === 2 || Number(text) * 10 > max };
}

/** Days shown for a month, Monday first; null where the first week belongs to the month before. */
export function monthDays(year: number, month: number): (number | null)[] {
  const before = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  return [...Array<null>(before).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
}
