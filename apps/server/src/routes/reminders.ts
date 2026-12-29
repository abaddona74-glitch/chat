import type { Reminder } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { addReminder, answerCall, changeReminder, listReminders, MAX_REMINDER_TEXT, remindLater, reminderDone, removeReminder, ringingFor, type ReminderPlan } from "../lib/reminders.js";
import { isRealDay, isTimeZone, MAX_AHEAD_MS, nextTime, toMoment } from "../lib/reminderTime.js";
import { authRequired } from "../middleware/auth.js";

/** The planner of the app. The same reminders can be set by writing to the bot. */
export const remindersRouter = Router();
remindersRouter.use(authRequired);

const planSchema = z.object({
  text: z.string().trim().min(1, "Nimani eslatishni yozing.").max(MAX_REMINDER_TEXT, `Matn ${MAX_REMINDER_TEXT} belgidan oshmasin.`),
  way: z.enum(["TEXT", "VOICE", "CALL"]),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Vaqt noto'g'ri."),
  /** Weekdays to repeat on, Monday is 1; empty when it comes once, on `date`. */
  days: z.array(z.number().int().min(1).max(7)).max(7).default([]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana noto'g'ri.").optional(),
  timeZone: z.string().max(60).refine(isTimeZone, "Vaqt mintaqasi noto'g'ri.")
});

/** The plan, or what is wrong with it. */
function readPlan(body: unknown): ReminderPlan | string {
  const parsed = planSchema.safeParse(body);
  if (!parsed.success) return parsed.error.errors[0].message;
  const { text, way, time, date, timeZone } = parsed.data;
  const days = [...new Set(parsed.data.days)].sort((a, b) => a - b);
  const [hour, minute] = time.split(":").map(Number);
  const minuteOfDay = hour * 60 + minute;
  const now = new Date();
  if (days.length) return { text, way, days, minuteOfDay, timeZone, nextAt: nextTime({ days, minuteOfDay, timeZone }, now) };
  if (!date) return "Sanani tanlang.";
  const [year, month, day] = date.split("-").map(Number);
  if (!isRealDay({ year, month, day })) return "Sana noto'g'ri.";
  const nextAt = toMoment({ year, month, day }, minuteOfDay, timeZone);
  if (nextAt <= now) return "Bu vaqt o'tib ketgan.";
  if (nextAt.getTime() - now.getTime() > MAX_AHEAD_MS) return "Ikki yildan uzoqqa eslatma qo'yib bo'lmaydi.";
  return { text, way, days, minuteOfDay, timeZone, nextAt };
}

const forClients = ({ id, text, way, days, minuteOfDay, nextAt, againAt }: Reminder) => ({ id, text, way, days, minuteOfDay, nextAt, againAt });
const idOf = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : 0);
const GONE = { message: "Bu eslatma endi yo'q." };

remindersRouter.get("/", async (req, res) => res.json({ reminders: (await listReminders(req.user!.id)).map(forClients) }));

remindersRouter.post("/", async (req, res) => {
  const plan = readPlan(req.body);
  if (typeof plan === "string") return res.status(400).json({ message: plan });
  const reminder = await addReminder(req.user!.id, plan);
  if (!reminder) return res.status(400).json({ message: "Eslatmalar juda ko'p. Avval keraksizini o'chiring." });
  return res.status(201).json(forClients(reminder));
});

remindersRouter.get("/call", (req, res) => res.json({ call: ringingFor(req.user!.id) }));

const answerSchema = z.object({ callId: z.string().max(80), answer: z.enum(["accept", "decline", "busy"]) });
remindersRouter.post("/call", async (req, res) => {
  const parsed = answerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Noto'g'ri so'rov." });
  return res.json({ ok: await answerCall(req.user!.id, parsed.data.callId, parsed.data.answer) });
});

remindersRouter.put("/:id", async (req, res) => {
  const plan = readPlan(req.body);
  if (typeof plan === "string") return res.status(400).json({ message: plan });
  return (await changeReminder(req.user!.id, idOf(req.params.id), plan)) ? res.json({ ok: true }) : res.status(404).json(GONE);
});

for (const [action, run] of [["done", reminderDone], ["later", remindLater]] as const) {
  remindersRouter.post(`/:id/${action}`, async (req, res) =>
    (await run(req.user!.id, idOf(req.params.id))) ? res.json({ ok: true }) : res.status(404).json(GONE)
  );
}

remindersRouter.delete("/:id", async (req, res) =>
  (await removeReminder(req.user!.id, idOf(req.params.id))) ? res.json({ ok: true }) : res.status(404).json(GONE)
);
