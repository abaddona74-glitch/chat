import { MessageType } from "@prisma/client";
import { Server } from "socket.io";
import { prisma } from "./prisma.js";
import { isUserOnline } from "./presence.js";
import { pushEventWithNames } from "./monitor.js";
import { buildPushPreview, sendPushToUser } from "./push.js";
import { whyCannotWrite } from "./groups.js";
import { notifyBot, notifyGroupBots } from "./bots.js";
import { whyCannotMessage } from "../routes/friends.js";
import { sendDirect } from "./telegram/bridge.js";

let schedulerInterval: NodeJS.Timeout | null = null;
let isProcessing = false;

export function startMessageScheduler(io: Server) {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
  }

  console.info("[Scheduler] Server-side message scheduler started (1s interval)");

  schedulerInterval = setInterval(async () => {
    if (isProcessing) return;
    isProcessing = true;

    try {
      const now = new Date();
      const dueMessages = await prisma.scheduledMessage.findMany({
        where: {
          status: "PENDING",
          sendAt: { lte: now }
        },
        take: 30,
        orderBy: { sendAt: "asc" }
      });

      if (dueMessages.length === 0) {
        isProcessing = false;
        return;
      }

      for (const item of dueMessages) {
        // Atomically claim the message
        const claimed = await prisma.scheduledMessage.updateMany({
          where: { id: item.id, status: "PENDING" },
          data: { status: "PROCESSING" }
        });
        if (claimed.count === 0) continue;

        try {
          if (item.groupId) {
            // The sender may have been removed or muted since the message was scheduled.
            const refusal = await whyCannotWrite(item.groupId, item.senderId);
            if (refusal) {
              await prisma.scheduledMessage.update({
                where: { id: item.id },
                data: { status: "FAILED", error: refusal }
              });
              continue;
            }

            // Group message
            const message = await prisma.groupMessage.create({
              data: {
                groupId: item.groupId,
                senderId: item.senderId,
                type: item.type,
                text: item.text,
                fileUrl: item.fileUrl,
                thumbUrl: item.thumbUrl,
                fileName: item.fileName,
                fileMime: item.fileMime,
                fileSize: item.fileSize,
                latitude: item.latitude,
                longitude: item.longitude,
                durationSec: item.durationSec,
                replyToId: item.replyToId,
              },
              include: {
                replyTo: {
                  select: {
                    id: true,
                    senderId: true,
                    text: true,
                    type: true,
                    fileName: true,
                    fileUrl: true,
                    thumbUrl: true
                  }
                },
                sender: {
                  select: { id: true, email: true, displayName: true }
                },
                seenBy: {
                  include: {
                    user: {
                      select: { id: true, displayName: true, username: true, avatarUrl: true }
                    }
                  },
                  orderBy: { seenAt: "asc" }
                }
              }
            });

            await prisma.group.update({
              where: { id: item.groupId },
              data: { updatedAt: new Date() }
            }).catch(() => undefined);

            const members = await prisma.groupMember.findMany({
              where: { groupId: item.groupId },
              select: { userId: true }
            });
            const group = await prisma.group.findUnique({
              where: { id: item.groupId },
              select: { name: true, avatarUrl: true },
            });

            for (const m of members) {
              io.to(`user:${m.userId}`).emit("group:message:new", message);
              if (m.userId !== item.senderId && !isUserOnline(m.userId)) {
                await sendPushToUser(m.userId, {
                  title: group?.name ?? "Guruh",
                  body: buildPushPreview(message, message.sender?.displayName),
                  avatarUrl: group?.avatarUrl,
                  data: {
                    kind: "group-message",
                    groupId: item.groupId,
                    senderId: item.senderId,
                    messageId: message.id,
                  },
                }).catch(() => undefined);
              }
            }

            void notifyGroupBots(message);
            void pushEventWithNames("group_message", {
              fromUserId: item.senderId,
              groupId: item.groupId,
              groupName: group?.name ?? null,
              messageType: item.type,
              preview: item.type === MessageType.TEXT ? String(item.text ?? "").slice(0, 80) : null
            });

            await prisma.scheduledMessage.update({
              where: { id: item.id },
              data: { status: "SENT", sentAt: new Date() }
            });

            io.to(`user:${item.senderId}`).emit("scheduled:sent", {
              id: item.id,
              messageId: message.id,
              chatMode: "group",
              targetId: item.groupId
            });
          } else if (item.recipientId) {
            // Direct message
            const recipient = await prisma.user.findFirst({
              where: { id: item.recipientId, isEmailVerified: true },
              select: { id: true }
            });

            if (!recipient) {
              await prisma.scheduledMessage.update({
                where: { id: item.id },
                data: { status: "FAILED", error: "Qabul qiluvchi topilmadi" }
              });
              continue;
            }

            // Since the message was scheduled the bot may have been stopped or one of the two blocked.
            const refusal = await whyCannotMessage(item.senderId, item.recipientId);
            if (refusal) {
              await prisma.scheduledMessage.update({
                where: { id: item.id },
                data: { status: "FAILED", error: refusal.message }
              });
              continue;
            }

            const { senderId, recipientId, type, text, replyToId } = item;
            const sent = await sendDirect(io, { senderId, recipientId, type, text, replyToId }, (link) => prisma.message.create({
              data: {
                ...link,
                senderId: item.senderId,
                recipientId,
                type: item.type,
                text: item.text,
                fileUrl: item.fileUrl,
                thumbUrl: item.thumbUrl,
                replyToId: item.replyToId,
                fileName: item.fileName,
                fileMime: item.fileMime,
                fileSize: item.fileSize,
                latitude: item.latitude,
                longitude: item.longitude,
                durationSec: item.durationSec
              },
              include: {
                replyTo: {
                  select: {
                    id: true,
                    senderId: true,
                    text: true,
                    type: true,
                    fileName: true,
                    fileUrl: true,
                    thumbUrl: true
                  }
                }
              }
            }));
            if ("refusal" in sent) {
              await prisma.scheduledMessage.update({
                where: { id: item.id },
                data: { status: "FAILED", error: sent.refusal }
              });
              continue;
            }
            const { message } = sent;

            io.to(`user:${item.senderId}`).emit("message:new", message);
            io.to(`user:${item.recipientId}`).emit("message:new", message);
            void notifyBot(message);

            if (!sent.viaTelegram) void pushEventWithNames("message", {
              fromUserId: item.senderId,
              toUserId: item.recipientId,
              messageType: item.type,
              preview: item.type === MessageType.TEXT ? String(item.text ?? "").slice(0, 80) : null
            });

            if (!isUserOnline(item.recipientId)) {
              const sender = await prisma.user.findUnique({
                where: { id: item.senderId },
                select: { displayName: true, avatarUrl: true },
              });
              await sendPushToUser(item.recipientId, {
                title: sender?.displayName ?? "Yangi xabar",
                body: buildPushPreview(message),
                avatarUrl: sender?.avatarUrl,
                data: {
                  kind: "message",
                  senderId: item.senderId,
                  messageId: message.id,
                },
              }).catch(() => undefined);
            }

            await prisma.scheduledMessage.update({
              where: { id: item.id },
              data: { status: "SENT", sentAt: new Date() }
            });

            io.to(`user:${item.senderId}`).emit("scheduled:sent", {
              id: item.id,
              messageId: message.id,
              chatMode: "user",
              targetId: item.recipientId
            });
          }
        } catch (msgErr: any) {
          console.error(`[Scheduler] Failed sending scheduled message ${item.id}:`, msgErr);
          await prisma.scheduledMessage.update({
            where: { id: item.id },
            data: { status: "FAILED", error: msgErr?.message || "Unknown error" }
          }).catch(() => undefined);
        }
      }
    } catch (err) {
      console.error("[Scheduler] Error in scheduler loop:", err);
    } finally {
      isProcessing = false;
    }
  }, 1000);
}
