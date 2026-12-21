import fs from "node:fs";
import path from "node:path";
import type { Incident, User } from "@prisma/client";
import sharp from "sharp";
import type { Server } from "socket.io";
import { env } from "../config/env.js";
import { openBotChat } from "./botChats.js";
import { callbackQueryId } from "./botFormat.js";
import type { InlineButton } from "./botMarkup.js";
import { botUpdates, hashBotSecret, newBotSecret, type BotAccount } from "./bots.js";
import { asCode, when, type Reply } from "./cardinalText.js";
import { connectedDevices, latestVersions, orderUpdates, type Device, type UpdateResult } from "./clientUpdates.js";
import { auto, diff, fix, fixByItself, jobs, reject } from "./fixJobs.js";
import { OWN_LOG, reportIncidents } from "./incidents.js";
import { getRecentLogs } from "./monitor.js";
import { prisma } from "./prisma.js";
import { profileUpdateSchema, updateProfile } from "./profile.js";

/**
 * "Cardinal": a chat only administrators have. It tells them what broke and runs the server by their commands.
 * It is a bot that lives in the server itself; nobody owns it and its token is never known.
 */

const NAME = "Cardinal";

/** What the account is found by. Nobody can register such an address. */
export const CONSOLE_EMAIL = "server-console@bots.invalid";

const COMMANDS = [
  { command: "online", description: "Kim ulangan va qaysi versiyada" },
  { command: "view", description: "Odam haqida: /view ism" },
  { command: "update", description: "Ilovani yangilash: /update ism yoki /update all" },
  { command: "change", description: "Profilingizni o'zgartirish: /change name Yangi ism" },
  { command: "errors", description: "Hal bo'lmagan xatolar" },
  { command: "fix", description: "Tuzatish: /fix 12 yoki /fix muammoni yozing" },
  { command: "jobs", description: "Ustadagi vazifalar" },
  { command: "stats", description: "Server holati" },
  { command: "logs", description: "Server jurnalidagi oxirgi xatolar" },
  { command: "help", description: "Buyruqlar ro'yxati" }
];

const HELP = [
  "**Cardinal**",
  "Server va ilovalarni kuzataman. Biror narsa buzilsa, o'zim yozaman.",
  "",
  "/errors: hal bo'lmagan xatolar",
  "/error 12: bitta xato haqida to'liq",
  "/done 12: xato hal bo'ldi, qaytalansa yana yozaman",
  "/mute 12: bu xato haqida boshqa yozmayman",
  "",
  "/fix 12: xatoni ustaga berish, /fix matn: istalgan muammoni",
  "/jobs: ustadagi vazifalar, /diff 3: nima o'zgargani, /reject 3: rad etish",
  "/auto on yoki /auto off: yangi xatolarni o'zim ustaga beraymi",
  "",
  "/online: kim ulangan, qaysi versiyada",
  "/view ism: odam haqida ma'lumot",
  "/update ism: uning ilovasini yangilash",
  "/update all: hamma ulangan ilovalarni yangilash",
  "/change name Yangi ism: ismingizni o'zgartirish",
  "/change username yangi_nom: username'ingizni o'zgartirish",
  "/change status matn: holatingizni o'zgartirish",
  "/stats: server holati",
  "/logs: server jurnalidagi oxirgi xatolar",
  "",
  "Ism o'rniga username yoki email ham yozsa bo'ladi."
].join("\n");

const DEVICE: Record<string, string> = { desktop: "kompyuter", mobile: "telefon", web: "brauzer" };

const UPDATE_RESULT: Record<UpdateResult, string> = {
  latest: "eng yangi versiyada",
  updating: "yangilanmoqda",
  waiting: "band, bo'shashi bilan yangilanadi",
  asked: "yangilash oynasi ochildi, o'zi tasdiqlaydi",
  failed: "yangilanishni tekshira olmadi",
  "no-reply": "javob bermadi, ilovasi 2.3.71 dan eski bo'lishi mumkin"
};

const MAX_LIST = 20;
const MAX_TEXT = 4000;

type Person = Pick<User, "id" | "displayName" | "username">;

const deviceText = (device: Device) =>
  `${DEVICE[device.type] ?? device.type}${device.version && ` v${device.version}`}${device.outdated ? " (eski)" : ""}`;

function duration(seconds: number) {
  const [days, hours, minutes] = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60];
  return [days && `${days} kun`, hours && `${hours} soat`, `${minutes} daqiqa`].filter(Boolean).join(" ");
}

