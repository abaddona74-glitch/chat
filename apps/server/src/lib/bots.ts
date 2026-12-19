import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { GroupRole, type Prisma } from "@prisma/client";
import { chatMember, groupChat, person, seconds } from "./botFormat.js";
import { prisma } from "./prisma.js";

/** Telegram, too, drops updates nobody fetched within a day. */
const UPDATE_TTL_MS = 24 * 60 * 60 * 1000;

/** Emits the bot's id, and "queued" with that id, when a new update is waiting. */
export const botUpdates = new EventEmitter().setMaxListeners(0);

export const hashBotSecret = (secret: string) =>
  crypto.createHash("sha256").update(secret).digest("hex");

/** 35 characters, the length Telegram libraries expect after the colon. */
export const newBotSecret = () =>
  crypto.randomBytes(32).toString("base64url").replace(/[-_]/g, "A").slice(0, 35).padEnd(35, "A");

/** Finds the bot a `<id>:<secret>` token belongs to. */
export async function findBotByToken(token: string) {
  const match = /^(\d{1,10}):([\w-]{20,64})$/.exec(token);
  const publicId = Number(match?.[1]);
  if (!match || publicId > 0x7fffffff) return null;
  const user = await prisma.user.findUnique({ where: { publicId }, include: { bot: true } });
  if (!user?.bot) return null;
  const given = Buffer.from(hashBotSecret(match[2]));
  const stored = Buffer.from(user.bot.tokenHash);
  if (given.length !== stored.length || !crypto.timingSafeEqual(given, stored)) return null;
  return { ...user, bot: user.bot };
}

export type BotAccount = NonNullable<Awaited<ReturnType<typeof findBotByToken>>>;

export type BotUpdateKind = "message" | "edited_message" | "callback_query" | "inline_query" | "my_chat_member";

/** Null when the bot has said it does not want updates of this kind. */
export async function queueUpdate(
  bot: { userId: string; allowedUpdates: string[] },
  kind: BotUpdateKind,
  about: Pick<
    Prisma.BotUpdateUncheckedCreateInput,
    "messageId" | "groupMessageId" | "userId" | "data" | "payload"
  >
) {
  if (bot.allowedUpdates.length > 0 && !bot.allowedUpdates.includes(kind)) return null;
  const update = await prisma.botUpdate.create({
    data: { ...about, botId: bot.userId, kind }
  });
  botUpdates.emit(bot.userId);
  botUpdates.emit("queued", bot.userId);
  return update;
}

/** Tells the bot about a direct message when its recipient is one. Call it for every new or edited one. */
export async function notifyBot(
  message: { id: string; senderId: string; recipientId: string },
  kind: BotUpdateKind = "message"
) {
  try {
    const bot = await prisma.bot.findFirst({
      where: {
        userId: message.recipientId,
        // Someone who has stopped the bot can still edit old messages; that is not its business.
        chats: { some: { userId: message.senderId, active: true } }
      },
      select: { userId: true, allowedUpdates: true }
    });
    if (bot) await queueUpdate(bot, kind, { messageId: message.id });
  } catch (error) {
    // The message itself has been sent; only the bot misses it.
    console.error("[Bots] Xabarni botga yetkazib bo'lmadi:", error);
  }
}

// ── Groups ──

/**
 * Like Telegram's privacy mode: a bot gets everything in a group only as its admin, or when its owner
 * had turned that on before it joined. People who let a quiet bot in don't find it listening later.
 */
export const readsEverything = (
  member: { role: GroupRole; joinedAt: Date },
  bot: { readAllSince: Date | null }
) => member.role === GroupRole.ADMIN || (bot.readAllSince !== null && member.joinedAt >= bot.readAllSince);

/** A command not meant for another bot, or a mention of this one. */
function isAddressedTo(text: string, username: string) {
  const command = /^\/\w{1,32}(?:@(\w+))?(?!\S)/.exec(text);
  if (command && (!command[1] || command[1].toLowerCase() === username.toLowerCase())) return true;
  return new RegExp(`(?<![\\w@])@${username}(?!\\w)`, "i").test(text);
}

const botsIn = async (groupId: string) => {
  const members = await prisma.groupMember.findMany({
    where: { groupId, user: { isBot: true } },
    include: { user: { include: { bot: true } } }
  });
  return members.flatMap(({ user: { bot, ...user }, ...member }) => (bot ? [{ member, user, bot }] : []));
};

