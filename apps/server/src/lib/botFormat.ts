import path from "node:path";
import { MessageType, type Prisma } from "@prisma/client";
import sharp from "sharp";
import { env } from "../config/env.js";

/** Messages and updates in the shape Telegram's Bot API gives them. */

const withPeople = { sender: true, recipient: true } satisfies Prisma.MessageInclude;
export const messageInclude = {
  ...withPeople,
  replyTo: { include: withPeople }
} satisfies Prisma.MessageInclude;

type PlainMessage = Prisma.MessageGetPayload<{ include: typeof withPeople }>;
export type FullMessage = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;
export type FullUpdate = Prisma.BotUpdateGetPayload<{
  include: { message: { include: typeof messageInclude } };
}>;
type Person = Pick<PlainMessage["sender"], "publicId" | "isBot" | "displayName" | "username">;

const uploadDir = path.resolve(process.cwd(), env.UPLOAD_DIR);

export const storedFile = (message: { fileUrl: string | null }) =>
  path.join(uploadDir, path.basename(message.fileUrl ?? ""));

export const person = (user: Person) => ({
  id: user.publicId,
  is_bot: user.isBot,
  first_name: user.displayName,
  ...(user.username && { username: user.username })
});

export const privateChat = (user: Person) => {
  const { is_bot: _, ...chat } = person(user);
  return { ...chat, type: "private" };
};

async function mediaOf(message: PlainMessage) {
  const file = {
    file_id: `m${message.publicId}`,
    file_unique_id: `m${message.publicId}`,
    ...(message.fileSize && { file_size: message.fileSize })
  };
  const named = {
    ...file,
    ...(message.fileName && { file_name: message.fileName }),
    ...(message.fileMime && { mime_type: message.fileMime })
  };
  const duration = message.durationSec ?? 0;
  const mime = message.fileMime ?? "";
  if (message.type === MessageType.VOICE) return { voice: { ...file, mime_type: mime, duration } };
  if (/^image\/(jpeg|png|webp)$/.test(mime)) {
    const size = await sharp(storedFile(message))
      .metadata()
      .catch(() => null);
    return { photo: [{ ...file, width: size?.width ?? 0, height: size?.height ?? 0 }] };
  }
  if (mime.startsWith("video/")) return { video: { ...named, width: 0, height: 0, duration } };
  if (mime.startsWith("audio/")) return { audio: { ...named, duration } };
  return { document: named };
}

const commandsIn = (text: string) =>
  [...text.matchAll(/(^|\s)(\/\w{1,32}(?:@\w+)?)/g)].map((m) => ({
    type: "bot_command",
    offset: m.index + m[1].length,
    length: m[2].length
  }));

export async function toTelegram(
  message: PlainMessage & { replyTo?: PlainMessage | null },
  botId: string
): Promise<Record<string, unknown>> {
  const base = {
    message_id: message.publicId,
    from: person(message.sender),
    chat: privateChat(message.senderId === botId ? message.recipient : message.sender),
    date: Math.floor(message.createdAt.getTime() / 1000),
    ...(message.editedAt && { edit_date: Math.floor(message.editedAt.getTime() / 1000) }),
    ...(message.replyTo && { reply_to_message: await toTelegram(message.replyTo, botId) }),
    ...(message.replyMarkup && { reply_markup: message.replyMarkup })
  };
  if (message.type === MessageType.TEXT) {
    const text = message.text ?? "";
    const entities = commandsIn(text);
    return { ...base, text, ...(entities.length && { entities }) };
  }
  if (message.type === MessageType.LOCATION) {
    return { ...base, location: { latitude: message.latitude, longitude: message.longitude } };
  }
  return { ...base, ...(await mediaOf(message)), ...(message.text && { caption: message.text }) };
}

/** Names the person to answer: the update itself is forgotten once the bot has it. */
export const callbackQueryId = (userPublicId: number, updateId: number) => `${userPublicId}-${updateId}`;

export async function toUpdate(update: FullUpdate) {
  const message = await toTelegram(update.message, update.botId);
  if (update.kind !== "callback_query") return { update_id: update.id, [update.kind]: message };
  const user = update.message.recipient;
  return {
    update_id: update.id,
    callback_query: {
      id: callbackQueryId(user.publicId, update.id),
      from: person(user),
      message,
      chat_instance: String(user.publicId),
      data: update.data ?? ""
    }
  };
}
