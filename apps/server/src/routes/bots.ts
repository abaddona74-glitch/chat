import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { Router } from "express";
import type { Server } from "socket.io";
import { z } from "zod";
import { callbackQueryId } from "../lib/botFormat.js";
import { answerForClients, askInline } from "../lib/botInline.js";
import type { InlineKeyboard } from "../lib/botMarkup.js";
import { hashBotSecret, newBotSecret, notifyBot, queueUpdate } from "../lib/bots.js";
import { announceGroup } from "../lib/groups.js";
import { prisma } from "../lib/prisma.js";
import { waitFor } from "../lib/rateBucket.js";
import { authRequired } from "../middleware/auth.js";

const MAX_BOTS_PER_USER = 20;

const profileFields = {
  displayName: z.string().trim().min(1).max(64),
  description: z.string().trim().max(512).nullable().optional()
};

const createSchema = z.object({
  ...profileFields,
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z][a-zA-Z0-9_]{1,26}bot$/i)
});

const updateSchema = z.object({
  displayName: profileFields.displayName.optional(),
  description: profileFields.description,
  readAll: z.boolean().optional(),
  inline: z.boolean().optional(),
  avatarUrl: z.string().regex(/^\/uploads\/[\w.-]+$/).nullable().optional()
});

const callbackSchema = z.object({
  messageId: z.string().min(1),
  data: z.string().min(1).max(64),
  groupId: z.string().min(1).optional()
});

const inlineSchema = z.object({
  username: z.string().regex(/^\w{3,32}$/),
  query: z.string().trim().max(256),
  offset: z.string().max(64).default("")
});

/** Usernames are found whatever their case; _ is a wildcard there. */
const sameUsername = (username: string) =>
  ({ equals: username.replace(/_/g, "\\_"), mode: "insensitive" }) as const;

const botSelect = {
  id: true,
  publicId: true,
  displayName: true,
  username: true,
  avatarUrl: true,
  bot: { select: { description: true, createdAt: true, readAllSince: true, inline: true } }
} satisfies Prisma.UserSelect;

type BotRow = Prisma.UserGetPayload<{ select: typeof botSelect }>;

const toJson = ({ bot, publicId, ...user }: BotRow) => ({
  ...user,
  description: bot?.description ?? null,
  readAll: Boolean(bot?.readAllSince),
  inline: Boolean(bot?.inline)
});

