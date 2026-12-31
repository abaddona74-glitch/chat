import { Router } from "express";
import { z } from "zod";
import { lastMessageSelect, trimPreview } from "../lib/lastMessages.js";
import { isUserOnline } from "../lib/presence.js";
import { prisma } from "../lib/prisma.js";
import { unreadByUser } from "../lib/unread.js";
import { HIDDEN_PRESENCE, blocksOf } from "../lib/blocks.js";
import { authRequired } from "../middleware/auth.js";

const router = Router();

const pushTokenSchema = z.object({
  token: z.string().min(20).max(2048),
  platform: z.string().trim().min(1).max(32).default("android")
});

const hexColorRegex = /^#([\da-fA-F]{6})$/;
const themeColorSchema = z.string().regex(hexColorRegex).transform((v) => v.toLowerCase());

const createThemeProfileSchema = z.object({
  name: z.string().trim().min(2).max(60),
  accentColor: themeColorSchema,
  layoutColor: themeColorSchema,
  textColor: themeColorSchema,
  backgroundColor: themeColorSchema,
  inputColor: themeColorSchema,
  isPublic: z.boolean().optional().default(true),
});

router.get("/", authRequired, async (req, res) => {
  const me = req.user!;
  const [sentMessages, receivedMessages, acceptedFriendships, botChats, telegram, unread, blocks] = await Promise.all([
    prisma.message.groupBy({
      by: ["recipientId"],
      where: {
        senderId: me.id,
        deletedForSender: false
      },
      _max: {
        createdAt: true
      }
    }),
    prisma.message.groupBy({
      by: ["senderId"],
      where: {
        recipientId: me.id,
        deletedForRecipient: false
      },
      _max: {
        createdAt: true
      }
    }),
    prisma.friendship.findMany({
      where: {
        status: "ACCEPTED",
        OR: [{ senderId: me.id }, { receiverId: me.id }]
      },
      select: { senderId: true, receiverId: true }
    }),
    prisma.botChat.findMany({ where: { userId: me.id }, select: { botId: true, active: true, keyboard: true } }),
    prisma.telegramContact.findMany({ where: { ownerId: me.id }, select: { userId: true, active: true } }),
    unreadByUser(me.id),
    blocksOf(me.id)
  ]);

  const allowedUserIds = new Set<string>();
  for (const item of sentMessages) {
    if (item.recipientId !== me.id) allowedUserIds.add(item.recipientId);
  }
  for (const item of receivedMessages) {
    if (item.senderId !== me.id) allowedUserIds.add(item.senderId);
  }
  for (const f of acceptedFriendships) {
    if (f.senderId !== me.id) allowedUserIds.add(f.senderId);
    if (f.receiverId !== me.id) allowedUserIds.add(f.receiverId);
  }

  const chatWithBot = new Map(botChats.map((chat) => [chat.botId, chat]));
  for (const botId of chatWithBot.keys()) allowedUserIds.add(botId);
  /** Whether each person from Telegram can still be written to. */
  const fromTelegram = new Map(telegram.map((contact) => [contact.userId, contact.active]));
  for (const [id, active] of fromTelegram) if (active) allowedUserIds.add(id);

  if (allowedUserIds.size === 0) {
    return res.json({ users: [] });
  }

  const users = await prisma.user.findMany({
    where: {
      id: { in: Array.from(allowedUserIds) },
      isEmailVerified: true
    },
    select: {
      id: true,
      email: true,
      displayName: true,
      username: true,
      avatarUrl: true,
      statusText: true,
      statusEmoji: true,
      zerotierInfo: true,
      lastSeenAt: true,
      isBot: true,
      bot: { select: { description: true, commands: true } }
    },
    orderBy: {
      createdAt: "desc"
    }
  });

  const lastMessageMap = new Map<string, Date>();
  for (const item of sentMessages) {
    if (item._max.createdAt) {
      lastMessageMap.set(item.recipientId, item._max.createdAt);
    }
  }
  for (const item of receivedMessages) {
    if (item._max.createdAt) {
      const prev = lastMessageMap.get(item.senderId);
      if (!prev || item._max.createdAt > prev) {
        lastMessageMap.set(item.senderId, item._max.createdAt);
      }
    }
  }

  // The newest visible message of every chat, found by its exact time.
  const newestInChat = [
    ...sentMessages.map((item) => ({
      partnerId: item.recipientId,
      createdAt: item._max.createdAt,
      where: { senderId: me.id, recipientId: item.recipientId, deletedForSender: false }
    })),
    ...receivedMessages.map((item) => ({
      partnerId: item.senderId,
      createdAt: item._max.createdAt,
      where: { senderId: item.senderId, recipientId: me.id, deletedForRecipient: false }
    }))
  ].filter(
    (item) =>
      item.createdAt && item.createdAt.getTime() === lastMessageMap.get(item.partnerId)?.getTime()
  );
  const lastMessages = newestInChat.length
    ? await prisma.message.findMany({
        where: {
          OR: newestInChat.map((item) => ({ ...item.where, createdAt: item.createdAt! }))
        },
        select: { ...lastMessageSelect, recipientId: true }
      })
    : [];
  const lastMessageByUser = new Map(
    lastMessages.map(({ recipientId, ...message }) => [
      message.senderId === me.id ? recipientId : message.senderId,
      trimPreview(message)
    ])
  );

  return res.json({
    users: users.map(({ bot, ...user }) => {
      let zerotierNetworks: any[] = [];
      if (user.zerotierInfo) {
        try {
          zerotierNetworks = JSON.parse(user.zerotierInfo);
        } catch {}
      }
      return {
        ...user,
        ...(user.isBot && {
          botActive: chatWithBot.get(user.id)?.active ?? false,
          botKeyboard: chatWithBot.get(user.id)?.keyboard ?? null,
          botDescription: bot?.description ?? null,
          botCommands: bot?.commands ?? []
        }),
        ...(fromTelegram.has(user.id) && { isTelegram: true, telegramActive: fromTelegram.get(user.id) }),
        isOnline: isUserOnline(user.id),
        lastMessageAt: lastMessageMap.get(user.id)?.toISOString() ?? null,
        lastMessage: lastMessageByUser.get(user.id) ?? null,
        unreadCount: unread.get(user.id) ?? 0,
        zerotierNetworks,
        isBlocked: blocks.blocked.has(user.id),
        ...(blocks.blockedBy.has(user.id) && HIDDEN_PRESENCE)
      };
    })
  });
});

