import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Reminder, ReminderWay } from "@prisma/client";
import type { Server } from "socket.io";
import { env } from "../config/env.js";
import { synthesizeText } from "../routes/tts.js";
import { BotApiError, openBotChat } from "./botChats.js";
import type { InlineKeyboard } from "./botMarkup.js";
import type { BotAccount } from "./bots.js";
import { prisma } from "./prisma.js";
import { sendDataPushToUser } from "./push.js";
import { JUST_CALL, nextTime } from "./reminderTime.js";

/** Reminders: kept here, told by the bot at their time as a message, a voice message or a call. */

const MINUTE = 60_000;
const RING_MS = 40_000;
const CALL_AGAIN_MS = 5 * MINUTE;
const MAX_CALLS = 2;
const SNOOZE_MS = 10 * MINUTE;
/** The server was off at the time: a call this late would only surprise. */
const TOO_LATE_TO_CALL_MS = 15 * MINUTE;
const TRY_AGAIN_MS = MINUTE;
const VOICE_WAIT_MS = 20_000;
/** 48 kbit/s, as routes/tts.ts asks for it. */
const VOICE_BYTES_PER_SEC = 6000;
const KEEP_FINISHED_MS = 30 * 24 * 60 * MINUTE;
const MAX_ACTIVE = 50;
export const MAX_REMINDER_TEXT = 500;

export type ReminderPlan = {
  text: string;
  way: ReminderWay;
  days: number[];
  minuteOfDay: number;
  timeZone: string;
  nextAt: Date;
};
export type CallAnswer = "accept" | "decline" | "busy";

type Call = { callId: string; userId: string; reminder: Reminder; until: number; timer: NodeJS.Timeout };

let place: { io: Server; bot: BotAccount } | null = null;
/** One call at a time for each person. */
const calls = new Map<string, Call>();

const active = { OR: [{ nextAt: { not: null } }, { againAt: { not: null } }] };
const comesAt = (r: Reminder) => Math.min(r.nextAt?.getTime() ?? Infinity, r.againAt?.getTime() ?? Infinity);
const changed = (userId: string) => place?.io.to(`user:${userId}`).emit("reminders:changed");

export const whatToSay = (text: string) => (text === JUST_CALL ? "Qo'ng'iroq qilishimni so'ragan eding." : `Shuni qilishing kerak edi: ${text}`);

// ── Keeping ──

export async function listReminders(userId: string) {
  const list = await prisma.reminder.findMany({ where: { userId, ...active } });
  return list.sort((a, b) => comesAt(a) - comesAt(b));
}

/** Null when there are too many already. */
export async function addReminder(userId: string, plan: ReminderPlan): Promise<Reminder | null> {
  if (!place) throw new Error("Eslatma boti hali ishga tushmagan.");
  if ((await prisma.reminder.count({ where: { userId, ...active } })) >= MAX_ACTIVE) return null;
  // Whoever asks for a reminder wants the bot to write, even when it was stopped before.
  const key = { botId: place.bot.id, userId };
  await prisma.botChat.upsert({ where: { botId_userId: key }, create: key, update: { active: true } });
  const reminder = await prisma.reminder.create({ data: { ...plan, userId } });
  changed(userId);
  return reminder;
}

/** These four return false when the person has no such reminder. */
export async function changeReminder(userId: string, id: number, plan: Partial<ReminderPlan>) {
  const { count } = await prisma.reminder.updateMany({
    where: { id, userId, ...active },
    data: { ...plan, ...(plan.nextAt && { againAt: null, tries: 0 }), ...(plan.text && { voiceUrl: null, voiceSec: null }) }
  });
  if (count) changed(userId);
  return count > 0;
}

export async function removeReminder(userId: string, id: number) {
  const { count } = await prisma.reminder.deleteMany({ where: { id, userId } });
  if (count) changed(userId);
  return count > 0;
}

export async function reminderDone(userId: string, id: number) {
  const { count } = await prisma.reminder.updateMany({ where: { id, userId }, data: { againAt: null, tries: 0 } });
  if (count) changed(userId);
  return count > 0;
}

export async function remindLater(userId: string, id: number) {
  const { count } = await prisma.reminder.updateMany({
    where: { id, userId },
    data: { againAt: new Date(Date.now() + SNOOZE_MS), tries: 0 }
  });
  if (count) changed(userId);
  return count > 0;
}

// ── Telling ──

async function voiceOf(reminder: Reminder) {
  if (reminder.voiceUrl) return { url: reminder.voiceUrl, seconds: reminder.voiceSec ?? 1 };
  let timer: NodeJS.Timeout | undefined;
  const audio = await Promise.race([
    synthesizeText(whatToSay(reminder.text)),
    new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("Ovoz vaqtida tayyor bo'lmadi.")), VOICE_WAIT_MS)))
  ]).finally(() => clearTimeout(timer));
  if (audio.length === 0) throw new Error("Ovoz bo'sh keldi.");
  const name = `reminder-${randomUUID()}.mp3`;
  await fs.promises.writeFile(path.resolve(process.cwd(), env.UPLOAD_DIR, name), audio);
  const voice = { url: `/uploads/${name}`, seconds: Math.max(1, Math.round(audio.length / VOICE_BYTES_PER_SEC)) };
  // Only for the same words: they may have been changed meanwhile.
  await prisma.reminder.updateMany({ where: { id: reminder.id, text: reminder.text }, data: { voiceUrl: voice.url, voiceSec: voice.seconds } });
  return voice;
}

const buttonsFor = (id: number): InlineKeyboard => ({
  inline_keyboard: [[
    { text: "Bajardim", callback_data: `/done ${id}` },
    { text: "10 daqiqadan keyin", callback_data: `/later ${id}` }
  ]]
});

