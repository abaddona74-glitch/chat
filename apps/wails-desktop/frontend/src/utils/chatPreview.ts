import type { LastMessage } from "../types";
import { captionOf, isImageFile, isSticker, isVideoFile, parseCallLogMessage } from "./messageUtils";

const WEEKDAYS = ["Yak", "Dush", "Sesh", "Chor", "Pay", "Jum", "Shan"];

/** Message text without mention ids, formatting marks and line breaks. */
export function plainText(text: string): string {
  return text
    .replace(/@\[([^\]]+)\]\([^)]+\)/g, "@$1")
    .replace(/\[([^\]]+)\]\(https?:[^)]+\)/g, "$1")
    .replace(/\*\*|~~|\|\||__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function contentOf(message: LastMessage): string {
  if (message.type === "VOICE") return "Ovozli xabar";
  if (message.type === "LOCATION") return "Joylashuv";
  if (message.type === "FILE") {
    if (isSticker(message)) return message.fileName?.replace(/\.\w+$/, "") ?? "Stiker";
    const caption = plainText(captionOf(message));
    const kind = isImageFile(message) ? "Rasm" : isVideoFile(message) ? "Video" : "";
    if (caption) return `${kind || "Fayl"}: ${caption}`;
    return kind || message.fileName || "Fayl";
  }
  const raw = message.text ?? "";
  const call = parseCallLogMessage(raw);
  if (call) return call.isMissed ? "Javobsiz qo'ng'iroq" : "Qo'ng'iroq";
  return plainText(raw) || "Xabar";
}

/** One line for the chat list. `senderName` is passed only for groups. */
export function chatPreview(
  message: LastMessage,
  currentUserId: string,
  senderName?: string,
): string {
  const content = contentOf(message);
  if (message.isService) return content;
  if (message.senderId === currentUserId) return `Siz: ${content}`;
  return senderName ? `${senderName}: ${content}` : content;
}

/** Time in the chat list: today 14:05, then "Kecha", a weekday, or a date. */
export function chatListTime(createdAt: string): string {
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const days = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
      86400000,
  );
  const two = (n: number) => String(n).padStart(2, "0");
  if (days <= 0) return `${two(d.getHours())}:${two(d.getMinutes())}`;
  if (days === 1) return "Kecha";
  if (days < 7) return WEEKDAYS[d.getDay()];
  return `${two(d.getDate())}.${two(d.getMonth() + 1)}.${two(d.getFullYear() % 100)}`;
}
