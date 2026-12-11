import type { PublicUser } from "../types";
import { escapeForRegex } from "../utils/formatters";

export function messageMentionsUser(
  messageText: string,
  me: PublicUser | null,
): boolean {
  if (!messageText || !me) return false;

  const legacyRegex = new RegExp(
    `@\\[[^\\]]+\\]\\(${escapeForRegex(me.id)}\\)`,
  );
  if (legacyRegex.test(messageText)) return true;

  const candidates = [me.username?.trim(), me.displayName?.trim()].filter(
    (v): v is string => Boolean(v),
  );
  for (const candidate of candidates) {
    const tokenRegex = new RegExp(
      `(^|\\s)@${escapeForRegex(candidate)}(?=$|\\s|[.,!?;:])`,
      "i",
    );
    if (tokenRegex.test(messageText)) return true;
  }

  return false;
}
