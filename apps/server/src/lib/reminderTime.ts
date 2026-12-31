/** When a reminder comes: the person's clock, repeating days and what they type to the bot. No database here. */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const DEFAULT_TIME_ZONE = "Asia/Tashkent";
export const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const WORKDAYS = [1, 2, 3, 4, 5];
const DAY_NAMES = ["dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba", "yakshanba"];

export type CalendarDay = { year: number; month: number; day: number };
export type Repeat = { days: number[]; minuteOfDay: number; timeZone: string };

export function isTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** What a clock on the wall shows there, as if it were UTC. */
function wallClock(at: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric"
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
}

/** Days beyond the end of the month run into the next one. */
export function toMoment({ year, month, day }: CalendarDay, minuteOfDay: number, timeZone: string): Date {
  const wall = Date.UTC(year, month - 1, day, 0, minuteOfDay);
  const shift = (at: number) => wallClock(at, timeZone) - at;
  // Twice, because the clock may have been moved between the first guess and the moment itself.
  const guess = wall - shift(wall);
  return new Date(wall - shift(guess));
}

export function today(now: Date, timeZone: string): CalendarDay {
  const wall = new Date(wallClock(now.getTime(), timeZone));
  return { year: wall.getUTCFullYear(), month: wall.getUTCMonth() + 1, day: wall.getUTCDate() };
}

const later = (date: CalendarDay, days: number): CalendarDay => ({ ...date, day: date.day + days });
const weekdayOf = ({ year, month, day }: CalendarDay) => new Date(Date.UTC(year, month - 1, day)).getUTCDay() || 7;

/** False for 31.02 and the like. */
export const isRealDay = ({ year, month, day }: CalendarDay) => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

/** The first such time after `now`. */
export function nextTime({ days, minuteOfDay, timeZone }: Repeat, now: Date): Date {
  const from = today(now, timeZone);
  for (let i = 0; i <= 7; i++) {
    const date = later(from, i);
    if (!days.includes(weekdayOf(date))) continue;
    const at = toMoment(date, minuteOfDay, timeZone);
    if (at > now) return at;
  }
  throw new Error("Takrorlash kuni yo'q.");
}

export const clock = (minuteOfDay: number) =>
  `${String(Math.floor(minuteOfDay / 60)).padStart(2, "0")}:${String(minuteOfDay % 60).padStart(2, "0")}`;

export function repeatName(days: number[]) {
  if (days.length === 7) return "Har kuni";
  if (days.join() === WORKDAYS.join()) return "Ish kunlari";
  return `Har ${days.map((day) => DAY_NAMES[day - 1]).join(", ")}`;
}

export type Typed = { text: string; days: number[]; minuteOfDay: number; at: Date };

