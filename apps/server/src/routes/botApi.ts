import fs from "node:fs";
import path from "node:path";
import { MessageType, Prisma } from "@prisma/client";
import express, { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import sharp from "sharp";
import type { Server } from "socket.io";
import { z } from "zod";
import {
  messageInclude,
  person,
  privateChat,
  storedFile,
  toTelegram,
  toUpdate,
  type FullMessage
} from "../lib/botFormat.js";
import { BotMarkupError, parseMarkup, sameButtons, type InlineKeyboard } from "../lib/botMarkup.js";
import { botUpdates, findBotByToken, type BotAccount } from "../lib/bots.js";
import { BotTextError, toChatMarkup } from "../lib/botText.js";
import { checkWebhookUrl, startWebhooks } from "../lib/botWebhook.js";
import { pushEventWithNames } from "../lib/monitor.js";
import { isUserOnline } from "../lib/presence.js";
import { prisma } from "../lib/prisma.js";
import { buildPushPreview, sendPushToUser } from "../lib/push.js";
import { waitFor } from "../lib/rateBucket.js";
import { describeUpload, uploadStorage } from "./upload.js";

/**
 * The Bot API: /bot<token>/<method>. Names, parameters and answers follow Telegram's, so that its
 * libraries work once they are pointed at this server.
 */

class BotApiError extends Error {
  constructor(
    readonly code: number,
    description: string,
    readonly retryAfter?: number
  ) {
    super(description);
  }
}

const badRequest = (text: string) => new BotApiError(400, `Bad Request: ${text}`);

/** Telegram's own limits: 30 messages a second in all and about one a second to one person. */
function checkRate(botId: string, userId: string) {
  const wait = waitFor(`${botId}:${userId}`, 1, 20) || waitFor(botId, 30, 30);
  if (wait) throw new BotApiError(429, `Too Many Requests: retry after ${wait}`, wait);
}

// ── Parameters: query string, JSON, form and multipart all carry the same names ──

/** Forms send everything as text, nested objects included. */
const json = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }, schema);

const id = z.coerce.number().int().positive().max(0x7fffffff);

const sendParams = z.object({
  chat_id: id,
  reply_to_message_id: id.optional(),
  reply_parameters: json(z.object({ message_id: id })).optional(),
  reply_markup: json(z.record(z.unknown())).optional()
});

const textParams = sendParams.extend({ text: z.string(), parse_mode: z.string().optional() });
const captionParams = sendParams.extend({
  caption: z.string().max(1024).optional(),
  parse_mode: z.string().optional(),
  duration: z.coerce.number().int().positive().max(36000).optional().catch(undefined)
});
const editParams = z.object({
  chat_id: id,
  message_id: id,
  text: z.string().optional(),
  caption: z.string().max(1024).optional(),
  parse_mode: z.string().optional(),
  reply_markup: json(z.record(z.unknown())).optional()
});
const deleteParams = z.object({
  chat_id: id,
  message_id: id.optional(),
  message_ids: json(z.array(id).min(1).max(100)).optional()
});
const command = z.object({
  command: z
    .string()
    .regex(/^\/?[a-z0-9_]{1,32}$/)
    .transform((name) => name.replace("/", "")),
  description: z.string().trim().min(1).max(256)
});
const commandsParams = z.object({
  commands: json(z.array(command).max(100)),
  scope: json(z.object({ type: z.string() })).optional(),
  language_code: z.string().optional()
});
const answerParams = z.object({
  callback_query_id: z.string().regex(/^\d{1,10}-\d{1,10}$/),
  text: z.string().max(200).optional(),
  show_alert: z.preprocess((value) => value === true || value === "true", z.boolean())
});
const updateKinds = json(z.array(z.string())).nullish();
const webhookParams = z.object({
  url: z.string().trim().max(2048).default(""),
  secret_token: z
    .string()
    .regex(/^[\w-]{1,256}$/)
    .optional(),
  allowed_updates: updateKinds
});
const locationParams = sendParams.extend({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180)
});
const updatesParams = z.object({
  offset: z.coerce.number().int().min(-100).max(0x7fffffff).default(0),
  limit: z.coerce.number().int().min(1).max(100).catch(100).default(100),
  timeout: z.coerce.number().int().min(0).default(0),
  allowed_updates: updateKinds
});