/** People by a part of the name, or exactly by username, email or "#id" from a button. */
async function findPeople(words: string): Promise<Person[]> {
  const people = { isBot: false };
  const select = { id: true, displayName: true, username: true };
  if (words.startsWith("#")) return prisma.user.findMany({ where: { ...people, id: words.slice(1) }, select });
  const name = words.replace(/^@/, "").replace(/[\\%_]/g, "\\$&");
  const exact = { equals: name, mode: "insensitive" } as const;
  const same = await prisma.user.findMany({
    where: { ...people, OR: [{ username: exact }, { email: exact }, { displayName: exact }] },
    select
  });
  if (same.length) return same;
  const part = { contains: name, mode: "insensitive" } as const;
  return prisma.user.findMany({
    where: { ...people, OR: [{ displayName: part }, { username: part }] },
    select,
    orderBy: { displayName: "asc" },
    take: MAX_LIST
  });
}

const peopleButtons = (command: string, people: Person[]): InlineButton[][] =>
  people.map((p) => [
    { text: p.displayName + (p.username ? ` @${p.username}` : ""), callback_data: `/${command} #${p.id}` }
  ]);

/** Runs the command for the one person meant, or asks which one. */
async function forPerson(command: string, words: string, run: (person: Person) => Promise<Reply>): Promise<Reply> {
  const people = await findPeople(words);
  if (people.length === 0) return `"${words}" topilmadi.`;
  if (people.length === 1) return run(people[0]);
  return { text: "Qaysi biri?", buttons: peopleButtons(command, people) };
}

const namesOf = async (ids: string[]) =>
  prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, displayName: true, username: true },
    orderBy: { displayName: "asc" }
  });

async function online(io: Server): Promise<Reply> {
  const devices = connectedDevices(io);
  const people = await namesOf(devices.map((d) => d.userId));
  const old = people.filter((p) => devices.some((d) => d.userId === p.id && d.outdated));
  const lines = people.map(
    (p) => `**${p.displayName}**: ${devices.filter((d) => d.userId === p.id).map(deviceText).join(", ")}`
  );
  return {
    text: `Ulangan: ${people.length} kishi\n\n${lines.join("\n")}`,
    buttons: old.slice(0, MAX_LIST).map((p) => [{ text: `${p.displayName}: yangilash`, callback_data: `/update #${p.id}` }])
  };
}

async function view(io: Server, words: string): Promise<Reply> {
  if (!words) {
    const recent = await prisma.user.findMany({
      where: { isBot: false, lastSeenAt: { not: null } },
      select: { id: true, displayName: true, username: true },
      orderBy: { lastSeenAt: "desc" },
      take: 10
    });
    return { text: "Kimni ko'ramiz? Ismini yozing yoki tanlang.", buttons: peopleButtons("view", recent) };
  }
  return forPerson("view", words, async ({ id }) => {
    const [user, messages, groups] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id } }),
      prisma.message.count({ where: { senderId: id } }),
      prisma.groupMember.count({ where: { userId: id } })
    ]);
    const devices = connectedDevices(io).filter((d) => d.userId === id);
    const lines = [
      `**${user.displayName}**${user.isAdmin ? " (administrator)" : ""}`,
      user.username && `Username: @${user.username}`,
      `Email: ${user.email}${user.isEmailVerified ? "" : " (tasdiqlanmagan)"}`,
      user.statusText && `Holati: ${user.statusText}`,
      devices.length
        ? `Hozir ulangan: ${devices.map(deviceText).join(", ")}`
        : `Oxirgi marta: ${user.lastSeenAt ? when(user.lastSeenAt) : "kirmagan"}`,
      `Ikki bosqichli kirish: ${user.isTwoFAEnabled ? "yoqilgan" : "o'chiq"}`,
      `Yuborgan shaxsiy xabarlari: ${messages}`,
      `Guruhlari: ${groups}`,
      `Ro'yxatdan o'tgan: ${when(user.createdAt)}`
    ];
    return {
      text: lines.filter(Boolean).join("\n"),
      buttons: devices.some((d) => d.outdated) ? [[{ text: "Ilovasini yangilash", callback_data: `/update #${id}` }]] : []
    };
  });
}

