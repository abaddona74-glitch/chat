import type { InlineButton } from "./botMarkup.js";

/** How Cardinal writes. */

export type Reply = string | { text: string; buttons: InlineButton[][] };

export const when = (date: Date) =>
  date.toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short" });

/** Text that came from outside must not make links. */
export const withoutLinks = (text: string) => text.replace(/\w+:\/\/|\bwww\./gi, "");

/** Shown as code: an app may send anything as its error, and it must not turn into links or bold text. */
export const asCode = (text: string) => `\`${withoutLinks(text.replace(/`/g, "'").replace(/\s+/g, " "))}\``;