function parse<T extends z.ZodTypeAny>(schema: T, params: unknown): z.output<T> {
  const result = schema.safeParse(params);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const name = issue.path.join(".");
  if (name === "chat_id") throw badRequest("chat not found");
  if (name === "text") throw badRequest("message text is empty");
  throw badRequest(`wrong parameter ${name}: ${issue.message}`);
}

// ── Methods ──

type Call = {
  bot: BotAccount;
  params: Record<string, unknown>;
  files: Express.Multer.File[];
  /** Missing when the call came as a webhook's answer. */
  res?: Response;
};

type Media = Pick<
  Prisma.MessageUncheckedCreateInput,
  "fileUrl" | "thumbUrl" | "fileName" | "fileMime" | "fileSize" | "durationSec"
>;

/** Not every library says what kind of file it sends. */
const DEFAULT_MIME: Record<string, string> = {
  video: "video/mp4",
  audio: "audio/mpeg",
  voice: "audio/ogg"
};

/** Long polls in progress. A second one for the same bot ends the first, as in Telegram. */
const polls = new Map<string, (conflict: boolean) => void>();

const MAX_POLL_SECONDS = 50; // Nginx closes idle requests after 60.

export function createBotApiRouter(io: Server) {
  /** As in Telegram, the kinds named last stay in force. */
  async function rememberKinds({ id: userId, bot }: BotAccount, kinds: string[] | null | undefined) {
    if (!kinds || kinds.join() === bot.allowedUpdates.join()) return;
    await prisma.bot.update({ where: { userId }, data: { allowedUpdates: kinds } });
  }

  async function getUpdates({ bot, params, res }: Call) {
    if (!res) throw badRequest("getUpdates can't be a webhook's answer");
    const { offset, limit, timeout, allowed_updates: allowed } = parse(updatesParams, params);
    const botId = bot.id;
    if (bot.bot.webhookUrl) {
      throw new BotApiError(
        409,
        "Conflict: can't use getUpdates method while webhook is active; use deleteWebhook to delete the webhook first"
      );
    }
    await rememberKinds(bot, allowed);
    polls.get(botId)?.(true);

    if (offset > 0) {
      await prisma.botUpdate.deleteMany({ where: { botId, id: { lt: offset } } });
    } else if (offset < 0) {
      // Only the last few are wanted; everything before them is forgotten.
      const kept = await prisma.botUpdate.findMany({
        where: { botId },
        orderBy: { id: "desc" },
        take: -offset,
        select: { id: true }
      });
      const first = kept[kept.length - 1]?.id;
      if (first) await prisma.botUpdate.deleteMany({ where: { botId, id: { lt: first } } });
    }

    const read = () =>
      prisma.botUpdate.findMany({
        where: { botId },
        orderBy: { id: "asc" },
        take: limit,
        include: { message: { include: messageInclude } }
      });

    let conflict = false;
    let finished = false;
    let wake = () => {};
    // Listening starts before the first read, so nothing that arrives in between is missed.
    let arrived = false;
    const onUpdate = () => {
      arrived = true;
      wake();
    };
    const stop = (byOther: boolean) => {
      conflict = byOther;
      finished = true;
      wake();
    };
    const onClose = () => stop(false);
    const timer = setTimeout(onClose, Math.min(timeout, MAX_POLL_SECONDS) * 1000);
    botUpdates.on(botId, onUpdate);
    res.on("close", onClose);
    polls.set(botId, stop);

    try {
      let updates = await read();
      while (updates.length === 0 && !finished) {
        if (!arrived) await new Promise<void>((resolve) => (wake = resolve));
        arrived = false;
        if (!conflict) updates = await read();
      }
      if (conflict) {
        throw new BotApiError(
          409,
          "Conflict: terminated by other getUpdates request; make sure that only one bot instance is running"
        );
      }
      markRead(botId, updates.map((u) => u.message));
      return await Promise.all(updates.map(toUpdate));
    } finally {
      clearTimeout(timer);
      botUpdates.off(botId, onUpdate);
      res.off("close", onClose);
      if (polls.get(botId) === stop) polls.delete(botId);
    }
  }

  /** The people who wrote see two ticks once the bot has got their messages. */
  function markRead(botId: string, messages: FullMessage[]) {
    const unread = messages.filter((m) => !m.readAt && m.recipientId === botId);
    if (unread.length === 0) return;
    const readAt = new Date();
    prisma.message
      .updateMany({ where: { id: { in: unread.map((m) => m.id) } }, data: { readAt } })
      .then(() => {
        for (const userId of new Set(unread.map((m) => m.senderId))) {
          io.to(`user:${userId}`).emit("message:read", {
            readByUserId: botId,
            readAt: readAt.toISOString()
          });
        }
      })
      .catch((error) => console.error("[Bots] O'qilgan deb belgilab bo'lmadi:", error));
  }

  /** The person behind chat_id, if they have the bot started. */
  async function findChat(bot: BotAccount, chatId: number) {
    const user = await prisma.user.findUnique({
      where: { publicId: chatId },
      include: { botChats: { where: { botId: bot.id } } }
    });
    const chat = user?.botChats[0];
    if (!user || !chat) throw badRequest("chat not found");
    if (!chat.active) throw new BotApiError(403, "Forbidden: bot was blocked by the user");
    return user;
  }

  /** The shape of any other message; the records of the people stay here. */
  function forClients({ sender: _sender, recipient: _recipient, replyTo, ...message }: FullMessage) {
    return {
      ...message,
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

  async function send(
    bot: BotAccount,
    params: z.output<typeof sendParams>,
    content: () => Promise<Media & { type: MessageType; text?: string } & Partial<Record<"latitude" | "longitude", number>>>
  ) {
    const markup = parseMarkup(params.reply_markup);
    const user = await findChat(bot, params.chat_id);
    checkRate(bot.id, user.id);

    const replyId = params.reply_parameters?.message_id ?? params.reply_to_message_id;
    const replyTo = replyId
      ? await prisma.message.findFirst({
          where: {
            publicId: replyId,
            OR: [
              { senderId: bot.id, recipientId: user.id },
              { senderId: user.id, recipientId: bot.id }
            ]
          },
          select: { id: true }
        })
      : null;
    if (replyId && !replyTo) throw badRequest("message to be replied not found");

    const created = await prisma.message.create({
      data: {
        ...(await content()),
        senderId: bot.id,
        recipientId: user.id,
        replyToId: replyTo?.id,
        replyMarkup: markup.inline?.inline_keyboard.length ? markup.inline : undefined
      },
      include: messageInclude
    });
    io.to(`user:${user.id}`).emit("message:new", forClients(created));
    if (markup.keyboard !== undefined) {
      await prisma.botChat.update({
        where: { botId_userId: { botId: bot.id, userId: user.id } },
        data: { keyboard: markup.keyboard ?? Prisma.DbNull }
      });
      io.to(`user:${user.id}`).emit("bot:keyboard", { botId: bot.id, keyboard: markup.keyboard });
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
        data: { kind: "message", senderId: bot.id }
      }).catch(() => undefined);
    }
    return toTelegram(created, bot.id);
  }

  function sendMessage({ bot, params }: Call) {
    const p = parse(textParams, params);
    const text = toChatMarkup(p.text, p.parse_mode).trim();
    if (!text) throw badRequest("message text is empty");
    if (p.text.length > 4096) throw badRequest("message is too long");
    return send(bot, p, async () => ({ type: MessageType.TEXT, text }));
  }

  function sendLocation({ bot, params }: Call) {
    const p = parse(locationParams, params);
    return send(bot, p, async () => ({
      type: MessageType.LOCATION,
      latitude: p.latitude,
      longitude: p.longitude
    }));
  }

  /** A file comes in the request itself or as the id of one the bot has sent or received. */
  const sendFile = (field: string) => (call: Call) => {
    const { bot, params, files } = call;
    const p = parse(captionParams, params);
    const text = p.caption ? toChatMarkup(p.caption, p.parse_mode) : undefined;
    const type = field === "voice" ? MessageType.VOICE : MessageType.FILE;

    return send(bot, p, async () => {
      const value = params[field];
      const name = typeof value === "string" ? /^attach:\/\/(.+)$/.exec(value)?.[1] : field;
      const file = name && files.find((f) => f.fieldname === name);
      if (file) {
        const format = await sharp(file.path)
          .metadata()
          .then((m) => m.format)
          .catch(() => undefined);
        if (field === "photo") {
          if (!format || !["jpeg", "png", "webp", "gif"].includes(format)) {
            throw badRequest("IMAGE_PROCESS_FAILED");
          }
          file.mimetype = `image/${format}`;
        } else if (file.mimetype === "application/octet-stream") {
          file.mimetype = DEFAULT_MIME[field] ?? file.mimetype;
        }
        const { url, ...info } = await describeUpload(file);
        return { type, text, fileUrl: url, ...info, durationSec: p.duration };
      }
      if (typeof value === "string" && /^https?:/i.test(value)) {
        throw badRequest("sending files by URL is not supported, upload the file itself");
      }
      if (typeof value !== "string" || name) throw badRequest(`there is no ${field} in the request`);
      const { fileUrl, thumbUrl, fileName, fileMime, fileSize, durationSec } = await findFile(bot, value);
      return { type, text, fileUrl, thumbUrl, fileName, fileMime, fileSize, durationSec };
    });
  };

  async function findFile(bot: BotAccount, fileId: unknown) {
    const publicId = Number(/^m(\d{1,10})$/.exec(String(fileId))?.[1]);
    const message =
      publicId <= 0x7fffffff
        ? await prisma.message.findFirst({
            where: {
              publicId,
              fileUrl: { not: null },
              OR: [{ senderId: bot.id }, { recipientId: bot.id }]
            }
          })
        : null;
    if (!message) throw badRequest("wrong file_id or the file is temporarily unavailable");
    return message;
  }

  async function getFile({ bot, params }: Call) {
    const message = await findFile(bot, params.file_id);
    const extension = path.extname(storedFile(message));
    return {
      file_id: `m${message.publicId}`,
      file_unique_id: `m${message.publicId}`,
      ...(message.fileSize && { file_size: message.fileSize }),
      file_path: `files/${message.publicId}${extension}`
    };
  }

  // ── Changing what has been sent ──

  const edit = (field: "text" | "caption" | "reply_markup") => async ({ bot, params }: Call) => {
    const p = parse(editParams, params);
    const user = await findChat(bot, p.chat_id);
    const message = await prisma.message.findFirst({
      where: { publicId: p.message_id, senderId: bot.id, recipientId: user.id }
    });
    if (!message) throw badRequest("message to edit not found");
    checkRate(bot.id, user.id);

    let { text } = message;
    if (field === "text") {
      if (message.type !== MessageType.TEXT) throw badRequest("there is no text in the message to edit");
      if ((p.text?.length ?? 0) > 4096) throw badRequest("message is too long");
      text = toChatMarkup(p.text ?? "", p.parse_mode).trim();
      if (!text) throw badRequest("message text is empty");
    } else if (field === "caption") {
      if (!message.fileUrl) throw badRequest("there is no caption in the message to edit");
      text = toChatMarkup(p.caption ?? "", p.parse_mode).trim() || null;
    }

    // As in Telegram, buttons that are not sent again go away.
    const inline = parseMarkup(p.reply_markup).inline;
    const buttons = inline?.inline_keyboard.length ? inline : null;
    const oldButtons = message.replyMarkup as InlineKeyboard | null;
    if (text === message.text && sameButtons(oldButtons, buttons)) {
      throw badRequest(
        "message is not modified: specified new message content and reply markup are exactly the same as a current content and reply markup of the message"
      );
    }
    const updated = await prisma.message.update({
      where: { id: message.id },
      data: {
        text,
        replyMarkup: buttons ?? Prisma.DbNull,
        // Menus change all the time; marking each of them as edited says nothing.
        ...(text !== message.text && !oldButtons && !buttons && { editedAt: new Date() })
      },
      include: messageInclude
    });
    io.to(`user:${user.id}`).emit("message:edited", forClients(updated));
    return toTelegram(updated, bot.id);
  };

  async function deleteMessages({ bot, params }: Call) {
    const p = parse(deleteParams, params);
    const user = await findChat(bot, p.chat_id);
    checkRate(bot.id, user.id);
    const publicIds = p.message_ids ?? (p.message_id ? [p.message_id] : []);
    const messages = await prisma.message.findMany({
      where: { publicId: { in: publicIds }, senderId: bot.id, recipientId: user.id },
      select: { id: true }
    });
    if (messages.length === 0) throw badRequest("message to delete not found");
    const messageIds = messages.map((m) => m.id);
    await prisma.message.deleteMany({ where: { id: { in: messageIds } } });
    io.to(`user:${user.id}`).emit("messages:deleted", { messageIds });
    return true;
  }

  async function answerCallbackQuery({ bot, params }: Call) {
    const p = parse(answerParams, params);
    const user = await findChat(bot, Number(p.callback_query_id.split("-")[0]));
    const wait = waitFor(`answer:${bot.id}:${user.id}`, 3, 20);
    if (wait) throw new BotApiError(429, `Too Many Requests: retry after ${wait}`, wait);
    io.to(`user:${user.id}`).emit("bot:callback-answer", {
      queryId: p.callback_query_id,
      text: p.text?.trim() || null,
      showAlert: p.show_alert
    });
    return true;
  }

  // ── Commands and webhook ──

  async function setCommands({ bot, params }: Call) {
    const { commands, scope, language_code: language } = parse(commandsParams, params);
    // There is one list here; lists for a language, a group or one person must not replace it.
    if (language || (scope && !["default", "all_private_chats"].includes(scope.type))) return true;
    await prisma.bot.update({
      where: { userId: bot.id },
      data: { commands: commands.length ? commands : Prisma.DbNull }
    });
    return true;
  }

  async function setWebhook({ bot, params }: Call) {
    const p = parse(webhookParams, params);
    const url = p.url
      ? await checkWebhookUrl(p.url).catch((error: Error) => {
          throw badRequest(`bad webhook: ${error.message}`);
        })
      : null;
    if (String(params.drop_pending_updates) === "true") {
      await prisma.botUpdate.deleteMany({ where: { botId: bot.id } });
    }
    await rememberKinds(bot, p.allowed_updates);
    await prisma.bot.update({
      where: { userId: bot.id },
      data: {
        webhookUrl: url,
        webhookSecret: url ? (p.secret_token ?? null) : null,
        webhookError: null,
        webhookErrorAt: null
      }
    });
    if (url) {
      polls.get(bot.id)?.(true);
      webhooks.restart(bot.id);
    }
    return true;
  }

  async function getWebhookInfo({ bot: { id: botId, bot } }: Call) {
    return {
      url: bot.webhookUrl ?? "",
      has_custom_certificate: false,
      pending_update_count: await prisma.botUpdate.count({ where: { botId } }),
      ...(bot.webhookErrorAt && {
        last_error_date: Math.floor(bot.webhookErrorAt.getTime() / 1000),
        last_error_message: bot.webhookError ?? ""
      }),
      ...(bot.allowedUpdates.length && { allowed_updates: bot.allowedUpdates })
    };
  }

  async function sendChatAction({ bot, params }: Call) {
    const user = await findChat(bot, parse(z.object({ chat_id: id }), params).chat_id);
    if (params.action === "typing") {
      io.to(`user:${user.id}`).emit("typing:start", { fromUserId: bot.id });
      setTimeout(() => io.to(`user:${user.id}`).emit("typing:stop", { fromUserId: bot.id }), 5000);
    }
    return true;
  }

  const methods: Record<string, (call: Call) => unknown> = {
    getme: ({ bot }) => ({
      ...person(bot),
      can_join_groups: false,
      can_read_all_group_messages: false,
      supports_inline_queries: false
    }),
    getupdates: getUpdates,
    sendmessage: sendMessage,
    sendphoto: sendFile("photo"),
    senddocument: sendFile("document"),
    sendvideo: sendFile("video"),
    sendaudio: sendFile("audio"),
    sendvoice: sendFile("voice"),
    sendlocation: sendLocation,
    sendchataction: sendChatAction,
    getfile: getFile,
    getchat: async ({ bot, params }) =>
      privateChat(await findChat(bot, parse(z.object({ chat_id: id }), params).chat_id)),
    editmessagetext: edit("text"),
    editmessagecaption: edit("caption"),
    editmessagereplymarkup: edit("reply_markup"),
    deletemessage: deleteMessages,
    deletemessages: deleteMessages,
    answercallbackquery: answerCallbackQuery,
    setmycommands: setCommands,
    deletemycommands: ({ params, ...call }) =>
      setCommands({ ...call, params: { ...params, commands: [] } }),
    getmycommands: ({ bot }) => bot.bot.commands ?? [],
    setwebhook: setWebhook,
    deletewebhook: ({ params, ...call }) => setWebhook({ ...call, params: { ...params, url: "" } }),
    getwebhookinfo: getWebhookInfo
  };

  function findMethod(name: unknown) {
    const key = String(name).toLowerCase();
    if (!Object.hasOwn(methods, key)) throw new BotApiError(404, "Not Found: method not found");
    return methods[key];
  }

  const webhooks = startWebhooks({
    onDelivered: (botId, updates) => markRead(botId, updates.map((u) => u.message)),
    onAnswer: async (botId, params) => {
      const user = await prisma.user.findUnique({ where: { id: botId }, include: { bot: true } });
      if (user?.bot) await findMethod(params.method)({ bot: { ...user, bot: user.bot }, params, files: [] });
    }
  });

  // ── HTTP ──

  const router = Router();
  const upload = multer({ storage: uploadStorage, limits: { fileSize: 50 * 1024 * 1024, files: 10 } });

  const fail = (res: Response, error: unknown) => {
    if (res.headersSent || res.destroyed) return;
    let known = error instanceof BotApiError ? error : null;
    if (error instanceof BotTextError || error instanceof BotMarkupError) known = badRequest(error.message);
    if (!known) console.error("[Bots] Bot API xatosi:", error);
    const { code, message, retryAfter } = known ?? new BotApiError(500, "Internal Server Error");
    res.status(code).json({
      ok: false,
      error_code: code,
      description: message,
      ...(retryAfter && { parameters: { retry_after: retryAfter } })
    });
  };

  /** Runs before the body is read, so strangers can't upload files. */
  const authenticate = async (req: Request, res: Response, next: NextFunction) => {
    const bot = await findBotByToken(decodeURIComponent(req.params[0])).catch(() => null);
    if (!bot) return fail(res, new BotApiError(401, "Unauthorized"));
    res.locals.bot = bot;
    return next();
  };

  router.all(
    /^\/bot(\d+(?::|%3A)[^/]+)\/(\w+)$/i,
    authenticate,
    express.urlencoded({ extended: false, limit: "1mb" }),
    (req, res, next) =>
      upload.any()(req, res, (error: unknown) => {
        if (!error) return next();
        return fail(res, badRequest(error instanceof Error ? error.message : "wrong file"));
      }),
    async (req, res) => {
      const files = Array.isArray(req.files) ? req.files : [];
      try {
        const method = findMethod(req.params[1]);
        const params = { ...req.query, ...(req.body as Record<string, unknown>) };
        const result = await method({ bot: res.locals.bot, params, files, res });
        if (!res.destroyed) res.json({ ok: true, result });
      } catch (error) {
        for (const file of files) fs.unlink(file.path, () => undefined);
        fail(res, error);
      }
    }
  );

  router.get(/^\/file\/bot(\d+(?::|%3A)[^/]+)\/files\/(\d+)(?:\.\w+)?$/i, authenticate, async (req, res) => {
    try {
      const message = await findFile(res.locals.bot, `m${req.params[1]}`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
      res.sendFile(storedFile(message), (error) => {
        if (error) fail(res, new BotApiError(404, "Not Found"));
      });
    } catch (error) {
      fail(res, error);
    }
  });

  return router;
}
