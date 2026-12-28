import { GroupRole, Prisma, type Group, type User } from "@prisma/client";
import type { Server } from "socket.io";
import {
  groupChat,
  groupMessageInclude,
  messageInclude,
  privateChat,
  type FullGroupMessage,
  type FullMessage
} from "./botFormat.js";
import type { InlineKeyboard, ReplyKeyboard } from "./botMarkup.js";
import type { BotAccount } from "./bots.js";
import { pushEventWithNames } from "./monitor.js";
import { isUserOnline } from "./presence.js";
import { prisma } from "./prisma.js";
import { buildPushPreview, sendPushToUser } from "./push.js";

/** The places a bot writes to, a person's chat and a group, behind the same few actions. */

export class BotApiError extends Error {
  constructor(
    readonly code: number,
    description: string,
    readonly retryAfter?: number
  ) {
    super(description);
  }
}

export const badRequest = (text: string) => new BotApiError(400, `Bad Request: ${text}`);

type Content = Pick<
  Prisma.MessageUncheckedCreateInput,
  | "type" | "text" | "fileUrl" | "thumbUrl" | "fileName" | "fileMime" | "fileSize"
  | "durationSec" | "latitude" | "longitude" | "replyToId"
> & { replyMarkup?: InlineKeyboard };

type Change = { text: string | null; replyMarkup: InlineKeyboard | typeof Prisma.DbNull; editedAt?: Date };

export type BotChatDoor = {
  id: string;
  /** Set when this is a group. */
  group?: Group;
  /** The chat as the Bot API describes it. */
  info: object;
  findMessage(publicId: number): Promise<{ id: string } | null>;
  /** Only a bot's own messages can be changed. */
  findOwn(publicId: number): Promise<Pick<FullMessage, "id" | "type" | "text" | "fileUrl" | "replyMarkup"> | null>;
  send(content: Content, keyboard?: ReplyKeyboard | null): Promise<FullMessage | FullGroupMessage>;
  edit(id: string, change: Change): Promise<FullMessage | FullGroupMessage>;
  /** How many of them were there to delete. */
  remove(publicIds: number[]): Promise<number>;
  typing(): void;
};

/** The shape of any other message; the records of the people stay here. */
function forClients(message: FullMessage | FullGroupMessage) {
  const { sender, replyTo, ...rest } = message;
  const { recipient: _recipient, group, ...fields } = {
    recipient: undefined,
    group: undefined,
    ...rest
  };
  return {
    ...fields,
    ...(group && { sender: { id: sender.id, email: sender.email, displayName: sender.displayName } }),
    replyTo: replyTo && {
      id: replyTo.id,
      senderId: replyTo.senderId,
      text: replyTo.text,
      type: replyTo.type,
      fileName: replyTo.fileName,
      fileUrl: replyTo.fileUrl,
      thumbUrl: replyTo.thumbUrl
    }
  };
}

function showTyping(io: Server, rooms: string[], event: string, payload: object) {
  if (rooms.length === 0) return;
  io.to(rooms).emit(`${event}:start`, payload);
  setTimeout(() => io.to(rooms).emit(`${event}:stop`, payload), 5000);
}

function openPrivate(io: Server, bot: BotAccount, user: User): BotChatDoor {
  const room = `user:${user.id}`;
  const own = { senderId: bot.id, recipientId: user.id };
  return {
    id: user.id,
    info: privateChat(user),
    findMessage: (publicId) =>
      prisma.message.findFirst({
        where: { publicId, OR: [own, { senderId: user.id, recipientId: bot.id }] }
      }),
    findOwn: (publicId) => prisma.message.findFirst({ where: { publicId, ...own } }),
    async send(content, keyboard) {
      const created = await prisma.message.create({ data: { ...content, ...own }, include: messageInclude });
      io.to(room).emit("message:new", forClients(created));
      if (keyboard !== undefined) {
        await prisma.botChat.update({
          where: { botId_userId: { botId: bot.id, userId: user.id } },
          data: { keyboard: keyboard ?? Prisma.DbNull }
        });
        io.to(room).emit("bot:keyboard", { botId: bot.id, keyboard });
      }
      void pushEventWithNames("message", {
        fromUserId: bot.id,
        toUserId: user.id,
        messageType: created.type,
        preview: created.text?.slice(0, 80) ?? null
      });
      if (!isUserOnline(user.id)) {
        void sendPushToUser(user.id, {
          title: bot.displayName,
          body: buildPushPreview(created),
          avatarUrl: bot.avatarUrl,
          data: { kind: "message", senderId: bot.id, messageId: created.id }
        }).catch(() => undefined);
      }
      return created;
    },
    async edit(id, data) {
      const updated = await prisma.message.update({ where: { id }, data, include: messageInclude });
      io.to(room).emit("message:edited", forClients(updated));
      return updated;
    },
    async remove(publicIds) {
      const found = await prisma.message.findMany({
        where: { publicId: { in: publicIds }, ...own },
        select: { id: true }
      });
      const messageIds = found.map((m) => m.id);
      if (messageIds.length) {
        await prisma.message.deleteMany({ where: { id: { in: messageIds } } });
        io.to(room).emit("messages:deleted", { messageIds });
      }
      return messageIds.length;
    },
    typing: () => showTyping(io, [room], "typing", { fromUserId: bot.id })
  };
}

