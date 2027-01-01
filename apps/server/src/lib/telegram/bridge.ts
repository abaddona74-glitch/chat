import { MessageType, Prisma, type TelegramContact } from "@prisma/client";
import type { HistoryReadUpdate, Message as TelegramText, TelegramClient } from "@mtcute/node";
import type { Server } from "socket.io";
import { isUserOnline } from "../presence.js";
import { prisma } from "../prisma.js";
import { buildPushPreview, sendPushToUser } from "../push.js";
import { waitFor } from "../rateBucket.js";
import { clients, explain, inputPeer } from "./clients.js";
import { removeFile, saveFile } from "./files.js";

const SEND_TIMEOUT_MS = 20_000;
/** What came while the server was off; older than that stays only in Telegram. */
const MAX_MISSED = 500;

/** For calls that take no abort signal: a lost connection must not hold up the chat. */
const withTimeout = <T>(work: Promise<T>): Promise<T> =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Telegram timeout")), SEND_TIMEOUT_MS).unref())]);

const UNLINKED = "Bu suhbat Telegram'dan uzilgan. Sozlamalar → Xavfsizlik bo'limida qayta ulang.";
const TEXT_ONLY = "Telegram'ga hozircha faqat matn yuboriladi.";
export const NOT_IN_TELEGRAM = "Telegram suhbatida bu amal hali ishlamaydi.";

/** For queries: accounts of this app, without the people from Telegram. */
export const notTelegram = { telegramContact: { is: null } } satisfies Prisma.UserWhereInput;

const findContact = (userId: string) => prisma.telegramContact.findUnique({ where: { userId } });

export async function isTelegramPerson(...userIds: string[]): Promise<boolean> {
  return (await prisma.telegramContact.count({ where: { userId: { in: userIds } } })) > 0;
}

const whyNot = (contact: TelegramContact, senderId: string) =>
  contact.ownerId === senderId && contact.active && clients.has(senderId) ? null : UNLINKED;

/** Why the person can't be written to in Telegram, null when they can; undefined when they are not from Telegram. */
export async function whyCannotTelegram(senderId: string, recipientId: string): Promise<string | null | undefined> {
  const contact = await findContact(recipientId);
  return contact ? whyNot(contact, senderId) : undefined;
}

// ── One thing at a time in a chat ──

const queues = new Map<string, Promise<unknown>>();

/** Otherwise "read" could come before the message it is about has been saved. */
function inTurn<T>(contactId: string, work: () => Promise<T>): Promise<T> {
  const result = (queues.get(contactId) ?? Promise.resolve()).then(work);
  const settled = result.catch(() => undefined).then(() => {
    if (queues.get(contactId) === settled) queues.delete(contactId);
  });
  queues.set(contactId, settled);
  return result;
}

const noteNewest = (contactId: string, telegramId: number) =>
  prisma.telegramContact.updateMany({
    where: { userId: contactId, lastMessageId: { lt: telegramId } },
    data: { lastMessageId: telegramId }
  });

// ── From here to Telegram ──

type Outgoing = { senderId: string; recipientId: string; type: MessageType; text?: string | null; replyToId?: string | null };
type Link = { telegram?: { create: { contactId: string; telegramId: number } } };
type Sent<T> = { refusal: string } | { message: T; viaTelegram: boolean };

/**
 * Saves a direct message with `save`. When the recipient is from Telegram it is sent there first, so a
 * message that did not go through is never shown as sent. `save` puts what it is given into the new row.
 */
export async function sendDirect<T>(io: Server, message: Outgoing, save: (link: Link) => Promise<T>): Promise<Sent<T>> {
  const contact = await findContact(message.recipientId);
  if (!contact) return { message: await save({}), viaTelegram: false };
  const refusal = whyNot(contact, message.senderId);
  if (refusal) return { refusal };
  const { text } = message;
  if (message.type !== MessageType.TEXT || !text) return { refusal: TEXT_ONLY };
  if (waitFor(`telegram:${message.senderId}`, 1, 10) > 0) {
    return { refusal: "Telegram'ga juda tez yozyapsiz. Bir necha soniya kuting." };
  }

  return inTurn(contact.userId, async () => {
    const client = clients.get(message.senderId);
    if (!client) return { refusal: UNLINKED };
    const answered = message.replyToId
      ? await prisma.telegramMessage.findFirst({ where: { messageId: message.replyToId, contactId: contact.userId } })
      : null;
    const abortSignal = AbortSignal.timeout(SEND_TIMEOUT_MS);
    let telegramId: number;
    try {
      const sent = await client.sendText(inputPeer(contact), text, { abortSignal, ...(answered && { replyTo: answered.telegramId }) });
      telegramId = sent.id;
    } catch (error) {
      client.onError.emit(error as Error);
      if (!abortSignal.aborted) return { refusal: explain(error) };
      // It may still have arrived: then it is found in Telegram's history and shown.
      void fetchMissed(io, client, contact.userId).catch(() => undefined);
      return { refusal: "Telegram javob bermadi. Qayta yuborishdan oldin xabar yetib borganini tekshiring." };
    }
    const saved = await save({ telegram: { create: { contactId: contact.userId, telegramId } } });
    await noteNewest(contact.userId, telegramId);
    return { message: saved, viaTelegram: true };
  });
}

