import { Router } from "express";
import type { Server } from "socket.io";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { botChatAllowed } from "../lib/bots.js";
import { CONSOLE_EMAIL } from "../lib/serverConsole.js";
import { authRequired } from "../middleware/auth.js";
import { isUserOnline } from "../lib/presence.js";

export function createFriendsRouter(io: Server) {
  const router = Router();

  // ── GET FRIENDS & PENDING REQUESTS ──
  router.get("/", authRequired, async (req, res) => {
    const me = req.user!;

    const [acceptedFriendships, incomingRequests, outgoingRequests] = await Promise.all([
      prisma.friendship.findMany({
        where: {
          status: "ACCEPTED",
          OR: [{ senderId: me.id }, { receiverId: me.id }]
        },
        include: {
          sender: {
            select: {
              id: true,
              email: true,
              displayName: true,
              username: true,
              avatarUrl: true,
              statusText: true,
              statusEmoji: true,
              lastSeenAt: true
            }
          },
          receiver: {
            select: {
              id: true,
              email: true,
              displayName: true,
              username: true,
              avatarUrl: true,
              statusText: true,
              statusEmoji: true,
              lastSeenAt: true
            }
          }
        },
        orderBy: { updatedAt: "desc" }
      }),
      prisma.friendship.findMany({
        where: {
          receiverId: me.id,
          status: "PENDING"
        },
        include: {
          sender: {
            select: {
              id: true,
              email: true,
              displayName: true,
              username: true,
              avatarUrl: true,
              statusText: true,
              statusEmoji: true,
              lastSeenAt: true
            }
          }
        },
        orderBy: { createdAt: "desc" }
      }),
      prisma.friendship.findMany({
        where: {
          senderId: me.id,
          status: "PENDING"
        },
        include: {
          receiver: {
            select: {
              id: true,
              email: true,
              displayName: true,
              username: true,
              avatarUrl: true,
              statusText: true,
              statusEmoji: true,
              lastSeenAt: true
            }
          }
        },
        orderBy: { createdAt: "desc" }
      })
    ]);

    const friends = acceptedFriendships.map((f) => {
      const other = f.senderId === me.id ? f.receiver : f.sender;
      return {
        ...other,
        friendshipId: f.id,
        isOnline: isUserOnline(other.id)
      };
    });

    return res.json({
      friends,
      incomingRequests: incomingRequests.map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        user: {
          ...r.sender,
          isOnline: isUserOnline(r.sender.id)
        }
      })),
      outgoingRequests: outgoingRequests.map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        user: {
          ...r.receiver,
          isOnline: isUserOnline(r.receiver.id)
        }
      }))
    });
  });

  // ── SEARCH USERS (FOR ADD FRIEND) ──
  router.get("/search", authRequired, async (req, res) => {
    const me = req.user!;
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

    if (!q || q.length < 2) {
      return res.json({ users: [] });
    }

    const matchedUsers = await prisma.user.findMany({
      where: {
        id: { not: me.id },
        isEmailVerified: true,
        // Administrators have it without searching.
        email: { not: CONSOLE_EMAIL },
        OR: [
          { displayName: { contains: q, mode: "insensitive" } },
          { username: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } }
        ]
      },
      select: {
        id: true,
        displayName: true,
        username: true,
        email: true,
        avatarUrl: true,
        statusText: true,
        statusEmoji: true,
        lastSeenAt: true,
        isBot: true,
        bot: { select: { description: true, commands: true } }
      },
      take: 20
    });

    if (matchedUsers.length === 0) {
      return res.json({ users: [] });
    }

    const userIds = matchedUsers.map((u) => u.id);

    // Check friendships and message history
    const [friendships, sentMessages, receivedMessages] = await Promise.all([
      prisma.friendship.findMany({
        where: {
          OR: [
            { senderId: me.id, receiverId: { in: userIds } },
            { senderId: { in: userIds }, receiverId: me.id }
          ]
        }
      }),
      prisma.message.findMany({
        where: {
          senderId: me.id,
          recipientId: { in: userIds }
        },
        select: { recipientId: true },
        distinct: ["recipientId"]
      }),
      prisma.message.findMany({
        where: {
          recipientId: me.id,
          senderId: { in: userIds }
        },
        select: { senderId: true },
        distinct: ["senderId"]
      })
    ]);

    const chattedSet = new Set<string>();
    for (const m of sentMessages) chattedSet.add(m.recipientId);
    for (const m of receivedMessages) chattedSet.add(m.senderId);

    const friendshipMap = new Map<string, { id: string; status: string; isSender: boolean }>();
    for (const f of friendships) {
      const otherId = f.senderId === me.id ? f.receiverId : f.senderId;
      friendshipMap.set(otherId, {
        id: f.id,
        status: f.status,
        isSender: f.senderId === me.id
      });
    }

    const users = matchedUsers.map(({ bot, ...u }) => {
      const f = friendshipMap.get(u.id);
      let friendshipStatus: "NONE" | "FRIENDS" | "PENDING_SENT" | "PENDING_RECEIVED" = "NONE";
      if (f) {
        if (f.status === "ACCEPTED") {
          friendshipStatus = "FRIENDS";
        } else if (f.status === "PENDING") {
          friendshipStatus = f.isSender ? "PENDING_SENT" : "PENDING_RECEIVED";
        }
      }

      return {
        ...u,
        ...(u.isBot && { botDescription: bot?.description ?? null, botCommands: bot?.commands ?? [] }),
        isOnline: isUserOnline(u.id),
        hasChatted: chattedSet.has(u.id),
        friendshipStatus,
        friendshipId: f?.id ?? null
      };
    });

    return res.json({ users });
  });

  // ── SEND FRIEND REQUEST ──
  const requestSchema = z.object({
    targetUserId: z.string().optional(),
    query: z.string().optional()
  });

  router.post("/request", authRequired, async (req, res) => {
    const me = req.user!;
    const parsed = requestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Noto'g'ri so'rov ma'lumotlari." });
    }

    const { targetUserId, query } = parsed.data;

    let targetUser = null;
    if (targetUserId) {
      targetUser = await prisma.user.findUnique({
        where: { id: targetUserId, isEmailVerified: true },
        select: { id: true, displayName: true, username: true, email: true, avatarUrl: true, isBot: true }
      });
    } else if (query && query.trim()) {
      const q = query.trim().replace(/^@/, "");
      targetUser = await prisma.user.findFirst({
        where: {
          isEmailVerified: true,
          OR: [
            { username: { equals: q, mode: "insensitive" } },
            { email: { equals: q, mode: "insensitive" } }
          ]
        },
        select: { id: true, displayName: true, username: true, email: true, avatarUrl: true, isBot: true }
      });
    }

    if (!targetUser || targetUser.isBot) {
      return res.status(404).json({ message: "Foydalanuvchi topilmadi." });
    }

    if (targetUser.id === me.id) {
      return res.status(400).json({ message: "O'zingizga do'stlik so'rovi yubora olmaysiz." });
    }

    // Fetch sender profile info
    const senderUser = await prisma.user.findUnique({
      where: { id: me.id },
      select: { id: true, displayName: true, username: true, email: true, avatarUrl: true }
    });

    // Check existing friendship
    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { senderId: me.id, receiverId: targetUser.id },
          { senderId: targetUser.id, receiverId: me.id }
        ]
      }
    });

    if (existing) {
      if (existing.status === "ACCEPTED") {
        return res.status(400).json({ message: "Bu foydalanuvchi allaqachon sizning do'stingiz." });
      }

      if (existing.status === "PENDING") {
        if (existing.senderId === me.id) {
          return res.status(400).json({ message: "Do'stlik so'rovi allaqachon yuborilgan." });
        } else {
          // The other user already sent a request to me! Automatically accept it!
          const updated = await prisma.friendship.update({
            where: { id: existing.id },
            data: { status: "ACCEPTED" }
          });

          // Notify both
          io.to(`user:${me.id}`).emit("friend:request_accepted", {
            friendshipId: updated.id,
            user: targetUser
          });
          io.to(`user:${targetUser.id}`).emit("friend:request_accepted", {
            friendshipId: updated.id,
            user: senderUser
          });

          return res.json({
            ok: true,
            status: "ACCEPTED",
            message: "Do'stlik so'rovi qabul qilindi!",
            friendshipId: updated.id
          });
        }
      }

      // If DECLINED, recreate/update to PENDING
      const updated = await prisma.friendship.update({
        where: { id: existing.id },
        data: {
          senderId: me.id,
          receiverId: targetUser.id,
          status: "PENDING"
        }
      });

      io.to(`user:${targetUser.id}`).emit("friend:request_received", {
        id: updated.id,
        createdAt: updated.createdAt,
        user: {
          ...senderUser,
          isOnline: true
        }
      });

      return res.json({
        ok: true,
        status: "PENDING_SENT",
        message: "Do'stlik so'rovi yuborildi!",
        friendshipId: updated.id
      });
    }

    // Create new friendship request
    const created = await prisma.friendship.create({
      data: {
        senderId: me.id,
        receiverId: targetUser.id,
        status: "PENDING"
      }
    });

    io.to(`user:${targetUser.id}`).emit("friend:request_received", {
      id: created.id,
      createdAt: created.createdAt,
      user: {
        ...senderUser,
        isOnline: true
      }
    });

    return res.json({
      ok: true,
      status: "PENDING_SENT",
      message: "Do'stlik so'rovi yuborildi!",
      friendshipId: created.id
    });
  });

  // ── ACCEPT FRIEND REQUEST ──
  router.post("/accept/:id", authRequired, async (req, res) => {
    const me = req.user!;
    const id = String(req.params.id);

    const friendship = await prisma.friendship.findUnique({
      where: { id },
      include: {
        sender: {
          select: { id: true, displayName: true, username: true, email: true, avatarUrl: true }
        }
      }
    });

    if (!friendship) {
      return res.status(404).json({ message: "Do'stlik so'rovi topilmadi." });
    }

    if (friendship.receiverId !== me.id) {
      return res.status(403).json({ message: "Siz bu so'rovni qabul qila olmaysiz." });
    }

    if (friendship.status === "ACCEPTED") {
      return res.json({ ok: true, message: "Allaqachon qabul qilingan." });
    }

    const updated = await prisma.friendship.update({
      where: { id },
      data: { status: "ACCEPTED" }
    });

    const receiverUser = await prisma.user.findUnique({
      where: { id: me.id },
      select: { id: true, displayName: true, username: true, email: true, avatarUrl: true }
    });

    // Notify sender & receiver
    io.to(`user:${friendship.senderId}`).emit("friend:request_accepted", {
      friendshipId: updated.id,
      user: receiverUser
    });

    io.to(`user:${me.id}`).emit("friend:request_accepted", {
      friendshipId: updated.id,
      user: friendship.sender
    });

    return res.json({
      ok: true,
      message: "Do'stlik so'rovi qabul qilindi!"
    });
  });

  // ── DECLINE FRIEND REQUEST ──
  router.post("/decline/:id", authRequired, async (req, res) => {
    const me = req.user!;
    const id = String(req.params.id);

    const friendship = await prisma.friendship.findUnique({
      where: { id }
    });

    if (!friendship) {
      return res.status(404).json({ message: "So'rov topilmadi." });
    }

    if (friendship.receiverId !== me.id && friendship.senderId !== me.id) {
      return res.status(403).json({ message: "Ruxsat berilmagan." });
    }

    await prisma.friendship.delete({
      where: { id }
    });

    const otherId = friendship.senderId === me.id ? friendship.receiverId : friendship.senderId;
    io.to(`user:${otherId}`).emit("friend:request_removed", { friendshipId: id });
    io.to(`user:${me.id}`).emit("friend:request_removed", { friendshipId: id });

    return res.json({ ok: true, message: "So'rov o'chirildi." });
  });

  // ── CANCEL PENDING REQUEST ──
  router.post("/cancel/:id", authRequired, async (req, res) => {
    const me = req.user!;
    const id = String(req.params.id);

    const friendship = await prisma.friendship.findUnique({
      where: { id }
    });

    if (!friendship) {
      return res.status(404).json({ message: "So'rov topilmadi." });
    }

    if (friendship.senderId !== me.id) {
      return res.status(403).json({ message: "Faqat o'zingiz yuborgan so'rovni bekor qila olasiz." });
    }

    await prisma.friendship.delete({
      where: { id }
    });

    io.to(`user:${friendship.receiverId}`).emit("friend:request_removed", { friendshipId: id });
    io.to(`user:${me.id}`).emit("friend:request_removed", { friendshipId: id });

    return res.json({ ok: true, message: "So'rov bekor qilindi." });
  });

  return router;
}

// ── PERMISSION HELPER ──
export async function canMessageUser(senderId: string, recipientId: string): Promise<boolean> {
  if (senderId === recipientId) return true; // Saved Messages (self-chat)

  const withBot = await botChatAllowed(senderId, recipientId);
  if (withBot !== null) return withBot;

  // 1. Check if they have ever exchanged messages
  const existingMessage = await prisma.message.findFirst({
    where: {
      OR: [
        { senderId, recipientId },
        { senderId: recipientId, recipientId: senderId }
      ]
    },
    select: { id: true }
  });
  if (existingMessage) return true;

  // 2. Check if they have an ACCEPTED friendship
  const friendship = await prisma.friendship.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { senderId, receiverId: recipientId },
        { senderId: recipientId, receiverId: senderId }
      ]
    },
    select: { id: true }
  });

  return Boolean(friendship);
}
