import crypto from "node:crypto";
import path from "node:path";
import { GroupRole, MessageType, type Prisma } from "@prisma/client";
import sharp from "sharp";
import { env } from "../config/env.js";
import { prisma } from "./prisma.js";

/** Messages and updates in the shape Telegram's Bot API gives them. */

const withPeople = { sender: true, recipient: true } satisfies Prisma.MessageInclude;
export const messageInclude = {
  ...withPeople,
  replyTo: { include: withPeople }
} satisfies Prisma.MessageInclude;

export const groupMessageInclude = {
  sender: true,
  group: true,
  replyTo: { include: { sender: true } }
} satisfies Prisma.GroupMessageInclude;

export const updateInclude = {
  message: { include: messageInclude },
  groupMessage: { include: groupMessageInclude },
  user: true
} satisfies Prisma.BotUpdateInclude;

type PlainMessage = Prisma.MessageGetPayload<{ include: typeof withPeople }>;
type PlainGroupMessage = Prisma.GroupMessageGetPayload<{ include: { sender: true } }>;
export type FullMessage = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;
export type FullGroupMessage = Prisma.GroupMessageGetPayload<{ include: typeof groupMessageInclude }>;
export type FullUpdate = Prisma.BotUpdateGetPayload<{ include: typeof updateInclude }>;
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

export const groupChat = (group: { publicId: number; name: string }) => ({
  id: -group.publicId,
  title: group.name,
  type: "group"
});

/** Telegram's libraries refuse an administrator without every one of these. */
const ADMIN_RIGHTS = {
  can_be_edited: false,
  can_manage_chat: true,
  can_delete_messages: true,
  can_manage_video_chats: false,
  can_restrict_members: true,
  can_promote_members: false,
  can_change_info: false,
  can_invite_users: false,
  can_post_stories: false,
  can_edit_stories: false,
  can_delete_stories: false
};

/** Like ADMIN_RIGHTS, for someone who may only read. */
const MUTED_RIGHTS = {
  is_member: true,
  can_send_messages: false,
  can_send_audios: false,
  can_send_documents: false,
  can_send_photos: false,
  can_send_videos: false,
  can_send_video_notes: false,
  can_send_voice_notes: false,
  can_send_polls: false,
  can_send_other_messages: false,
  can_add_web_page_previews: false,
  can_react_to_messages: true,
  can_edit_tag: false,
  can_change_info: false,
  can_invite_users: false,
  can_pin_messages: false,
  can_manage_topics: false
};

/** "Until further notice", kept as a date so that one comparison tells who is muted. */
export const FOREVER = new Date("9999-01-01T00:00:00Z");

export const isMuted = (member: { mutedUntil: Date | null }) =>
  member.mutedUntil !== null && member.mutedUntil > new Date();

/** No role: not in the group. */
export function chatMember(user: Person, role: GroupRole | null, mutedUntil: Date | null = null) {
  const who = { user: person(user) };
  if (role === GroupRole.OWNER) return { ...who, status: "creator", is_anonymous: false };
  if (role === GroupRole.ADMIN) return { ...who, status: "administrator", is_anonymous: false, ...ADMIN_RIGHTS };
  if (role && mutedUntil && isMuted({ mutedUntil })) {
    const until = mutedUntil >= FOREVER ? 0 : seconds(mutedUntil);
    return { ...who, status: "restricted", ...MUTED_RIGHTS, until_date: until };
  }
  return { ...who, status: role ? "member" : "left" };
}

const sign = (text: string) =>
  crypto.createHmac("sha256", env.JWT_SECRET).update(`bot-file:${text}`).digest("base64url").slice(0, 16);

/**
 * A bot sees only part of what is written in a group, so it must not be able to guess the ids of
 * other files there: each carries a signature made for this bot.
 */
export const groupFileId = (publicId: number, botId: string) =>
  `g${publicId}-${sign(`${botId}:${publicId}`)}`;

async function mediaOf(message: PlainMessage | PlainGroupMessage, fileId: string) {
  const file = {
    file_id: fileId,
    file_unique_id: fileId,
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

export const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

export async function toTelegram(
  message: FullMessage | FullGroupMessage,
  botId: string
): Promise<Record<string, unknown>> {
  const inGroup = "group" in message;
  const chat = inGroup
    ? groupChat(message.group)
    : privateChat(message.senderId === botId ? message.recipient : message.sender);
  const fileId = (publicId: number) => (inGroup ? groupFileId(publicId, botId) : `m${publicId}`);

  const { replyTo } = message;
  if (!replyTo) return render(message, chat, fileId);
  // A bot may reply to any message by its number; that must not show it what others have written.
  const hidden = inGroup && message.senderId === botId && replyTo.senderId !== botId;
  return {
    ...(await render(message, chat, fileId)),
    reply_to_message: hidden ? heading(replyTo, chat) : await render(replyTo, chat, fileId)
  };
}

const heading = (message: PlainMessage | PlainGroupMessage, chat: object) => ({
  message_id: message.publicId,
  from: person(message.sender),
  chat,
  date: seconds(message.createdAt)
});

async function render(
  message: PlainMessage | PlainGroupMessage,
  chat: object,
  fileId: (publicId: number) => string
): Promise<Record<string, unknown>> {
  const via = message.viaBot && (await prisma.user.findUnique({ where: { username: message.viaBot } }));
  const base = {
    ...heading(message, chat),
    ...(via && { via_bot: person(via) }),
    ...(message.editedAt && { edit_date: seconds(message.editedAt) }),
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
  return { ...base, ...(await mediaOf(message, fileId(message.publicId))), ...(message.text && { caption: message.text }) };
}

/** Names the person to answer: the update itself is forgotten once the bot has it. */
export const callbackQueryId = (userPublicId: number, updateId: number) => `${userPublicId}-${updateId}`;

export async function toUpdate(update: FullUpdate) {
  if (update.payload) return { update_id: update.id, [update.kind]: update.payload };
  // Every other update is deleted together with its message.
  const source = (update.message ?? update.groupMessage)!;
  const message = await toTelegram(source, update.botId);
  if (update.kind !== "callback_query") return { update_id: update.id, [update.kind]: message };
  const user = "recipient" in source ? source.recipient : update.user!;
  return {
    update_id: update.id,
    callback_query: {
      id: callbackQueryId(user.publicId, update.id),
      from: person(user),
      message,
      chat_instance: String("group" in source ? -source.group.publicId : user.publicId),
      data: update.data ?? ""
    }
  };
}