async function update(io: Server, adminId: string, words: string): Promise<Reply> {
  if (!words) {
    const old = await namesOf(connectedDevices(io).filter((d) => d.outdated).map((d) => d.userId));
    if (old.length === 0) return "Ulangan hamma ilovalar eng yangi versiyada.";
    return {
      text: "Kimning ilovasini yangilaymiz?",
      buttons: [...peopleButtons("update", old.slice(0, MAX_LIST)), [{ text: "Hammasini", callback_data: "/update all" }]]
    };
  }
  const order = async (target: { userId: string } | "all") => {
    const results = await orderUpdates(io, adminId, target);
    const people = await namesOf(results.map((r) => r.userId));
    return people
      .flatMap((p) =>
        results
          .filter((r) => r.userId === p.id)
          .map((r) => `**${p.displayName}**, ${DEVICE[r.type]}: ${UPDATE_RESULT[r.result]}`)
      )
      .join("\n");
  };
  if (/^(all|hammasi)$/i.test(words)) return (await order("all")) || "Hozir hech kim ulanmagan.";
  return forPerson("update", words, async (person) =>
    (await order({ userId: person.id })) ||
    `**${person.displayName}** ulanmagan. Ilovasi ochilganda /update ni qayta yuboring.`
  );
}

async function change(io: Server, adminId: string, words: string): Promise<Reply> {
  // "/change profile name Ali" means the same as "/change name Ali".
  const [, field = "", value = ""] = /^(?:profile\b\s*)?(\S*)\s*([\s\S]*)$/i.exec(words) ?? [];
  const keys: Record<string, "displayName" | "username" | "statusText"> = {
    name: "displayName", ism: "displayName", username: "username", status: "statusText", holat: "statusText"
  };
  const key = Object.hasOwn(keys, field.toLowerCase()) ? keys[field.toLowerCase()] : undefined;
  if (!key || !value.trim()) {
    const me = await prisma.user.findUniqueOrThrow({ where: { id: adminId } });
    return [
      "**Profilingiz**",
      `Ism: ${me.displayName}`,
      `Username: ${me.username ? `@${me.username}` : "yo'q"}`,
      `Holat: ${me.statusText || "yo'q"}`,
      "",
      "O'zgartirish: /change name Yangi ism, /change username yangi_nom yoki /change status matn"
    ].join("\n");
  }
  if (key === "statusText") {
    const statusText = value.trim().slice(0, 100);
    await prisma.user.update({ where: { id: adminId }, data: { statusText } });
    return `Holatingiz: ${statusText}`;
  }
  const parsed = profileUpdateSchema.safeParse({ [key]: value.trim().replace(key === "username" ? /^@/ : /^$/, "") });
  if (!parsed.success) return `${parsed.error.errors[0].message}.`;
  const updated = await updateProfile(io, adminId, parsed.data);
  if (!updated) return "Bu username band.";
  return key === "displayName" ? `Ismingiz: ${updated.displayName}` : `Username'ingiz: @${updated.username}`;
}

async function stats(io: Server): Promise<Reply> {
  const day = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const since = { where: { createdAt: { gte: day } } };
  const [users, messages, groupMessages] = await Promise.all([
    prisma.user.count({ where: { isBot: false } }),
    prisma.message.count(since),
    prisma.groupMessage.count(since)
  ]);
  const { desktop, mobile } = latestVersions();
  const devices = connectedDevices(io);
  return [
    "**Server holati**",
    `Ishlayapti: ${duration(process.uptime())}`,
    `Xotira: ${Math.round(process.memoryUsage().rss / 1024 / 1024)} MB`,
    `Ulangan qurilmalar: ${devices.length}, eskisi: ${devices.filter((d) => d.outdated).length}`,
    `Foydalanuvchilar: ${users}`,
    `24 soatdagi xabarlar: ${messages} shaxsiy, ${groupMessages} guruhda`,
    `Eng yangi ilova: kompyuter ${desktop || "yo'q"}, telefon ${mobile || "yo'q"}`
  ].join("\n");
}

const SOURCE: Record<string, string> = { server: "server", desktop: "kompyuter ilovasi", mobile: "telefon ilovasi", web: "brauzer" };

const incidentLine = (i: Incident) =>
  `**#${i.id}** ${SOURCE[i.source] ?? i.source}${i.version ? ` v${i.version}` : ""}, ${i.count} marta, ${when(i.lastAt)}\n${asCode(i.title.slice(0, 200))}`;

const openButtons = (incidents: Incident[]): InlineButton[][] =>
  incidents.map((i) => [{ text: `#${i.id} batafsil`, callback_data: `/error ${i.id}` }]);

const closeButtons = ({ id }: Incident): InlineButton[] => [
  { text: "Hal bo'ldi", callback_data: `/done ${id}` },
  { text: "Boshqa yozma", callback_data: `/mute ${id}` }
];

const MAX_NOTICE = 5;

