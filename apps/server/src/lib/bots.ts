import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { prisma } from "./prisma.js";

/** Telegram, too, drops updates nobody fetched within a day. */
const UPDATE_TTL_MS = 24 * 60 * 60 * 1000;

/** Emits a bot's id when a new update is waiting for it. */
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

/** Queues a direct message for the bot when its recipient is one. Call it for every new message. */
export async function notifyBot(message: { id: string; senderId: string; recipientId: string }) {
  try {
    const bot = await prisma.bot.findUnique({
      where: { userId: message.recipientId },
      select: { userId: true }
    });
    if (!bot || message.senderId === bot.userId) return;
    await prisma.botUpdate.create({ data: { botId: bot.userId, messageId: message.id } });
    botUpdates.emit(bot.userId);
  } catch (error) {
    // The message itself has been sent; only the bot misses it.
    console.error("[Bots] Xabarni botga yetkazib bo'lmadi:", error);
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
