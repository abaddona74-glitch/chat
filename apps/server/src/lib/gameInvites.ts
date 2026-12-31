import { GameAnswer, type Prisma } from "@prisma/client";
import type { Server } from "socket.io";
import { z } from "zod";
import { whyCannotMessage } from "../routes/friends.js";
import { notTelegram } from "./telegram/bridge.js";
import { groupMessageExtras, whyCannotWrite } from "./groups.js";
import { pushEventWithNames } from "./monitor.js";
import { isUserOnline } from "./presence.js";
import { prisma } from "./prisma.js";
import { buildPushPreview, sendPushToUser } from "./push.js";
import { waitFor } from "./rateBucket.js";

const INVITE_MS = 15 * 60_000;
/** An invite rings on the other side, so one person can send three at once and then two a minute. */
const PER_SECOND = 1 / 30;
const BURST = 3;

/** An invite with its answers, as the apps get it with a message. */
export const gameInviteSelect = {
  select: {
    id: true,
    game: true,
    steamAppId: true,
    slots: true,
    expiresAt: true,
    answers: { select: { userId: true, answer: true }, orderBy: { answeredAt: "asc" } }
  }
} satisfies Prisma.GameInviteDefaultArgs;

const game = z
  .string()
  .transform((name) => name.replace(/\s+/g, " ").trim())
  .pipe(z.string().min(1).max(80));

const inviteSchema = z
  .object({
    recipientId: z.string().min(1).optional(),
    groupId: z.string().min(1).optional(),
    game,
    // The desktop app sends 0 for a game that Steam doesn't start.
    steamAppId: z
      .number()
      .int()
      .min(0)
      .max(2_147_483_647)
      .nullish()
      .transform((id) => id || null),
    slots: z.number().int().min(2).max(20).nullish()
  })
  .refine((v) => Boolean(v.recipientId) !== Boolean(v.groupId));

const answerSchema = z.object({ inviteId: z.string().min(1), answer: z.nativeEnum(GameAnswer) });

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };
const refuse = (error: string) => ({ ok: false as const, error });

export async function sendGameInvite(io: Server, senderId: string, raw: unknown): Promise<Result<{ message: object }>> {
  const parsed = inviteSchema.safeParse(raw);
  if (!parsed.success) return refuse("Taklif formati noto'g'ri.");
  const { recipientId, groupId, game, steamAppId, slots } = parsed.data;

  if (recipientId) {
    if (recipientId === senderId) return refuse("O'zingizni o'yinga chaqirib bo'lmaydi.");
    const recipient = await prisma.user.findFirst({
      where: { id: recipientId, isEmailVerified: true, isBot: false, ...notTelegram },
      select: { id: true }
    });
    if (!recipient) return refuse("Qabul qiluvchi topilmadi.");
    const refusal = await whyCannotMessage(senderId, recipientId);
    if (refusal) {
      return refuse(refusal.code === "BLOCKED" ? refusal.message : "Faqat do'stlaringizni o'yinga chaqira olasiz.");
    }
  } else {
    const refusal = await whyCannotWrite(groupId!, senderId);
    if (refusal) return refuse(refusal);
  }

  const wait = waitFor(`game-invite:${senderId}`, PER_SECOND, BURST);
  if (wait > 0) return refuse(`Juda ko'p taklif yubordingiz. ${wait} soniyadan keyin urinib ko'ring.`);

  // Apps that don't know invites show this text as an ordinary message.
  const text = `${game} o'ynaymizmi?`;
  const invite = { game, steamAppId, expiresAt: new Date(Date.now() + INVITE_MS) };
  const sender = await prisma.user.findUniqueOrThrow({
    where: { id: senderId },
    select: { displayName: true, avatarUrl: true }
  });

  if (recipientId) {
    const message = await prisma.message.create({
      data: { senderId, recipientId, text, gameInvite: { create: invite } },
      include: { gameInvite: gameInviteSelect }
    });
    io.to([`user:${senderId}`, `user:${recipientId}`]).emit("message:new", message);
    void pushEventWithNames("message", {
      fromUserId: senderId,
      toUserId: recipientId,
      messageType: message.type,
      preview: text
    });
    if (!isUserOnline(recipientId)) {
      await sendPushToUser(recipientId, {
        title: sender.displayName,
        body: buildPushPreview(message),
        avatarUrl: sender.avatarUrl,
        data: { kind: "message", senderId, messageId: message.id }
      });
    }
    return { ok: true, message };
  }

  const created = await prisma.groupMessage.create({
    data: { senderId, groupId: groupId!, text, gameInvite: { create: { ...invite, slots } } },
    include: { ...groupMessageExtras, gameInvite: gameInviteSelect }
  });
  const message = { ...created, seenBy: [] };
  const group = await prisma.group.update({
    where: { id: groupId! },
    data: { updatedAt: new Date() },
    select: { name: true, avatarUrl: true, members: { select: { userId: true } } }
  });
  io.to(group.members.map((m) => `user:${m.userId}`)).emit("group:message:new", message);
  void pushEventWithNames("group_message", {
    fromUserId: senderId,
    groupId,
    groupName: group.name,
    messageType: message.type,
    preview: text
  });
  await Promise.all(
    group.members
      .filter((m) => m.userId !== senderId && !isUserOnline(m.userId))
      .map((m) =>
        sendPushToUser(m.userId, {
          title: group.name,
          body: buildPushPreview(message, sender.displayName),
          avatarUrl: group.avatarUrl,
          data: { kind: "group-message", groupId: groupId!, senderId, messageId: message.id }
        })
      )
  );
  return { ok: true, message };
}

