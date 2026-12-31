import { Prisma, type Reminder, type ReminderWay, type User } from "@prisma/client";
import type { Server } from "socket.io";
import { openBotChat } from "./botChats.js";
import type { InlineButton } from "./botMarkup.js";
import type { Reply } from "./cardinalText.js";
import { prisma } from "./prisma.js";
import { addReminder, changeReminder, listReminders, MAX_REMINDER_TEXT, remindLater, reminderDone, removeReminder, startReminders } from "./reminders.js";
import { clock, DEFAULT_TIME_ZONE, MAX_AHEAD_MS, readAsked, repeatName } from "./reminderTime.js";
import { findOrCreateServerBot, listenToBot, type Pressed } from "./serverBot.js";

/** "Eslatma": the chat where reminders come and where they can be set by writing. */

const HELP = [
  "**Eslatma**",
  "Vaqt va ishni yozing, o'sha paytda eslataman:",
  "20:00 da zalga borish",
  "ertaga 9:00 da dars",
  "har kuni 7:30 da yugurish",
  "har dushanba, juma 18:00 da futbol",
  "10 daqiqadan keyin choy",
  "5 daqiqadan keyin menga qo'ng'iroq qil",
  "",
  "Matn yozaman, ovozli xabar yuboraman yoki qo'ng'iroq qilaman, o'zingiz tanlaysiz.",
  "/list: qo'yilgan eslatmalar"
].join("\n");

const WAYS: Record<ReminderWay, string> = { TEXT: "Matn", VOICE: "Ovozli xabar", CALL: "Qo'ng'iroq" };
const WAY_DONE: Record<ReminderWay, string> = { TEXT: "matn yozaman", VOICE: "ovozli xabar yuboraman", CALL: "qo'ng'iroq qilaman" };

const moment = ({ nextAt, againAt, timeZone }: Reminder) =>
  (againAt && (!nextAt || againAt < nextAt) ? againAt : nextAt)?.toLocaleString("ru-RU", { timeZone, dateStyle: "short", timeStyle: "short" }) ?? "";

const line = (r: Reminder) =>
  `**${r.days.length ? `${repeatName(r.days)}, ${clock(r.minuteOfDay)}` : moment(r)}**: ${r.text} (${WAYS[r.way].toLowerCase()})`;

const wayButtons = ({ id, way }: Reminder): InlineButton[][] => [
  (Object.keys(WAYS) as ReminderWay[]).filter((other) => other !== way).map((other) => ({ text: WAYS[other], callback_data: `/way ${id} ${other}` })),
  [{ text: "O'chirish", callback_data: `/delete ${id}` }]
];