/**
 * Deletes the owner's own messages in Telegram for both sides. Done before they are deleted here, so
 * nothing looks gone while the other side still has it. Returns why it failed; null also when none are from Telegram.
 */
export async function deleteInTelegram(ownerId: string, messageIds: string[]): Promise<string | null> {
  const links = await prisma.telegramMessage.findMany({
    where: { messageId: { in: messageIds }, message: { senderId: ownerId } },
    include: { contact: true }
  });
  const contacts = new Map(links.map(({ contact }) => [contact.userId, contact]));
  for (const contact of contacts.values()) {
    const refusal = whyNot(contact, ownerId);
    if (refusal) return refusal;
  }
  for (const contact of contacts.values()) {
    const ids = links.filter((link) => link.contactId === contact.userId).map((link) => link.telegramId);
    const refusal = await inTurn(contact.userId, async () => {
      const client = clients.get(ownerId);
      if (!client) return UNLINKED;
      try {
        await withTimeout(client.deleteMessagesById(inputPeer(contact), ids, { revoke: true }));
        return null;
      } catch (error) {
        client.onError.emit(error as Error);
        return explain(error);
      }
    });
    if (refusal) return refusal;
  }
  return null;
}

/** The owner has read the person's messages here, so they are read in Telegram too. */
export async function readInTelegram(ownerId: string, senderId: string) {
  const client = clients.get(ownerId);
  if (!client) return;
  try {
    const contact = await prisma.telegramContact.findFirst({ where: { userId: senderId, ownerId, active: true } });
    if (!contact) return;
    const newest = await prisma.telegramMessage.findFirst({
      where: { contactId: senderId, message: { senderId, readAt: { not: null } } },
      orderBy: { telegramId: "desc" }
    });
    if (newest) await client.readHistory(inputPeer(contact), { maxId: newest.telegramId });
  } catch (error) {
    client.onError.emit(error as Error);
  }
}

// ── From Telegram to here ──

const MEDIA: Record<string, string> = {
  photo: "Rasm",
  video: "Video",
  voice: "Ovozli xabar",
  audio: "Audio",
  document: "Fayl",
  sticker: "Stiker",
  location: "Joylashuv",
  live_location: "Joylashuv",
  contact: "Kontakt",
  poll: "So'rovnoma"
};

const ELSEWHERE = ": Telegram'da oching]";

/** Stands for what isn't here: a file that is still coming or stays in Telegram. */
function textOf({ text, media }: TelegramText): string {
  if (!media || media.type === "webpage") return text;
  return [`[${MEDIA[media.type] ?? "Xabar"}${ELSEWHERE}`, text].filter(Boolean).join("\n");
}

/** Puts the file in the place of the text that stands for it. Outside the queue of the chat, as it can take minutes. */
function fetchFile(io: Server, client: TelegramClient, { ownerId, userId }: TelegramContact, source: TelegramText, id: string) {
  const { media } = source;
  if (!media) return;
  const waiting = { id, type: MessageType.TEXT };
  void inTurn(`files:${userId}`, async () => {
    // Deleted or fetched in the meantime.
    if ((await prisma.message.count({ where: waiting })) === 0) return;
    const file = await saveFile(client, media);
    if (!file) return;
    const change = { ...file, text: source.text || null };
    const { count } = await prisma.message.updateMany({ where: waiting, data: change });
    if (count === 0) return void (await removeFile(file));
    io.to(`user:${ownerId}`).emit("message:file", { id, chatId: userId, ...change });
  }).catch((error) => console.error("[Telegram] Fayl olinmadi:", error));
}

/** Tries again what did not come: the server was stopped, the connection broke, or files did not come over yet. */
export async function fetchFiles(io: Server, client: TelegramClient, contactId: string) {
  const contact = await findContact(contactId);
  if (!contact?.active) return;
  const waiting = await prisma.telegramMessage.findMany({
    where: {
      contactId,
      message: {
        type: MessageType.TEXT,
        OR: ["photo", "video", "voice", "audio", "document", "sticker"].map((kind) => ({ text: { startsWith: `[${MEDIA[kind]}${ELSEWHERE}` } }))
      }
    },
    orderBy: { telegramId: "desc" },
    take: 100,
    include: { message: { select: { text: true } } }
  });
  if (waiting.length === 0) return;
  const sources = await withTimeout(client.getMessages(inputPeer(contact), waiting.map((w) => w.telegramId)));
  for (const source of sources) {
    const link = waiting.find((w) => w.telegramId === source?.id);
    // With another Telegram account the same number can belong to another message.
    if (!source || !link || BigInt(source.chat.id) !== contact.telegramId || textOf(source) !== link.message.text) continue;
    fetchFile(io, client, contact, source, link.messageId);
  }
}

/** Telegram's time has whole seconds only; its growing numbers keep the order within one. */
const timeOf = ({ date, id }: TelegramText) => new Date(date.getTime() + (id % 1000));

