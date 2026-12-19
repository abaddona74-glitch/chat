import crypto from "node:crypto";
import { MessageType } from "@prisma/client";
import { z } from "zod";
import { badRequest } from "./botChats.js";
import { person } from "./botFormat.js";
import { parseMarkup, type InlineKeyboard } from "./botMarkup.js";
import { queueUpdate, type BotAccount } from "./bots.js";
import { toChatMarkup } from "./botText.js";
import { prisma } from "./prisma.js";

/**
 * Inline mode: someone types "@some_bot words" in any chat, the bot offers results and the picked one
 * is sent by that person. Results stay here, so what is marked as sent through a bot really came from it.
 */

/** How long the person waits for the bot. */
const ANSWER_TIMEOUT_MS = 10_000;
/** A later answer is still taken: the same question often comes again. */
const QUERY_LIFE_MS = 30_000;
const MAX_ANSWERS = 300;
const MAX_TEXT = 4000;

type File = {
  fileUrl: string | null;
  thumbUrl: string | null;
  fileName: string | null;
  fileMime: string | null;
  fileSize: number | null;
  durationSec: number | null;
};
type Content = { type: MessageType; text?: string; latitude?: number; longitude?: number } & Partial<File>;
type Result = {
  id: string;
  kind: string;
  title: string | null;
  description: string | null;
  content: Content;
  replyMarkup?: InlineKeyboard;
};
type Answer = {
  id: string;
  bot: string;
  key: string;
  /** Set when the results are for this person only. */
  userId: string | null;
  freshUntil: number;
  results: Result[];
  nextOffset: string;
};

type Query = { botId: string; userId: string; key: string; settle: (answer: Answer | null) => void };

const queries = new Map<string, Query>();
/** What each person is asking now; a new question ends the one before. */
const asking = new Map<string, () => void>();
/** Oldest first. */
const answers = new Map<string, Answer>();

type Person = Parameters<typeof person>[0] & { id: string };

/** Asks the bot and waits for its results; null when it did not answer. */
export async function askInline(
  bot: { userId: string; allowedUpdates: string[] },
  user: Person,
  query: string,
  offset: string,
  onCancel: (cancel: () => void) => void
): Promise<Answer | null> {
  asking.get(user.id)?.();
  const key = JSON.stringify([bot.userId, query, offset]);
  const now = Date.now();
  for (const known of answers.values()) {
    if (known.key === key && known.freshUntil > now && (known.userId ?? user.id) === user.id) return known;
  }

  const id = String(crypto.randomInt(2 ** 47));
  let settle: Query["settle"] = () => {};
  const answered = new Promise<Answer | null>((resolve) => (settle = resolve));
  const cancel = () => settle(null);
  queries.set(id, { botId: bot.userId, userId: user.id, key, settle });
  setTimeout(() => queries.delete(id), QUERY_LIFE_MS).unref();
  asking.set(user.id, cancel);
  onCancel(cancel);
  const timer = setTimeout(cancel, ANSWER_TIMEOUT_MS);
  try {
    const update = await queueUpdate(bot, "inline_query", {
      payload: { id, from: person(user), query, offset }
    });
    if (!update) return null;
    const answer = await answered;
    // Nobody waits for it any more, so a bot that is switched on later need not see it.
    if (!answer) await prisma.botUpdate.deleteMany({ where: { id: update.id } });
    return answer;
  } finally {
    clearTimeout(timer);
    if (asking.get(user.id) === cancel) asking.delete(user.id);
  }
}

/** The shape the apps show. */
export const answerForClients = (answer: Answer) => ({
  answerId: answer.id,
  nextOffset: answer.nextOffset || null,
  results: answer.results.map(({ id, kind, title, description, content }) => ({
    id,
    kind,
    title: title ?? content.fileName ?? content.text?.slice(0, 80) ?? null,
    description,
    imageUrl:
      content.thumbUrl ?? (content.fileMime?.startsWith("image/") ? content.fileUrl : null) ?? null
  }))
});

const picked = z.object({
  recipientId: z.unknown(),
  groupId: z.unknown(),
  replyToId: z.unknown(),
  inline: z.object({ answerId: z.string(), resultId: z.string() })
});

/**
 * A message to send may name a result instead of carrying its own content. Undefined: it does not;
 * null: the result is gone.
 */
export function pickInlineResult(userId: string, payload: unknown) {
  if (!payload || typeof payload !== "object" || !("inline" in payload)) return undefined;
  const wanted = picked.safeParse(payload);
  if (!wanted.success) return null;
  const { inline, ...target } = wanted.data;
  const answer = answers.get(inline.answerId);
  const result = answer?.results.find((r) => r.id === inline.resultId);
  if (!answer || !result || (answer.userId ?? userId) !== userId) return null;
  return {
    message: { ...target, ...result.content },
    extra: { viaBot: answer.bot, replyMarkup: result.replyMarkup }
  };
}