async function add(person: User, words: string): Promise<Reply> {
  // The clock of the last reminder set in the app; the bot itself can't see the person's.
  const last = await prisma.reminder.findFirst({ where: { userId: person.id }, orderBy: { id: "desc" }, select: { timeZone: true } });
  const timeZone = last?.timeZone ?? DEFAULT_TIME_ZONE;
  const now = new Date();
  const typed = readAsked(words, now, timeZone);
  if (!typed) return `Vaqtini tushunmadim.\n\n${HELP}`;
  const { at, call, ...plan } = typed;
  if (at <= now) return "Bu vaqt o'tib ketgan.";
  if (at.getTime() - now.getTime() > MAX_AHEAD_MS) return "Ikki yildan uzoqqa eslatma qo'yib bo'lmaydi.";
  if (plan.text.length > MAX_REMINDER_TEXT) return `Matn ${MAX_REMINDER_TEXT} belgidan oshmasin.`;
  const reminder = await addReminder(person.id, { ...plan, timeZone, nextAt: at, way: call ? "CALL" : "TEXT" });
  if (!reminder) return "Eslatmalar juda ko'p. Avval keraksizini o'chiring: /list";
  return { text: `${call ? `Bo'ldi, ${WAY_DONE.CALL}` : "Eslataman"}.\n${line(reminder)}`, buttons: wayButtons(reminder) };
}

async function list(person: User): Promise<Reply> {
  const reminders = await listReminders(person.id);
  if (reminders.length === 0) return "Eslatma yo'q. Masalan, shunday yozing: 20:00 da zalga borish";
  return {
    text: reminders.map((r, i) => `${i + 1}. ${line(r)}`).join("\n").slice(0, 4000),
    buttons: reminders.slice(0, 10).map((r, i) => [{ text: `${i + 1}. O'chirish`, callback_data: `/delete ${r.id}` }])
  };
}

export async function startReminderBot(io: Server) {
  const bot = await findOrCreateServerBot({
    email: "reminders@bots.invalid",
    name: "Eslatma",
    description: "Belgilangan vaqtda eslatadi: matn, ovozli xabar yoki qo'ng'iroq bilan.",
    commands: [
      { command: "list", description: "Qo'yilgan eslatmalar" },
      { command: "help", description: "Qanday yoziladi" }
    ],
    // Iconsax "notification-bing"
    avatar: {
      file: "reminder-bot.png",
      color: "#0f766e",
      icon: "m20.19 14.06-1.13-1.88c-.25-.41-.47-1.2-.47-1.68V8.63c0-3.63-2.95-6.58-6.57-6.58C8.39 2.06 5.44 5 5.44 8.63v1.86c0 .48-.22 1.27-.46 1.68l-1.13 1.88c-.43.73-.53 1.56-.26 2.28.27.73.88 1.31 1.68 1.57 1.08.36 2.17.62 3.28.81.11.02.22.03.33.05l.44.06c.26.04.52.07.79.09a20.187 20.187 0 0 0 3.79 0c.23-.02.46-.04.68-.07.18-.02.36-.04.54-.07.11-.01.22-.03.33-.05 1.12-.18 2.23-.46 3.31-.82a2.65 2.65 0 0 0 1.64-1.58c.28-.75.2-1.57-.21-2.26ZM12.75 10a.76.76 0 1 1-1.52 0V6.9a.76.76 0 1 1 1.52 0V10ZM14.83 20.01A3.014 3.014 0 0 1 12 22c-.79 0-1.57-.32-2.12-.89-.32-.3-.56-.7-.7-1.11.13.02.26.03.4.05.23.03.47.06.71.08.57.05 1.15.08 1.73.08.57 0 1.14-.03 1.7-.08.21-.02.42-.03.62-.06l.49-.06Z"
    }
  });
  startReminders(io, bot);

  /** Writes a new message or, after a press, puts the outcome under the pressed one in place of its buttons. */
  const reply = async (person: User, answer: Reply, pressed: Pressed | null) => {
    const { text, buttons } = typeof answer === "string" ? { text: answer, buttons: [] } : answer;
    const chat = await openBotChat(io, bot, person.publicId);
    if (pressed) {
      await chat.edit(pressed.id, { text, replyMarkup: buttons.length ? { inline_keyboard: buttons } : Prisma.DbNull });
    } else {
      await chat.send({ text, ...(buttons.length && { replyMarkup: { inline_keyboard: buttons } }) });
    }
  };

  listenToBot(io, bot, async (person, text, pressed) => {
    const [, command, id, word] = /^\/(\w+)(?:\s+(\d{1,9}))?(?:\s+(\w+))?/.exec(text.trim()) ?? [];
    const before = pressed?.text ? `${pressed.text}\n\n` : "";
    const gone = `${before}Bu eslatma endi yo'q.`;
    // These only come from the bot's own buttons.
    if (pressed) {
      const which = Number(id);
      if (command === "done") return reply(person, (await reminderDone(person.id, which)) ? `${before}Bajarildi.` : gone, pressed);
      if (command === "later") return reply(person, (await remindLater(person.id, which)) ? `${before}10 daqiqadan keyin yana eslataman.` : gone, pressed);
      if (command === "delete") return reply(person, (await removeReminder(person.id, which)) ? "Eslatma o'chirildi." : gone, pressed);
      if (command === "way" && word && word in WAYS) {
        const way = word as ReminderWay;
        const reminder = (await changeReminder(person.id, which, { way })) && (await prisma.reminder.findUnique({ where: { id: which } }));
        return reply(person, reminder ? { text: `Bo'ldi, ${WAY_DONE[way]}.\n${line(reminder)}`, buttons: wayButtons(reminder) } : gone, pressed);
      }
      return;
    }
    if (command === "list") return reply(person, await list(person), null);
    if (command) return reply(person, HELP, null);
    return reply(person, await add(person, text), null);
  });
}
