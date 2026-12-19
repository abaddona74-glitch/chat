import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { Router } from "express";
import type { Server } from "socket.io";
import { z } from "zod";
import { hashBotSecret, newBotSecret, notifyBot } from "../lib/bots.js";
import { prisma } from "../lib/prisma.js";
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
  avatarUrl: z.string().regex(/^\/uploads\/[\w.-]+$/).nullable().optional()
});

const botSelect = {
  id: true,
  publicId: true,
  displayName: true,
  username: true,
  avatarUrl: true,
  bot: { select: { description: true, createdAt: true } }
} satisfies Prisma.UserSelect;

type BotRow = Prisma.UserGetPayload<{ select: typeof botSelect }>;

const toJson = ({ bot, publicId, ...user }: BotRow) => ({ ...user, description: bot?.description ?? null });

/** Managing one's own bots, and starting or stopping anyone's bot as a user. */
export function createBotsRouter(io: Server) {
  const router = Router();
  router.use(authRequired);

  const findOwn = (ownerId: string, id: string) =>
    prisma.user.findFirst({ where: { id, bot: { ownerId } }, select: botSelect });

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
      where: { username: { equals: username.replace(/_/g, "\\_"), mode: "insensitive" } },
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

    const { displayName, avatarUrl, description } = parsed.data;
    const updated = await prisma.user.update({
      where: { id: bot.id },
      data: { displayName, avatarUrl, bot: { update: { description } } },
      select: botSelect
    });
    return res.json({ bot: toJson(updated) });
  });

  // The old token stops working at once.
  router.post("/:id/token", async (req, res) => {
    const bot = await findOwn(req.user!.id, req.params.id);
    if (!bot) return res.status(404).json({ message: "Bot topilmadi." });
    const secret = newBotSecret();
    await prisma.bot.update({ where: { userId: bot.id }, data: { tokenHash: hashBotSecret(secret) } });
    return res.json({ token: `${bot.publicId}:${secret}` });
  });

  // Takes the bot's chats with it, for everyone.
  router.delete("/:id", async (req, res) => {
    const bot = await findOwn(req.user!.id, req.params.id);
    if (!bot) return res.status(404).json({ message: "Bot topilmadi." });
    await prisma.user.delete({ where: { id: bot.id } });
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

  router.post("/:id/stop", async (req, res) => {
    await prisma.botChat.updateMany({
      where: { botId: req.params.id, userId: req.user!.id },
      data: { active: false }
    });
    return res.json({ ok: true });
  });

  return router;
}