// ── answerInlineQuery ──

const yes = z.preprocess((value) => value === true || value === "true", z.boolean());

export const answerInlineParams = z.object({
  inline_query_id: z.string().max(64),
  results: z.preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    },
    z.array(z.record(z.unknown())).max(50)
  ),
  cache_time: z.coerce.number().int().min(0).default(300),
  is_personal: yes,
  next_offset: z.string().max(64).default("")
});

const resultShape = z.object({
  type: z.string(),
  id: z.coerce.string().min(1).max(64),
  title: z.string().trim().max(256).optional(),
  description: z.string().trim().max(512).optional(),
  caption: z.string().max(1024).optional(),
  parse_mode: z.string().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  reply_markup: z.record(z.unknown()).optional(),
  input_message_content: z
    .object({
      message_text: z.string().optional(),
      parse_mode: z.string().optional(),
      latitude: z.number().min(-90).max(90).optional(),
      longitude: z.number().min(-180).max(180).optional()
    })
    .optional()
});

const FILE_KINDS = ["photo", "gif", "document", "video", "audio", "voice"];

type FindFile = (bot: BotAccount, fileId: unknown) => Promise<File>;

function textContent(text: string, parseMode?: string): Content {
  const formatted = toChatMarkup(text, parseMode).trim();
  if (!formatted) throw badRequest("message text is empty");
  if (formatted.length > MAX_TEXT) throw badRequest("message is too long");
  return { type: MessageType.TEXT, text: formatted };
}

async function toResult(bot: BotAccount, raw: Record<string, unknown>, findFile: FindFile): Promise<Result> {
  const parsed = resultShape.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw badRequest(`wrong inline result, ${issue.path.join(".")}: ${issue.message}`);
  }
  const p = parsed.data;
  const { inline } = parseMarkup(p.reply_markup);
  if (inline?.inline_keyboard.flat().some((button) => button.callback_data !== undefined)) {
    throw badRequest("callback_data buttons are not supported in inline results, use url or copy_text");
  }

  let content: Content | undefined;
  if (FILE_KINDS.includes(p.type)) {
    const field = `${p.type}_file_id`;
    if (!raw[field]) throw badRequest(`only results with ${field} are supported, files by URL are not`);
    const { fileUrl, thumbUrl, fileName, fileMime, fileSize, durationSec } = await findFile(bot, raw[field]);
    content = {
      type: p.type === "voice" ? MessageType.VOICE : MessageType.FILE,
      text: p.caption ? toChatMarkup(p.caption, p.parse_mode).trim() || undefined : undefined,
      fileUrl, thumbUrl, fileName, fileMime, fileSize, durationSec
    };
  } else if (p.type === "location") {
    content = { type: MessageType.LOCATION, latitude: p.latitude, longitude: p.longitude };
  } else if (p.type !== "article") {
    throw badRequest(`inline results of type ${p.type} are not supported`);
  }

  const instead = p.input_message_content;
  if (instead?.message_text !== undefined) content = textContent(instead.message_text, instead.parse_mode);
  else if (instead) content = { type: MessageType.LOCATION, latitude: instead.latitude, longitude: instead.longitude };
  if (!content) throw badRequest("an article needs input_message_content");
  if (content.type === MessageType.LOCATION && (content.latitude === undefined || content.longitude === undefined)) {
    throw badRequest("a location needs latitude and longitude");
  }
  if (p.type === "article" && !p.title) throw badRequest("an article needs a title");

  return {
    id: p.id,
    kind: p.type,
    title: p.title || null,
    description: p.description || null,
    // The rules for messages know of missing fields, not of empty ones.
    content: Object.fromEntries(Object.entries(content).filter(([, value]) => value != null)) as Content,
    replyMarkup: inline?.inline_keyboard.length ? inline : undefined
  };
}

export async function answerInline(
  bot: BotAccount,
  p: z.output<typeof answerInlineParams>,
  findFile: FindFile
) {
  const query = queries.get(p.inline_query_id);
  if (!query || query.botId !== bot.id) {
    throw badRequest("query is too old and response timeout expired or query ID is invalid");
  }
  const results: Result[] = [];
  for (const raw of p.results) results.push(await toResult(bot, raw, findFile));
  if (new Set(results.map((r) => r.id)).size !== results.length) throw badRequest("RESULT_ID_DUPLICATE");

  const answer: Answer = {
    id: crypto.randomUUID(),
    bot: bot.username ?? "",
    key: query.key,
    userId: p.is_personal ? query.userId : null,
    freshUntil: Date.now() + Math.min(p.cache_time, 3600) * 1000,
    results,
    nextOffset: p.next_offset
  };
  answers.set(answer.id, answer);
  if (answers.size > MAX_ANSWERS) answers.delete(answers.keys().next().value!);
  queries.delete(p.inline_query_id);
  query.settle(answer);
}