// ── UPDATE ZEROTIER NETWORKS ──
router.put("/zerotier", authRequired, async (req, res) => {
  const { networks } = req.body;
  const me = req.user!;

  const infoStr =
    Array.isArray(networks) && networks.length > 0
      ? JSON.stringify(networks)
      : null;

  const updated = await prisma.user.update({
    where: { id: me.id },
    data: {
      zerotierInfo: infoStr
    }
  });

  let parsed: any[] = [];
  if (updated.zerotierInfo) {
    try {
      parsed = JSON.parse(updated.zerotierInfo);
    } catch {}
  }

  return res.json({
    ok: true,
    zerotierNetworks: parsed
  });
});

// ── UPDATE STATUS ──
router.put("/status", authRequired, async (req, res) => {
  const { statusText, statusEmoji } = req.body;
  const me = req.user!;

  const updated = await prisma.user.update({
    where: { id: me.id },
    data: {
      statusText: typeof statusText === "string" ? statusText.slice(0, 100) : null,
      statusEmoji: typeof statusEmoji === "string" ? statusEmoji.slice(0, 8) : null
    }
  });

  return res.json({
    statusText: updated.statusText,
    statusEmoji: updated.statusEmoji
  });
});

router.post("/push-token", authRequired, async (req, res) => {
  const me = req.user!;
  const parsed = pushTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Push token formati noto'g'ri." });
  }

  const { token, platform } = parsed.data;
  await prisma.userDeviceToken.upsert({
    where: { token },
    create: {
      userId: me.id,
      token,
      platform,
      lastSeenAt: new Date(),
      sessionId: me.sessionId,
    },
    update: {
      userId: me.id,
      sessionId: me.sessionId,
      platform,
      lastSeenAt: new Date(),
    },
  });

  return res.json({ ok: true });
});

router.delete("/push-token", authRequired, async (req, res) => {
  const me = req.user!;
  const parsed = pushTokenSchema.pick({ token: true }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Push token formati noto'g'ri." });
  }

  await prisma.userDeviceToken.deleteMany({
    where: {
      userId: me.id,
      token: parsed.data.token,
    },
  });

  return res.json({ ok: true });
});

router.get("/theme-profiles", authRequired, async (req, res) => {
  const limitRaw = Number(req.query.limit);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 200) : 80;

  const profiles = await prisma.themeProfile.findMany({
    where: { isPublic: true },
    take: limit,
    orderBy: { createdAt: "desc" },
    include: {
      author: {
        select: {
          id: true,
          displayName: true,
          username: true,
        },
      },
    },
  });

  return res.json({ profiles });
});

router.post("/theme-profiles", authRequired, async (req, res) => {
  const me = req.user!;
  const parsed = createThemeProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Theme profile formati noto'g'ri." });
  }

  const data = parsed.data;
  const created = await prisma.themeProfile.create({
    data: {
      name: data.name,
      accentColor: data.accentColor,
      layoutColor: data.layoutColor,
      textColor: data.textColor,
      backgroundColor: data.backgroundColor,
      inputColor: data.inputColor,
      isPublic: data.isPublic,
      authorId: me.id,
    },
    include: {
      author: {
        select: {
          id: true,
          displayName: true,
          username: true,
        },
      },
    },
  });

  return res.status(201).json({ profile: created });
});

export { router as usersRouter };