const NAMES = [...DAY_NAMES].sort((a, b) => b.length - a.length).join("|");
const IN_A_WHILE = /^(\d{1,4})\s*(daqiqa|minut|soat)(?:dan)?\s+(?:keyin|so'ng)\s+(.+)$/is;
const AT_TIME = new RegExp(
  `^(?:(har\\s+kuni|ish\\s+kunlari|bugun|ertaga|indinga|(\\d{1,2})\\.(\\d{1,2})(?:\\.(\\d{4}))?|(har\\s+)?((?:${NAMES})(?:[\\s,]+(?:va\\s+)?(?:${NAMES}))*)(?:\\s+kun(?:i|lari))?)[\\s,]+)?` +
    `(?:soat\\s+)?(\\d{1,2})[:.](\\d{2})(?:\\s*(?:da|ga))?[\\s,]+(.+)$`,
  "is"
);

/** Reads "20:00 da zalga borish", "har kuni 7:30 ...", "ertaga 9:00 ...", "10 daqiqadan keyin ...". Null when it is something else. */
export function readTyped(words: string, now: Date, timeZone: string): Typed | null {
  const typed = words.replace(/[’‘ʻʼ`]/g, "'").trim();

  const soon = IN_A_WHILE.exec(typed);
  if (soon) {
    const at = new Date(now.getTime() + Number(soon[1]) * (soon[2].toLowerCase() === "soat" ? 60 : 1) * MINUTE);
    const wall = new Date(wallClock(at.getTime(), timeZone));
    return { text: soon[3].trim(), days: [], minuteOfDay: wall.getUTCHours() * 60 + wall.getUTCMinutes(), at };
  }

  const found = AT_TIME.exec(typed);
  if (!found) return null;
  const [, when = "", day, month, year, every, names, hour, minute, text] = found;
  if (Number(hour) > 23 || Number(minute) > 59) return null;
  const minuteOfDay = Number(hour) * 60 + Number(minute);
  const once = (date: CalendarDay): Typed => ({ text: text.trim(), days: [], minuteOfDay, at: toMoment(date, minuteOfDay, timeZone) });
  const repeated = (days: number[]): Typed => ({ text: text.trim(), days, minuteOfDay, at: nextTime({ days, minuteOfDay, timeZone }, now) });

  const start = when.toLowerCase().replace(/\s+/g, " ");
  const from = today(now, timeZone);
  if (start === "har kuni") return repeated(EVERY_DAY);
  if (start === "ish kunlari") return repeated(WORKDAYS);
  if (start === "bugun") return once(from);
  if (start === "ertaga") return once(later(from, 1));
  if (start === "indinga") return once(later(from, 2));
  if (names) {
    const given = names.toLowerCase().split(/[\s,]+/);
    const days = EVERY_DAY.filter((n) => given.includes(DAY_NAMES[n - 1]));
    // "Dushanba 9:00" is the coming Monday; "har dushanba" and several days repeat.
    return every || days.length > 1 ? repeated(days) : { ...repeated(days), days: [] };
  }
  if (day) {
    const date = { year: Number(year ?? from.year), month: Number(month), day: Number(day) };
    if (!isRealDay(date)) return null;
    const read = once(date);
    // A date without a year that is over means the next year.
    return !year && read.at <= now ? once({ ...date, year: date.year + 1 }) : read;
  }
  const read = once(from);
  return read.at > now ? read : once(later(from, 1));
}

/** What a call is about when only the call itself was asked for. */
export const JUST_CALL = "So'ralgan qo'ng'iroq";

const CALL_ME =
  "(?:(?:q[ou]'?ng'?i'?roq|tel|telefon)\\s+(?:qil(?:ing|gin|vor(?:ing|gin)?|ib(?:\\s+(?:yubor|ber|qo'?y)(?:ing|gin)?)?(?:\\s+eslat(?:ing|gin)?)?)?|qi?vor(?:ing|gin)?)|call\\s+me)(?![\\p{L}'])";
/** "... menga qo'ng'iroq qil deb yoz" is a task, not a wish. */
const CALL_ME_ANYWHERE = new RegExp(`(?<![\\p{L}'])(?:(?:menga|manga)\\s+${CALL_ME}|call\\s+me(?![\\p{L}']))(?!\\s+de)`, "iu");
const CALL_ME_FIRST = new RegExp(`^${CALL_ME}(?!\\s+de)`, "iu");
const TO_ME = /(?<![\p{L}'])(?:menga|manga)(?:\s+|$)/iu;
const EDGES = /^[\s,.;:!-]+|[\s,.;:!-]+$/g;

/**
 * As readTyped, and also hears "menga qo'ng'iroq qil", wherever it stands and with or without a task.
 * Calling somebody else ("20:00 da onamga qo'ng'iroq qil") stays a task.
 */
export function readAsked(words: string, now: Date, timeZone: string): (Typed & { call: boolean }) | null {
  const typed = words.replace(/[’‘ʻʼ`]/g, "'").trim();
  // The mark stands for the task, so that a time alone can be read too.
  const read = (rest: string) => {
    const found = readTyped(`${rest.replace(EDGES, "")} \0`, now, timeZone);
    return found && { ...found, text: found.text.replace("\0", "") };
  };
  const asCall = (found: Typed) => ({ ...found, text: found.text.replace(EDGES, "") || JUST_CALL, call: true });

  if (CALL_ME_ANYWHERE.test(typed)) {
    const found = read(typed.replace(CALL_ME_ANYWHERE, " "));
    if (found) return asCall(found);
  }
  // "Menga 20:00 da qo'ng'iroq qil", or just "20:00 da qo'ng'iroq qil".
  const found = read(typed.replace(TO_ME, ""));
  const wish = found && CALL_ME_FIRST.exec(found.text);
  if (wish) {
    const rest = found.text.slice(wish[0].length);
    if (TO_ME.test(typed) || /^\s*(?:[,.;:!]|$)/.test(rest)) return asCall({ ...found, text: rest });
  }
  const plain = readTyped(words, now, timeZone);
  return plain && { ...plain, call: false };
}

export const MAX_AHEAD_MS = 2 * 366 * DAY;
