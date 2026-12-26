import { GroupRole, MessageType, type Prisma } from "@prisma/client";
import type { Server } from "socket.io";
import { isMuted } from "./botFormat.js";
import { notifyBotMemberships, notifyGroupChange } from "./bots.js";
import { prisma } from "./prisma.js";

/** A group the way the apps get it. */
export const groupInclude = {
  members: {
    include: {
      user: {
        select: {
          id: true,
          email: true,
          displayName: true,
          username: true,
          lastSeenAt: true,
          avatarUrl: true,
          isBot: true,
          // Members see its commands and how much of the chat it reads.
          bot: { select: { commands: true, readAllSince: true } }
        }
      }
    }
  },
  _count: { select: { members: true } }
} satisfies Prisma.GroupInclude;

/** What the apps need besides the message itself. */
export const groupMessageExtras = {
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
  }
} satisfies Prisma.GroupMessageInclude;

const rooms = (userIds: string[]) => userIds.map((id) => `user:${id}`);

/** Sends the group's current state to its members. */
export async function announceGroup(io: Server, groupId: string) {
  const group = await prisma.group.findUnique({ where: { id: groupId }, include: groupInclude });
  if (group?.members.length) {
    io.to(rooms(group.members.map((m) => m.userId))).emit("group:updated", group);
  }
  return group;
}

/** Why this person can't write in the group now, or null when they can. Ask before every new or edited message. */
export async function whyCannotWrite(groupId: string, userId: string): Promise<string | null> {
  const member = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });
  if (!member) return "Siz bu guruhda emassiz.";
  return isMuted(member) ? "Bu guruhda yozishingiz cheklangan." : null;
}

/** Stops a plain member from writing until the given time; null lets them write again. */
export async function setMuted(io: Server, groupId: string, userId: string, mutedUntil: Date | null) {
  const changed = await prisma.groupMember.updateMany({
    where: { groupId, userId, role: GroupRole.MEMBER },
    data: { mutedUntil }
  });
  return changed.count > 0 ? announceGroup(io, groupId) : null;
}

/** Takes someone out of a group, on their own wish or the actor's, and tells everyone. */
export async function removeFromGroup(io: Server, groupId: string, userId: string, actorId: string) {
  const [actor, target, membership] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: actorId } }),
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } })
  ]);
  const removed = await prisma.groupMember.deleteMany({ where: { groupId, userId } });

  // A second request for the same person changes nothing more.
  if (removed.count > 0 && membership) {
    const message = await prisma.groupMessage.create({
      data: {
        groupId,
        senderId: actorId,
        type: MessageType.TEXT,
        text:
          userId === actorId
            ? `${target.displayName} guruhdan chiqdi`
            : `${actor.displayName} ${target.displayName}ni guruhdan chiqardi`,
        isService: true
      },
      include: groupMessageExtras
    });
    const group = await prisma.group.update({ where: { id: groupId }, data: { updatedAt: new Date() } });
    const members = await prisma.groupMember.findMany({ where: { groupId }, select: { userId: true } });
    if (members.length) io.to(rooms(members.map((m) => m.userId))).emit("group:message:new", message);
    void notifyBotMemberships(group, actorId, [{ userId, from: membership.role, to: null }]).then(() =>
      notifyGroupChange(message, { left: userId })
    );
  }

  const group = await announceGroup(io, groupId);
  io.to(`user:${userId}`).emit("group:removed", { groupId });
  return group;
}