const replySelect = {
  select: { id: true, senderId: true, text: true, type: true, fileName: true, fileUrl: true, thumbUrl: true }
} as const;

/** Saves a message from Telegram, also one the owner wrote on the phone. */
async function receive(io: Server, client: TelegramClient, contact: TelegramContact, source: TelegramText, { isRead = false, quiet = false } = {}) {
  const text = source.isService ? "" : textOf(source);
  if (text) {
    const { ownerId, userId } = contact;
    const [senderId, recipientId] = source.isOutgoing ? [ownerId, userId] : [userId, ownerId];
    const answeredId = source.replyToMessage?.id;
    const answered = answeredId
      ? await prisma.telegramMessage.findUnique({ where: { contactId_telegramId: { contactId: userId, telegramId: answeredId } } })
      : null;
    // A live message goes after everything already on screen, even when the two clocks differ a little.
    const createdAt = Date.now() - source.date.getTime() < 60_000 ? new Date() : timeOf(source);
    try {
      const message = await prisma.message.create({
        data: {
          senderId,
          recipientId,
          text,
          createdAt,
          replyToId: answered?.messageId,
          readAt: isRead ? new Date() : null,
          telegram: { create: { contactId: userId, telegramId: source.id } }
        },
        include: { replyTo: replySelect }
      });
      io.to(`user:${ownerId}`).emit("message:new", message);
      fetchFile(io, client, contact, source, message.id);
      if (!source.isOutgoing && !isRead && !quiet && !isUserOnline(ownerId)) {
        const sender = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true, avatarUrl: true } });
        await sendPushToUser(ownerId, {
          title: sender?.displayName ?? "Telegram",
          body: buildPushPreview({ ...message, text: text.replace(/^\[([^\]:]+): Telegram'da oching\]/, "$1") }),
          avatarUrl: sender?.avatarUrl,
          data: { kind: "message", senderId, messageId: message.id }
        }).catch((error) => console.error("[Telegram] Push yuborilmadi:", error));
      }
    } catch (error) {
      // Already here: sent from this app, or fetched a moment ago.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }
  await noteNewest(contact.userId, source.id);
}

/** Marks everything up to `maxId` as read: by the person when `byThem`, otherwise by the owner on another device. */
async function markRead(io: Server, { ownerId, userId }: TelegramContact, maxId: number, byThem: boolean) {
  const [senderId, recipientId] = byThem ? [ownerId, userId] : [userId, ownerId];
  const readAt = new Date();
  const { count } = await prisma.message.updateMany({
    where: { senderId, recipientId, readAt: null, telegram: { is: { telegramId: { lte: maxId } } } },
    data: { readAt }
  });
  if (count === 0) return;
  const read = { readByUserId: recipientId, readAt: readAt.toISOString() };
  if (byThem) return void io.to(`user:${ownerId}`).emit("message:read", read);
  // The app clears the whole badge on this event, so it waits until nothing is unread.
  const left = await prisma.message.count({ where: { senderId, recipientId, readAt: null } });
  if (left === 0) io.to(`user:${ownerId}`).emit("message:read", { ...read, fromSenderId: userId });
}

/** Brings over what was written and read while nobody was listening. */
export async function fetchMissed(io: Server, client: TelegramClient, contactId: string) {
  await inTurn(contactId, async () => {
    const contact = await findContact(contactId);
    if (!contact?.active) return;
    const peer = inputPeer(contact);
    const [dialog] = await client.getPeerDialogs(peer);
    if (!dialog) return;
    if ((dialog.lastMessage?.id ?? 0) > contact.lastMessageId) {
      const missed: TelegramText[] = [];
      for await (const message of client.iterHistory(peer, { minId: contact.lastMessageId, limit: MAX_MISSED })) missed.push(message);
      for (const [i, message] of missed.reverse().entries()) {
        const isRead = !message.isOutgoing && message.id <= dialog.lastReadIngoing;
        // One notification for all of them.
        await receive(io, client, contact, message, { isRead, quiet: i < missed.length - 1 });
      }
    }
    await markRead(io, contact, dialog.lastReadOutgoing, true);
    await markRead(io, contact, dialog.lastReadIngoing, false);
  });
}

/** Starts passing on what happens in the chosen chats. All other chats are ignored and never saved. */
export function listen(io: Server, ownerId: string, client: TelegramClient) {
  const about = (telegramId: number, work: (contact: TelegramContact) => Promise<void>) =>
    void (async () => {
      const contact = await prisma.telegramContact.findUnique({
        where: { ownerId_telegramId: { ownerId, telegramId: BigInt(telegramId) } }
      });
      if (contact?.active) await inTurn(contact.userId, () => work(contact));
    })().catch((error) => console.error("[Telegram] Xabar qabul qilinmadi:", error));

  client.onNewMessage.add((message) => {
    if (message.chat.type === "user") about(message.chat.id, (contact) => receive(io, client, contact, message));
  });
  client.onHistoryRead.add((update: HistoryReadUpdate) => {
    // Groups and channels have ids below zero.
    if (update.chatId > 0) about(update.chatId, (contact) => markRead(io, contact, update.maxReadId, update.isOutbox));
  });
}