function notice(incidents: Incident[], taken: Set<number>): Reply {
  const shown = incidents.slice(0, MAX_NOTICE);
  const rest = incidents.length - shown.length;
  const given = taken.size ? "\n\nUstaga berdim: /jobs" : "";
  const title = (i: Incident) => (i.noticedAt ? "Xato yana chiqdi" : "Yangi xato");
  if (incidents.length === 1) {
    const [only] = incidents;
    return { text: `${title(only)}\n\n${incidentLine(only)}${given}`, buttons: [...openButtons(incidents), closeButtons(only)] };
  }
  return {
    text: [`Xatolar: ${incidents.length}`, ...shown.map(incidentLine), ...(rest ? [`Yana ${rest} ta: /errors`] : [])].join("\n\n") + given,
    buttons: openButtons(shown)
  };
}

async function errors(): Promise<Reply> {
  const where = { status: "OPEN" } as const;
  const [open, total] = await Promise.all([
    prisma.incident.findMany({ where, orderBy: { lastAt: "desc" }, take: 10 }),
    prisma.incident.count({ where })
  ]);
  if (total === 0) return "Hal bo'lmagan xato yo'q.";
  return { text: [`Hal bo'lmagan xatolar: ${total}`, ...open.map(incidentLine)].join("\n\n"), buttons: openButtons(open) };
}

async function oneError(command: "error" | "done" | "mute", words: string): Promise<Reply> {
  const id = Number(/^#?(\d{1,9})$/.exec(words)?.[1]);
  const incident = id ? await prisma.incident.findUnique({ where: { id } }) : null;
  if (!incident) return "Bunday xato yo'q. Ro'yxati: /errors";
  if (command === "done") {
    await prisma.incident.update({ where: { id }, data: { status: "DONE", notice: false } });
    return `#${id} yopildi. Qaytalansa, yana yozaman.`;
  }
  if (command === "mute") {
    await prisma.incident.update({ where: { id }, data: { status: "MUTED", notice: false } });
    return `#${id} haqida boshqa yozmayman. Qaytarish: /done ${id}`;
  }
  const lines = incident.detail.split("\n").filter((line) => line.trim()).slice(0, 15);
  return {
    text: [incidentLine(incident), `Birinchi marta: ${when(incident.firstAt)}`, lines.map((line) => asCode(line.trim().slice(0, 200))).join("\n")].join("\n\n"),
    buttons: [[{ text: "Ustaga berish", callback_data: `/fix ${id}` }], closeButtons(incident)]
  };
}

function logs(): Reply {
  const lines = getRecentLogs(2000)
    .filter((line) => line.level === "error" || line.level === "warn")
    .slice(-10)
    .map((line) => `${when(new Date(line.ts))} ${line.level === "error" ? "XATO" : "ogohlantirish"}\n${line.text.slice(0, 300)}`);
  return lines.length ? lines.join("\n\n") : "Server ishga tushgandan beri xato yo'q.";
}

async function run(io: Server, adminId: string, text: string): Promise<Reply> {
  const [, command, words] = /^\/?(\S+)\s*([\s\S]*)$/.exec(text.trim()) ?? ["", "help", ""];
  switch (command.toLowerCase()) {
    case "start":
    case "help":
      return HELP;
    case "online":
      return online(io);
    case "view":
      return view(io, words.trim());
    case "update":
      return update(io, adminId, words.trim());
    case "change":
      return change(io, adminId, words.trim());
    case "stats":
      return stats(io);
    case "errors":
      return errors();
    case "error":
    case "done":
    case "mute":
      return oneError(command.toLowerCase() as "error" | "done" | "mute", words.trim());
    case "fix":
      return fix(words.trim());
    case "jobs":
      return jobs();
    case "auto":
      return auto(words.trim());
    case "diff":
      return diff(words.trim());
    case "reject":
      return reject(words.trim());
    case "logs":
      return logs();
    default:
      return "Bunday buyruq yo'q. Ro'yxati: /help";
  }
}

async function makeAvatar() {
  const name = "cardinal.png";
  const file = path.resolve(process.cwd(), env.UPLOAD_DIR, name);
  if (!fs.existsSync(file)) {
    // Iconsax "radar"
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#9f1d35"/><g transform="translate(56 56) scale(6)"><path fill="#fff" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2Zm0 17.75c-4.27 0-7.75-3.48-7.75-7.75 0-1.36.36-2.69 1.03-3.86a.75.75 0 0 1 1.02-.28l6.07 3.49c.36.21.48.66.28 1.02-.21.36-.66.48-1.02.28L6.24 9.56c-.32.77-.49 1.6-.49 2.44 0 3.45 2.8 6.25 6.25 6.25s6.25-2.8 6.25-6.25a6.252 6.252 0 0 0-10-5 .75.75 0 0 1-.9-1.2A7.715 7.715 0 0 1 12 4.25c4.27 0 7.75 3.48 7.75 7.75s-3.48 7.75-7.75 7.75Z"/></g></svg>`;
    await sharp(Buffer.from(svg)).png().toFile(file);
  }
  return `/uploads/${name}`;
}

async function findOrCreateAccount(): Promise<BotAccount> {
  const details = { description: "Serverni kuzatadi va boshqaradi.", commands: COMMANDS };
  const avatarUrl = await makeAvatar();
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email: CONSOLE_EMAIL },
      update: { avatarUrl, displayName: NAME },
      create: {
        email: CONSOLE_EMAIL,
        passwordHash: "!",
        displayName: NAME,
        avatarUrl,
        isBot: true,
        isEmailVerified: true
      }
    });
    const bot = await tx.bot.upsert({
      where: { userId: user.id },
      update: details,
      // Owned by itself, so it is in nobody's list of bots and can't be deleted or given a new token.
      create: { ...details, userId: user.id, ownerId: user.id, tokenHash: hashBotSecret(newBotSecret()), allowedUpdates: ["message", "callback_query"] }
    });
    return { ...user, bot };
  });
}

