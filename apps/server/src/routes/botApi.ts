import fs from "node:fs";
import path from "node:path";
import { MessageType, type Prisma } from "@prisma/client";
import express, { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import sharp from "sharp";
import type { Server } from "socket.io";
import { z } from "zod";
import { env } from "../config/env.js";
import { botUpdates, findBotByToken, type BotAccount } from "../lib/bots.js";
import { BotTextError, toChatMarkup } from "../lib/botText.js";
import { pushEventWithNames } from "../lib/monitor.js";
import { isUserOnline } from "../lib/presence.js";
import { prisma } from "../lib/prisma.js";
import { buildPushPreview, sendPushToUser } from "../lib/push.js";
import { describeUpload, uploadStorage } from "./upload.js";

/**
 * The Bot API: /bot<token>/<method>. Names, parameters and answers follow Telegram's, so that its
 * libraries work once they are pointed at this server.
 */

const uploadDir = path.resolve(process.cwd(), env.UPLOAD_DIR);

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

// ── Limits: Telegram's own, 30 messages a second in all and about one a second to one person ──

type Bucket = { tokens: number; at: number };
const buckets = new Map<string, Bucket>();

/** Seconds to wait, or 0 when the call may go through. */
function waitFor(key: string, perSecond: number, burst: number): number {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { tokens: burst, at: now };
  bucket.tokens = Math.min(burst, bucket.tokens + ((now - bucket.at) / 1000) * perSecond);
  bucket.at = now;
  buckets.set(key, bucket);
  if (bucket.tokens < 1) return Math.ceil((1 - bucket.tokens) / perSecond);
  bucket.tokens -= 1;
  return 0;
}

setInterval(() => {
  const old = Date.now() - 60_000;
  for (const [key, bucket] of buckets) if (bucket.at < old) buckets.delete(key);
}, 60_000).unref();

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
const locationParams = sendParams.extend({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180)
});
const updatesParams = z.object({
  offset: z.coerce.number().int().min(-100).max(0x7fffffff).default(0),
  limit: z.coerce.number().int().min(1).max(100).catch(100).default(100),
  timeout: z.coerce.number().int().min(0).default(0),
  allowed_updates: json(z.array(z.string())).nullish()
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

// ── Messages in Telegram's shape ──

const withPeople = { sender: true, recipient: true } satisfies Prisma.MessageInclude;
const messageInclude = {
  ...withPeople,
  replyTo: { include: withPeople }
} satisfies Prisma.MessageInclude;

type PlainMessage = Prisma.MessageGetPayload<{ include: typeof withPeople }>;
type FullMessage = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;
type Person = PlainMessage["sender"];

const person = (user: Person) => ({
  id: user.publicId,
  is_bot: user.isBot,
  first_name: user.displayName,
  ...(user.username && { username: user.username })
});

const storedFile = (message: { fileUrl: string | null }) =>
  path.join(uploadDir, path.basename(message.fileUrl ?? ""));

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

async function toTelegram(
  message: PlainMessage & { replyTo?: PlainMessage | null },
  botId: string
): Promise<Record<string, unknown>> {
  const user = message.senderId === botId ? message.recipient : message.sender;
  const { is_bot: _, ...chat } = person(user);
  const base = {
    message_id: message.publicId,
    from: person(message.sender),
    chat: { ...chat, type: "private" },
    date: Math.floor(message.createdAt.getTime() / 1000),
    ...(message.editedAt && { edit_date: Math.floor(message.editedAt.getTime() / 1000) }),
    ...(message.replyTo && { reply_to_message: await toTelegram(message.replyTo, botId) })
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

// ── Methods ──

type Call = {
  bot: BotAccount;
  params: Record<string, unknown>;
  files: Express.Multer.File[];
  res: Response;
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
  async function getUpdates({ bot, params, res }: Call) {
    const { offset, limit, timeout, allowed_updates: allowed } = parse(updatesParams, params);
    const botId = bot.id;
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

    const wanted = !allowed?.length || allowed.includes("message");
    const read = () =>
      wanted
        ? prisma.botUpdate.findMany({
            where: { botId },
            orderBy: { id: "asc" },
            take: limit,
            include: { message: { include: messageInclude } }
          })
        : Promise.resolve([]);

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
      return await Promise.all(
        updates.map(async (u) => ({ update_id: u.id, message: await toTelegram(u.message, botId) }))
      );
    } finally {
      clearTimeout(timer);
      botUpdates.off(botId, onUpdate);
      res.off("close", onClose);
      if (polls.get(botId) === stop) polls.delete(botId);
    }
  }

  /** The people who wrote see two ticks once the bot has got their messages. */
  function markRead(botId: string, messages: FullMessage[]) {
    const unread = messages.filter((m) => !m.readAt);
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

  async function send(
    bot: BotAccount,
    params: z.output<typeof sendParams>,
    content: () => Promise<Media & { type: MessageType; text?: string } & Partial<Record<"latitude" | "longitude", number>>>
  ) {
    const markup = params.reply_markup ?? {};
    if ("inline_keyboard" in markup || "keyboard" in markup) {
      // Better than a message that silently lost its buttons.
      throw badRequest("buttons in reply_markup are not supported yet");
    }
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
        replyToId: replyTo?.id
      },
      include: messageInclude
    });

    // Clients get the same shape as any other message; people's records stay here.
    const { sender: _sender, recipient: _recipient, replyTo: quoted, ...message } = created;
    const event = {
      ...message,
      replyTo: quoted && {
        id: quoted.id,
        senderId: quoted.senderId,
        text: quoted.text,
        type: quoted.type,
        fileName: quoted.fileName,
        fileUrl: quoted.fileUrl,
        thumbUrl: quoted.thumbUrl
      }
    };
    io.to(`user:${user.id}`).emit("message:new", event);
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
    // Libraries call these before they start polling.
    deletewebhook: async ({ bot, params }) => {
      if (String(params.drop_pending_updates) === "true") {
        await prisma.botUpdate.deleteMany({ where: { botId: bot.id } });
      }
      return true;
    },
    getwebhookinfo: async ({ bot }) => ({
      url: "",
      has_custom_certificate: false,
      pending_update_count: await prisma.botUpdate.count({ where: { botId: bot.id } })
    })
  };

  // ── HTTP ──

  const router = Router();
  const upload = multer({ storage: uploadStorage, limits: { fileSize: 50 * 1024 * 1024, files: 10 } });

  const fail = (res: Response, error: unknown) => {
    if (res.headersSent || res.destroyed) return;
    let known = error instanceof BotApiError ? error : null;
    if (error instanceof BotTextError) known = badRequest(error.message);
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
        const method = methods[req.params[1].toLowerCase()];
        if (!method) throw new BotApiError(404, "Not Found: method not found");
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
