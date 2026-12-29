import { api } from "./api";

/** Reminders as the server keeps them (apps/server/src/routes/reminders.ts). */

export type ReminderWay = "TEXT" | "VOICE" | "CALL";

export type Reminder = {
  id: number;
  text: string;
  way: ReminderWay;
  /** Weekdays it repeats on, Monday is 1; empty when it comes once. */
  days: number[];
  minuteOfDay: number;
  nextAt: string | null;
  /** An extra time: put off, or a call that will be repeated. */
  againAt: string | null;
};

export type ReminderCall = {
  callId: string;
  reminderId: number;
  text: string;
  /** What the bot says once answered. */
  say: string;
  ringMs: number;
  bot: { id: string; name: string; avatarUrl: string | null };
};

export type ReminderPlan = { text: string; way: ReminderWay; time: string; days: number[]; date?: string };

const withZone = (plan: ReminderPlan) => ({ ...plan, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });

export const loadReminders = () => api.get<{ reminders: Reminder[] }>("/reminders").then((r) => r.data.reminders);
export const saveReminder = (plan: ReminderPlan, id?: number) =>
  id ? api.put(`/reminders/${id}`, withZone(plan)) : api.post("/reminders", withZone(plan));
export const deleteReminder = (id: number) => api.delete(`/reminders/${id}`);
export const finishReminder = (id: number) => api.post(`/reminders/${id}/done`);
export const postponeReminder = (id: number) => api.post(`/reminders/${id}/later`);

export const loadReminderCall = () => api.get<{ call: ReminderCall | null }>("/reminders/call").then((r) => r.data.call);
/** False when it doesn't ring any more. */
export const answerReminderCall = (callId: string, answer: "accept" | "decline" | "busy") =>
  api.post<{ ok: boolean }>("/reminders/call", { callId, answer }).then((r) => r.data.ok);
export const loadReminderVoice = (say: string) =>
  api.post<Blob>("/tts/synthesize", { text: say, voice: "uz-UZ-SardorNeural" }, { responseType: "blob" }).then((r) => r.data);

export const DAY_NAMES = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];
export const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
export const WORKDAYS = [1, 2, 3, 4, 5];

const two = (n: number) => String(n).padStart(2, "0");
export const clock = (minuteOfDay: number) => `${two(Math.floor(minuteOfDay / 60))}:${two(minuteOfDay % 60)}`;
/** As a date field wants it, by this device's clock. */
export const dateField = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

function dayName(at: Date, now: Date) {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (dateField(at) === dateField(now)) return "Bugun";
  if (dateField(at) === dateField(tomorrow)) return "Ertaga";
  return `${two(at.getDate())}.${two(at.getMonth() + 1)}${at.getFullYear() === now.getFullYear() ? "" : `.${at.getFullYear()}`}`;
}

/** "Har kuni, 07:30" or "Ertaga, 20:00". */
export function describeTime({ days, minuteOfDay, nextAt, againAt }: Reminder, now = new Date()) {
  const shown = (iso: string) => {
    const at = new Date(iso);
    return `${dayName(at, now)}, ${two(at.getHours())}:${two(at.getMinutes())}`;
  };
  if (days.length === 0) return shown((againAt ?? nextAt)!);
  const name = days.length === 7 ? "Har kuni" : days.join() === WORKDAYS.join() ? "Ish kunlari" : days.map((day) => DAY_NAMES[day - 1]).join(", ");
  return `${name}, ${clock(minuteOfDay)}${againAt ? ` (yana: ${shown(againAt)})` : ""}`;
}

/** "2 kun 3 soat qoldi", "12 daqiqa qoldi", and seconds in the last minute. */
export function timeLeft({ nextAt, againAt }: Reminder, now = new Date()) {
  const times = [nextAt, againAt].filter((iso) => iso !== null).map((iso) => new Date(iso).getTime());
  if (times.length === 0) return "";
  const seconds = Math.ceil((Math.min(...times) - now.getTime()) / 1000);
  if (seconds <= 0) return "Hozir";
  if (seconds < 60) return `${seconds} soniya qoldi`;
  // Rounded up, so that it agrees with the clock: at 22:56 there are 12 minutes to 23:08.
  const minutes = Math.ceil(seconds / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const parts = days ? [[days, "kun"], [hours, "soat"]] : [[hours, "soat"], [minutes % 60, "daqiqa"]];
  return `${parts.filter(([count]) => count).map((part) => part.join(" ")).join(" ")} qoldi`;
}