async function tell(reminder: Reminder, missedCall = false) {
  const { io, bot } = place!;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: reminder.userId }, select: { publicId: true } });
  const chat = await openBotChat(io, bot, user.publicId);
  const text = `${missedCall ? "Qo'ng'iroq qildim, javob bo'lmadi.\n\n" : ""}${whatToSay(reminder.text)}`;
  const voice =
    reminder.way === "VOICE"
      ? // The words matter more than how they come.
        await voiceOf(reminder).catch((error) => console.warn("[Eslatma] Ovoz tayyorlanmadi, matn yuboriladi:", String(error)))
      : undefined;
  await chat.send({
    text,
    replyMarkup: buttonsFor(reminder.id),
    ...(voice && { type: "VOICE" as const, fileUrl: voice.url, fileName: "eslatma.mp3", fileMime: "audio/mpeg", durationSec: voice.seconds })
  });
}

// ── Calling ──

/** What the app needs to ring and to speak. */
const callFor = ({ callId, reminder, until }: Call) => ({
  callId,
  reminderId: reminder.id,
  text: reminder.text,
  say: whatToSay(reminder.text),
  ringMs: Math.max(0, until - Date.now()),
  bot: { id: place!.bot.id, name: place!.bot.displayName, avatarUrl: place!.bot.avatarUrl }
});

/** Asked by an app that has just been opened, for example from the notification of the call. */
export const ringingFor = (userId: string) => {
  const call = calls.get(userId);
  return call ? callFor(call) : null;
};

function endRinging(call: Call) {
  clearTimeout(call.timer);
  if (calls.get(call.userId) === call) calls.delete(call.userId);
  place!.io.to(`user:${call.userId}`).emit("reminder:call:end", { callId: call.callId });
  void sendDataPushToUser(call.userId, { kind: "call-cancel", callerId: place!.bot.id, callId: call.callId }).catch(() => undefined);
}

function ring(reminder: Reminder) {
  const { io, bot } = place!;
  const { userId } = reminder;
  const call: Call = {
    callId: `reminder-${reminder.id}-${Date.now()}`,
    userId,
    reminder,
    until: Date.now() + RING_MS,
    // What comes after an unanswered call is already written down in againAt.
    timer: setTimeout(() => endRinging(call), RING_MS)
  };
  calls.set(userId, call);
  io.to(`user:${userId}`).emit("reminder:call", callFor(call));
  // Rings the phone when the app is closed there; an open app ignores it.
  void sendDataPushToUser(userId, {
    kind: "incoming-call",
    callerId: bot.id,
    callerName: bot.displayName,
    callId: call.callId,
    sentAt: String(Date.now())
  }).catch(() => undefined);
}

/** False when that call doesn't ring any more. */
export async function answerCall(userId: string, callId: string, answer: CallAnswer) {
  const call = calls.get(userId);
  if (call?.callId !== callId) return false;
  endRinging(call);
  await reminderDone(userId, call.reminder.id);
  if (answer !== "accept") await tell(call.reminder);
  return true;
}

// ── The clock ──

async function come(reminder: Reminder, now: Date) {
  const { id, nextAt, againAt, userId } = reminder;
  const planned = nextAt !== null && nextAt <= now;
  const tries = planned ? 0 : reminder.tries;
  const late = now.getTime() - comesAt(reminder) > TOO_LATE_TO_CALL_MS;
  const rings = reminder.way === "CALL" && tries < MAX_CALLS && !late && !calls.has(userId);
  // What follows is written down before anything is said, so a restart in the middle loses no call and repeats no message.
  const { count } = await prisma.reminder.updateMany({
    where: { id, nextAt, againAt, updatedAt: reminder.updatedAt },
    data: {
      ...(planned && { nextAt: reminder.days.length ? nextTime(reminder, now) : null }),
      againAt: rings ? new Date(now.getTime() + RING_MS + (tries + 1 < MAX_CALLS ? CALL_AGAIN_MS : 0)) : null,
      tries: rings ? tries + 1 : 0
    }
  });
  if (count === 0) return;
  changed(userId);
  if (rings) return ring(reminder);
  const missedCall = tries === MAX_CALLS;
  try {
    await tell(reminder, missedCall);
  } catch (error) {
    // The person has stopped the bot.
    if (error instanceof BotApiError) return;
    // Beyond the last call: only the message is left to try again.
    const next = { againAt: new Date(Date.now() + TRY_AGAIN_MS), tries: missedCall ? MAX_CALLS : MAX_CALLS + 1 };
    await prisma.reminder.updateMany({ where: { id, againAt: null }, data: next });
    throw error;
  }
}

export function startReminders(io: Server, bot: BotAccount) {
  place = { io, bot };
  const fail = (error: unknown) => console.error("[Eslatma]", error);
  let busy = false;
  let resumeAt = 0;
  setInterval(async () => {
    if (busy || Date.now() < resumeAt) return;
    busy = true;
    try {
      const now = new Date();
      const due = await prisma.reminder.findMany({
        where: { OR: [{ nextAt: { lte: now } }, { againAt: { lte: now } }] },
        orderBy: { id: "asc" },
        take: 50
      });
      // A voice that takes long must not hold up the others.
      await Promise.all(due.map((reminder) => come(reminder, now).catch(fail)));
    } catch (error) {
      // While the database is away, asking it every second only fills the log.
      resumeAt = Date.now() + 30_000;
      fail(error);
    } finally {
      busy = false;
    }
  }, 1000).unref();

  const clean = () =>
    prisma.reminder
      .deleteMany({ where: { nextAt: null, againAt: null, updatedAt: { lt: new Date(Date.now() - KEEP_FINISHED_MS) } } })
      .catch(fail);
  void clean();
  setInterval(clean, 24 * 60 * MINUTE).unref();
}
