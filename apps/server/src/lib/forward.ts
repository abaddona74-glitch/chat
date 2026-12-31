import type { GroupMessage, Message } from "@prisma/client";
import type { Server } from "socket.io";
import { notifyBot, notifyGroupBots } from "./bots.js";
import { groupMessageExtras } from "./groups.js";
import { isUserOnline } from "./presence.js";
import { sendDirect } from "./telegram/bridge.js";
import { prisma } from "./prisma.js";
import { buildPushPreview, sendPushToUser } from "./push.js";

type Original = Message | GroupMessage;
export type ForwardTarget = { recipientId: string } | { groupId: string };

/** The chosen messages this person can really see, from direct chats and from groups, oldest first. */
export async function findForwardable(userId: string, ids: string[]): Promise<Original[]> {
  const [direct, inGroups] = await Promise.all([
    prisma.message.findMany({
      where: {
        id: { in: ids },
        OR: [
          { senderId: userId, deletedForSender: false },
          { recipientId: userId, deletedForRecipient: false }
        ]
      }
    }),
    prisma.groupMessage.findMany({
      where: { id: { in: ids }, isService: false, group: { members: { some: { userId } } } }
    })
  ]);
  return [...direct, ...inGroups].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

const copyOf = (m: Original) => ({
  type: m.type,
  text: m.text ? `⤳ ${m.text.replace(/^⤳ /, "")}` : m.text,
  fileUrl: m.fileUrl,
  thumbUrl: m.thumbUrl,
  fileName: m.fileName,
  fileMime: m.fileMime,
  fileSize: m.fileSize,
  latitude: m.latitude,
  longitude: m.longitude,
  durationSec: m.durationSec
});

/** Puts copies of the messages in another chat, or tells why it can't. An offline person gets one notification, not one for each. */
export async function forwardMessages(io: Server, senderId: string, originals: Original[], to: ForwardTarget) {
  const sender = await prisma.user.findUnique({
    where: { id: senderId },
    select: { displayName: true, avatarUrl: true }
  });
  const more = originals.length > 1 ? ` (+${originals.length - 1})` : "";

  if ("recipientId" in to) {
    const sent: Message[] = [];
    for (const original of originals) {
      const copy = { senderId, recipientId: to.recipientId, ...copyOf(original) };
      const result = await sendDirect(io, copy, (link) => prisma.message.create({ data: { ...copy, ...link } }));
      if ("refusal" in result) {
        const part = sent.length > 0 ? ` (${originals.length} tadan ${sent.length} tasi yuborildi)` : "";
        return { refusal: result.refusal + part };
      }
      const { message } = result;
      sent.push(message);
      io.to([`user:${senderId}`, `user:${to.recipientId}`]).emit("message:new", message);
      await notifyBot(message);
    }
    if (to.recipientId !== senderId && !isUserOnline(to.recipientId)) {
      await sendPushToUser(to.recipientId, {
        title: sender?.displayName ?? "Yangi xabar",
        body: buildPushPreview(sent[0]) + more,
        avatarUrl: sender?.avatarUrl,
        data: { kind: "message", senderId, messageId: sent[0].id }
      });
    }
    return { sent };
  }

  const { groupId } = to;
  const group = await prisma.group.update({
    where: { id: groupId },
    data: { updatedAt: new Date() },
    select: { name: true, avatarUrl: true, members: { select: { userId: true } } }
  });
  const memberIds = group.members.map((m) => m.userId);
  const sent: GroupMessage[] = [];
  for (const original of originals) {
    const message = await prisma.groupMessage.create({
      data: { senderId, groupId, ...copyOf(original) },
      include: groupMessageExtras
    });
    sent.push(message);
    io.to(memberIds.map((id) => `user:${id}`)).emit("group:message:new", { ...message, seenBy: [] });
    void notifyGroupBots(message);
  }
  for (const memberId of memberIds) {
    if (memberId === senderId || isUserOnline(memberId)) continue;
    await sendPushToUser(memberId, {
      title: group.name,
      body: buildPushPreview(sent[0], sender?.displayName) + more,
      avatarUrl: group.avatarUrl,
      data: { kind: "group-message", groupId, senderId, messageId: sent[0].id }
    });
  }
  return { sent };
}