/** Writes to every administrator; silent until Cardinal has started. */
export let tellAdmins: (reply: Reply) => Promise<void> = async () => undefined;

export async function startServerConsole(io: Server) {
  try {
    const before = await prisma.user.findUnique({ where: { email: CONSOLE_EMAIL }, select: { displayName: true } });
    const bot = await findOrCreateAccount();

    const send = async (admin: User, reply: Reply) => {
      const { text, buttons } = typeof reply === "string" ? { text: reply, buttons: [] } : reply;
      const chat = await openBotChat(io, bot, admin.publicId);
      await chat.send({
        text: text.slice(0, MAX_TEXT),
        ...(buttons.length && { replyMarkup: { inline_keyboard: buttons } })
      });
    };

    const take = async () => {
      const updates = await prisma.botUpdate.findMany({
        where: { botId: bot.id },
        include: { message: { include: { sender: true, recipient: true } } },
        orderBy: { id: "asc" }
      });
      for (const { id, kind, message, data } of updates) {
        // Whoever deletes it runs it, so a command is never run twice.
        if ((await prisma.botUpdate.deleteMany({ where: { id } })).count === 0 || !message) continue;
        const pressed = kind === "callback_query";
        const admin = pressed ? message.recipient : message.sender;
        if (pressed) {
          io.to(`user:${admin.id}`).emit("bot:callback-answer", { queryId: callbackQueryId(admin.publicId, id), text: null });
        }
        if (!admin.isAdmin) continue;
        const text = (pressed ? data : message.text) ?? "";
        // The text isn't logged: anything can be typed there.
        console.info("[Console] command", { by: admin.id });
        void run(io, admin.id, text)
          .catch((error): Reply => {
            console.error("[Console] Buyruq bajarilmadi:", error);
            return "Buyruq bajarilmadi. Sababi serverdagi /logs da.";
          })
          .then((reply) => send(admin, reply))
          .catch((error) => console.error("[Console] Javob yuborilmadi:", error));
      }
    };

    // An order from before the restart could surprise people now.
    await prisma.botUpdate.deleteMany({ where: { botId: bot.id } });
    botUpdates.on(bot.id, () => void take().catch((error) => console.error("[Console]", error)));

    const admins = await prisma.user.findMany({
      where: { isAdmin: true, isBot: false, botChats: { none: { botId: bot.id } } }
    });
    for (const admin of admins) {
      await prisma.botChat.create({ data: { botId: bot.id, userId: admin.id } });
    }
    const everyAdmin = () => prisma.user.findMany({ where: { isAdmin: true, isBot: false } });
    // Who knew it under its former name is greeted once more.
    for (const admin of before?.displayName === NAME ? admins : await everyAdmin()) await send(admin, HELP);

    tellAdmins = async (reply) => {
      for (const admin of await everyAdmin()) {
        await send(admin, reply).catch((error) => console.error(OWN_LOG, "Xabar yuborilmadi:", error));
      }
    };
    reportIncidents(async (incidents) => tellAdmins(notice(incidents, await fixByItself(incidents))));
  } catch (error) {
    console.error("[Console] Cardinal ishga tushmadi:", error);
  }
}