function openGroup(
  io: Server,
  bot: BotAccount,
  group: Group,
  role: GroupRole,
  people: string[]
): BotChatDoor {
  const groupId = group.id;
  const rooms = people.map((id) => `user:${id}`);
  const tell = (event: string, payload: object) => {
    if (rooms.length) io.to(rooms).emit(event, payload);
  };
  return {
    id: groupId,
    group,
    info: groupChat(group),
    findMessage: (publicId) => prisma.groupMessage.findFirst({ where: { publicId, groupId } }),
    findOwn: (publicId) => prisma.groupMessage.findFirst({ where: { publicId, groupId, senderId: bot.id } }),
    async send(content, keyboard) {
      if (keyboard) {
        throw badRequest("reply keyboards are not supported in groups, use inline_keyboard");
      }
      const created = await prisma.groupMessage.create({
        data: { ...content, groupId, senderId: bot.id },
        include: groupMessageInclude
      });
      await prisma.group.update({ where: { id: groupId }, data: { updatedAt: new Date() } });
      tell("group:message:new", forClients(created));
      void pushEventWithNames("group_message", {
        fromUserId: bot.id,
        groupId,
        groupName: group.name,
        messageType: created.type,
        preview: created.text?.slice(0, 80) ?? null
      });
      for (const userId of people.filter((id) => !isUserOnline(id))) {
        void sendPushToUser(userId, {
          title: group.name,
          body: buildPushPreview(created, bot.displayName),
          avatarUrl: group.avatarUrl,
          data: { kind: "group-message", groupId, senderId: bot.id, messageId: created.id }
        }).catch(() => undefined);
      }
      return created;
    },
    async edit(id, data) {
      const updated = await prisma.groupMessage.update({ where: { id }, data, include: groupMessageInclude });
      tell("group:message:edited", forClients(updated));
      return updated;
    },
    async remove(publicIds) {
      const found = await prisma.groupMessage.findMany({
        where: {
          publicId: { in: publicIds },
          groupId,
          // An admin keeps the group in order, so it can delete what others have written.
          ...(role !== GroupRole.ADMIN && { senderId: bot.id })
        },
        select: { id: true }
      });
      const messageIds = found.map((m) => m.id);
      if (messageIds.length) {
        await prisma.groupMessage.deleteMany({ where: { id: { in: messageIds } } });
        tell("group:messages:deleted", { groupId, messageIds });
      }
      return messageIds.length;
    },
    typing: () => showTyping(io, rooms, "group:typing", { groupId, fromUserId: bot.id })
  };
}

/** The chat behind chat_id: a person who has the bot started or, with a minus, a group it is in. */
export async function openBotChat(io: Server, bot: BotAccount, chatId: number): Promise<BotChatDoor> {
  if (chatId < 0) {
    const group = await prisma.group.findFirst({
      where: { publicId: -chatId, members: { some: { userId: bot.id } } },
      include: { members: { include: { user: { select: { isBot: true } } } } }
    });
    const me = group?.members.find((m) => m.userId === bot.id);
    if (!group || !me) throw new BotApiError(403, "Forbidden: bot is not a member of the group chat");
    const { members, ...fields } = group;
    const people = members.filter((m) => !m.user.isBot).map((m) => m.userId);
    return openGroup(io, bot, fields, me.role, people);
  }
  const user = await prisma.user.findUnique({
    where: { publicId: chatId },
    include: { botChats: { where: { botId: bot.id } } }
  });
  const chat = user?.botChats[0];
  if (!user || !chat) throw badRequest("chat not found");
  if (!chat.active) throw new BotApiError(403, "Forbidden: bot was blocked by the user");
  return openPrivate(io, bot, user);
}
