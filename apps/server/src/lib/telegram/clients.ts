import type { TelegramContact } from "@prisma/client";
import { Long, MemoryStorage, TelegramClient, tl } from "@mtcute/node";
import { env } from "../../config/env.js";

const { TELEGRAM_API_ID: apiId, TELEGRAM_API_HASH: apiHash, TELEGRAM_SESSION_KEY: sessionKey } = env;

/** Null when the server has no Telegram keys: then nobody can link an account. */
export const telegramKeys = apiId && apiHash && sessionKey ? { apiId, apiHash, sessionKey } : null;

/** The linked Telegrams that are running now, by the user's id. */
export const clients = new Map<string, TelegramClient>();

/** The session is kept in memory: on disk it would lie unencrypted. */
export function newClient({ apiId, apiHash }: NonNullable<typeof telegramKeys>) {
  return new TelegramClient({
    apiId,
    apiHash,
    storage: new MemoryStorage(),
    logLevel: 1,
    initConnectionOptions: { deviceModel: "Chat server", appVersion: "1.0" }
  });
}

export const inputPeer = (contact: Pick<TelegramContact, "telegramId" | "accessHash">): tl.RawInputPeerUser => ({
  _: "inputPeerUser",
  userId: Number(contact.telegramId),
  accessHash: Long.fromString(contact.accessHash)
});

const SIGNED_OUT = [
  "AUTH_KEY_UNREGISTERED",
  "AUTH_KEY_INVALID",
  "AUTH_KEY_DUPLICATED",
  "SESSION_REVOKED",
  "SESSION_EXPIRED",
  "USER_DEACTIVATED",
  "USER_DEACTIVATED_BAN"
];

/** Telegram has ended the session, for example from the phone's list of devices. */
export const isSignedOut = (error: unknown) => tl.RpcError.is(error) && SIGNED_OUT.includes(error.text);

const REASONS: [RegExp, string][] = [
  [/^(FLOOD_WAIT|SLOWMODE_WAIT)/, "Telegram juda tez yozilayotganini aytdi. Birozdan keyin urinib ko'ring."],
  [/^PEER_FLOOD/, "Telegram hisobingizni notanishlarga yozishdan vaqtincha chekladi."],
  [/^YOU_BLOCKED_USER/, "Bu odamni Telegram'da bloklagansiz."],
  [/^(USER_IS_BLOCKED|USER_PRIVACY_RESTRICTED|PRIVACY_PREMIUM_REQUIRED|ALLOW_PAYMENT_REQUIRED)/, "Bu odam Telegram'da sizdan xabar qabul qilmaydi."],
  [/^(INPUT_USER_DEACTIVATED|PEER_ID_INVALID|USER_ID_INVALID)/, "Bu Telegram hisobi topilmadi."],
  [/^API_ID/, "Serverdagi Telegram kalitlari noto'g'ri."]
];

/** What to tell the user about an error of Telegram. */
export function explain(error: unknown): string {
  if (isSignedOut(error)) return "Telegram hisobingiz uzilgan. Sozlamalardan qayta ulang.";
  const text = tl.RpcError.is(error) ? error.text : "";
  return REASONS.find(([pattern]) => pattern.test(text))?.[1] ?? "Telegram bilan aloqada xatolik. Keyinroq urinib ko'ring.";
}