/** Managing one's own bots, and starting or stopping anyone's bot as a user. */
export function createBotsRouter(io: Server) {
  const router = Router();
  router.use(authRequired);

  const findOwn = (ownerId: string, id: string) =>
    prisma.user.findFirst({ where: { id, bot: { ownerId } }, select: botSelect });

  const groupsOf = async (userId: string) =>
    (await prisma.groupMember.findMany({ where: { userId }, select: { groupId: true } })).map((m) => m.groupId);

  const announceGroupsOf = async (userId: string) => {
    for (const groupId of await groupsOf(userId)) await announceGroup(io, groupId);
  };

  router.get("/", async (req, res) => {
    const bots = await prisma.user.findMany({
      where: { bot: { ownerId: req.user!.id } },
      select: botSelect,
      orderBy: { createdAt: "asc" }
    });
    return res.json({ bots: bots.map(toJson) });
  });

  router.post("/", async (req, res) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message:
          "Nom kiriting. Username lotin harflari, raqam va _ dan iborat bo'lib, \"bot\" bilan tugashi kerak."
      });
    }
    const ownerId = req.user!.id;
    const { displayName, username, description } = parsed.data;

    if ((await prisma.bot.count({ where: { ownerId } })) >= MAX_BOTS_PER_USER) {
      return res.status(400).json({ message: `Ko'pi bilan ${MAX_BOTS_PER_USER} ta bot yaratish mumkin.` });
    }
    // Someone@Bot and someone@bot would look the same to people.
    const taken = await prisma.user.findFirst({
      where: { username: sameUsername(username) },
      select: { id: true }
    });
    if (taken) return res.status(409).json({ message: "Bu username band." });

    const secret = newBotSecret();
    try {
      const user = await prisma.user.create({
        data: {
          // Never used to sign in: no such address, and no password matches this hash.
          email: `${crypto.randomUUID()}@bots.invalid`,
          passwordHash: "!",
          displayName,
          username,
          isBot: true,
          isEmailVerified: true,
          bot: { create: { ownerId, description, tokenHash: hashBotSecret(secret) } }
        },
        select: botSelect
      });
      return res.status(201).json({ bot: toJson(user), token: `${user.publicId}:${secret}` });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return res.status(409).json({ message: "Bu username band." });
      }
      throw error;
    }
  });

  router.patch("/:id", async (req, res) => {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Bot ma'lumotlari noto'g'ri." });
    const bot = await findOwn(req.user!.id, req.params.id);
    if (!bot) return res.status(404).json({ message: "Bot topilmadi." });

    const { displayName, avatarUrl, description, readAll, inline } = parsed.data;
    const readAllSince =
      readAll === undefined || readAll === Boolean(bot.bot?.readAllSince)
        ? undefined
        : readAll
          ? new Date()
          : null;
    const updated = await prisma.user.update({
      where: { id: bot.id },
      data: { displayName, avatarUrl, bot: { update: { description, readAllSince, inline } } },
      select: botSelect
    });
    // Members see in the group's panel how much the bot reads.
    if (readAllSince !== undefined) await announceGroupsOf(bot.id);
    return res.json({ bot: toJson(updated) });
  });

  // What the bot offers for the words typed after its name, in any chat.
  router.post("/inline", async (req, res) => {
    const parsed = inlineSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "So'rov noto'g'ri." });
    const { username, query, offset } = parsed.data;
    const me = req.user!.id;
    if (waitFor(`inline:${me}`, 3, 15)) {
      return res.status(429).json({ message: "Juda tez yozyapsiz, biroz kuting." });
    }
    const [bot, user] = await Promise.all([
      prisma.bot.findFirst({ where: { inline: true, user: { username: sameUsername(username) } } }),
      prisma.user.findUniqueOrThrow({ where: { id: me } })
    ]);
    if (!bot) return res.status(404).json({ message: "Bunday inline bot yo'q." });
    // Typing on, or closing the app, ends the wait.
    const answer = await askInline(bot, user, query, offset, (cancel) => res.on("close", cancel));
    if (res.destroyed) return;
    return res.json(answer ? answerForClients(answer) : { answerId: null, nextOffset: null, results: [] });
  });

  // The old token stops working at once, and so does a webhook set by whoever had it.
  router.post("/:id/token", async (req, res) => {
    const bot = await findOwn(req.user!.id, req.params.id);
    if (!bot) return res.status(404).json({ message: "Bot topilmadi." });
    const secret = newBotSecret();
    await prisma.bot.update({
      where: { userId: bot.id },
      data: { tokenHash: hashBotSecret(secret), webhookUrl: null, webhookSecret: null }
    });
    return res.json({ token: `${bot.publicId}:${secret}` });
  });

  // Takes the bot's chats with it, for everyone.
  router.delete("/:id", async (req, res) => {
    const bot = await findOwn(req.user!.id, req.params.id);
    if (!bot) return res.status(404).json({ message: "Bot topilmadi." });
    const groups = await groupsOf(bot.id);
    await prisma.user.delete({ where: { id: bot.id } });
    for (const groupId of groups) await announceGroup(io, groupId);
    return res.json({ ok: true });
  });

  router.post("/:id/start", async (req, res) => {
    const me = req.user!;
    const bot = await prisma.bot.findUnique({ where: { userId: req.params.id } });
    if (!bot) return res.status(404).json({ message: "Bot topilmadi." });
    const key = { botId: bot.userId, userId: me.id };

    const chat = await prisma.botChat.findUnique({ where: { botId_userId: key } });
    if (chat?.active) return res.json({ ok: true });
    await prisma.botChat.upsert({
      where: { botId_userId: key },
      create: key,
      update: { active: true }
    });

    const message = await prisma.message.create({
      data: { senderId: me.id, recipientId: bot.userId, text: "/start" }
    });
    io.to(`user:${me.id}`).emit("message:new", message);
    await notifyBot(message);
    return res.json({ ok: true });
  });

  // A press of a button under the bot's message. The bot replies through answerCallbackQuery.
  router.post("/:id/callback", async (req, res) => {
    const parsed = callbackSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Tugma noto'g'ri." });
    const me = req.user!;
    const { messageId, data, groupId } = parsed.data;
    const botId = req.params.id;

    // In a group anyone there may press; in a private chat the bot has to be started.
    const allowed = groupId
      ? (await prisma.groupMember.count({ where: { groupId, userId: { in: [me.id, botId] } } })) === 2
      : Boolean(
          (await prisma.botChat.findUnique({ where: { botId_userId: { botId, userId: me.id } } }))?.active
        );
    if (!allowed) {
      return res.status(403).json({ message: groupId ? "Bot bu guruhda emas." : "Avval botni boshlang." });
    }
    if (waitFor(`press:${me.id}`, 3, 10)) {
      return res.status(429).json({ message: "Juda tez bosyapsiz, biroz kuting." });
    }

    const message = groupId
      ? await prisma.groupMessage.findFirst({ where: { id: messageId, groupId, senderId: botId } })
      : await prisma.message.findFirst({ where: { id: messageId, senderId: botId, recipientId: me.id } });
    const markup = message?.replyMarkup as InlineKeyboard | null | undefined;
    // The bot must be able to trust that the data came from a button it made.
    if (!message || !markup?.inline_keyboard.flat().some((button) => button.callback_data === data)) {
      return res.status(404).json({ message: "Bu tugma endi ishlamaydi." });
    }
    const [bot, user] = await Promise.all([
      prisma.bot.findUniqueOrThrow({ where: { userId: botId } }),
      prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { publicId: true } })
    ]);
    const update = await queueUpdate(bot, "callback_query", {
      data,
      ...(groupId ? { groupMessageId: message.id, userId: me.id } : { messageId: message.id })
    });
    return res.json({ queryId: update && callbackQueryId(user.publicId, update.id) });
  });

  router.post("/:id/stop", async (req, res) => {
    await prisma.botChat.updateMany({
      where: { botId: req.params.id, userId: req.user!.id },
      data: { active: false }
    });
    return res.json({ ok: true });
  });

  return router;
}