/** Tells the bots of a group about a person's message. Bots never hear each other, or they could talk forever. */
export async function notifyGroupBots(
  message: {
    id: string;
    groupId: string;
    senderId: string;
    text: string | null;
    viaBot: string | null;
    replyTo?: { senderId: string } | null;
  },
  kind: "message" | "edited_message" = "message"
) {
  try {
    for (const { member, user, bot } of await botsIn(message.groupId)) {
      if (
        readsEverything(member, bot) ||
        message.replyTo?.senderId === user.id ||
        (message.viaBot !== null && message.viaBot === user.username) ||
        isAddressedTo(message.text ?? "", user.username ?? "")
      ) {
        await queueUpdate(bot, kind, { groupMessageId: message.id });
      }
    }
  } catch (error) {
    console.error("[Bots] Guruh xabarini botga yetkazib bo'lmadi:", error);
  }
}

type BotMembership = { userId: string; from: GroupRole | null; to: GroupRole | null };

/** Tells bots that they were added, removed or given another role. Comes before notifyGroupChange, as in Telegram. */
export async function notifyBotMemberships(
  group: { publicId: number; name: string },
  actorId: string,
  changes: BotMembership[]
) {
  try {
    const bots = await prisma.user.findMany({
      where: { id: { in: changes.map((c) => c.userId) }, isBot: true },
      include: { bot: true }
    });
    if (bots.length === 0) return;
    const actor = await prisma.user.findUniqueOrThrow({ where: { id: actorId } });
    for (const { bot, ...user } of bots) {
      const change = changes.find((c) => c.userId === user.id)!;
      if (!bot) continue;
      await queueUpdate(bot, "my_chat_member", {
        payload: {
          chat: groupChat(group),
          from: person(actor),
          date: seconds(new Date()),
          old_chat_member: chatMember(user, change.from),
          new_chat_member: chatMember(user, change.to)
        }
      });
    }
  } catch (error) {
    console.error("[Bots] Botga guruhdagi o'zgarishni aytib bo'lmadi:", error);
  }
}

/** Tells the bots of a group who has joined or left it. `message` is the line about it in the chat. */
export async function notifyGroupChange(
  message: { publicId: number; groupId: string; senderId: string; createdAt: Date },
  change: { joined: string[] } | { left: string }
) {
  try {
    const bots = await botsIn(message.groupId);
    if (bots.length === 0) return;
    const ids = "joined" in change ? change.joined : [change.left];
    const [group, actor, users] = await Promise.all([
      prisma.group.findUniqueOrThrow({ where: { id: message.groupId } }),
      prisma.user.findUniqueOrThrow({ where: { id: message.senderId } }),
      prisma.user.findMany({ where: { id: { in: ids } } })
    ]);
    const people = users.map(person);
    if (people.length === 0) return;
    const payload = {
      message_id: message.publicId,
      from: person(actor),
      chat: groupChat(group),
      date: seconds(message.createdAt),
      ...("joined" in change ? { new_chat_members: people } : { left_chat_member: people[0] })
    };
    for (const { bot } of bots) await queueUpdate(bot, "message", { payload });
  } catch (error) {
    console.error("[Bots] Botlarga a'zolar o'zgarishini aytib bo'lmadi:", error);
  }
}

/** A conversation with a bot is allowed only while the user keeps it started. Null: no bot in it. */
export async function botChatAllowed(aId: string, bId: string): Promise<boolean | null> {
  const bots = await prisma.user.findMany({
    where: { id: { in: [aId, bId] }, isBot: true },
    select: { id: true }
  });
  if (bots.length === 0) return null;
  if (bots.length > 1) return false;
  const botId = bots[0].id;
  const chat = await prisma.botChat.findUnique({
    where: { botId_userId: { botId, userId: botId === aId ? bId : aId } }
  });
  return Boolean(chat?.active);
}

export function startBotUpdateCleanup() {
  const clean = () =>
    prisma.botUpdate
      .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - UPDATE_TTL_MS) } } })
      .catch((error) => console.error("[Bots] Eski yangilanishlarni tozalab bo'lmadi:", error));
  void clean();
  setInterval(clean, 60 * 60 * 1000).unref();
}