/** Puts or changes someone's answer and shows it to everyone in the chat. */
export async function answerGameInvite(io: Server, userId: string, raw: unknown): Promise<Result<{ invite: object }>> {
  const parsed = answerSchema.safeParse(raw);
  if (!parsed.success) return refuse("Javob formati noto'g'ri.");
  const { inviteId, answer } = parsed.data;

  const found = await prisma.gameInvite.findFirst({
    where: {
      id: inviteId,
      OR: [
        { message: { recipientId: userId, deletedForRecipient: false } },
        { groupMessage: { senderId: { not: userId }, group: { members: { some: { userId } } } } }
      ]
    },
    select: {
      message: { select: { id: true, senderId: true, recipientId: true } },
      groupMessage: {
        select: { id: true, senderId: true, groupId: true, group: { select: { members: { select: { userId: true } } } } }
      }
    }
  });
  if (!found) return refuse("Taklif topilmadi.");

  const result = await prisma.$transaction(async (tx) => {
    // Two people may want the last place at the same moment: the second one waits here for the first.
    await tx.$queryRaw`SELECT 1 FROM "GameInvite" WHERE "id" = ${inviteId} FOR UPDATE`;
    const invite = await tx.gameInvite.findUnique({ where: { id: inviteId }, ...gameInviteSelect });
    if (!invite) return refuse("Taklif topilmadi.");
    if (invite.expiresAt.getTime() <= Date.now()) return refuse("Taklif muddati tugagan.");
    const others = invite.answers.filter((a) => a.userId !== userId && a.answer === GameAnswer.YES).length;
    if (answer === GameAnswer.YES && invite.slots && others + 1 >= invite.slots) return refuse("Jamoa to'lib bo'ldi.");
    const before = invite.answers.find((a) => a.userId === userId)?.answer;
    if (before === answer) return { ok: true as const, invite, changed: false };
    await tx.gameInviteAnswer.upsert({
      where: { inviteId_userId: { inviteId, userId } },
      create: { inviteId, userId, answer },
      update: { answer, answeredAt: new Date() }
    });
    const after = await tx.gameInvite.findUniqueOrThrow({ where: { id: inviteId }, ...gameInviteSelect });
    return { ok: true as const, invite: after, changed: true };
  });
  if (!result.ok) return result;
  const { invite, changed } = result;
  if (!changed) return { ok: true, invite };

  const message = (found.message ?? found.groupMessage)!;
  const group = found.groupMessage;
  const readers = group ? group.group.members.map((m) => m.userId) : [found.message!.senderId, found.message!.recipientId];
  io.to(readers.map((id) => `user:${id}`)).emit("game:invite:update", {
    messageId: message.id,
    groupId: group?.groupId ?? null,
    senderId: message.senderId,
    invite,
    answeredBy: userId,
    answer
  });

  if (answer !== GameAnswer.NO && !isUserOnline(message.senderId)) {
    const person = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { displayName: true, avatarUrl: true }
    });
    await sendPushToUser(message.senderId, {
      title: person.displayName,
      body: `${invite.game}: ${answer === GameAnswer.YES ? "ha, o'ynayman" : "keyinroq o'ynayman"}`,
      avatarUrl: person.avatarUrl,
      data: group
        ? { kind: "group-message", groupId: group.groupId, senderId: userId, messageId: message.id }
        : { kind: "message", senderId: userId, messageId: message.id }
    });
  }
  return { ok: true, invite };
}
