import { z } from "zod";

export class BotMarkupError extends Error {}

export type InlineButton = {
  text: string;
  url?: string;
  callback_data?: string;
  copy_text?: { text: string };
};
export type InlineKeyboard = { inline_keyboard: InlineButton[][] };
/** A keyboard under the composer: pressing a button sends its text. */
export type ReplyKeyboard = {
  keyboard: string[][];
  one_time_keyboard: boolean;
  input_field_placeholder?: string;
};

/** What reply_markup asks for; a missing part means "leave as it is". */
export type Markup = { inline?: InlineKeyboard; keyboard?: ReplyKeyboard | null };

const MAX_BUTTONS = 100;
const label = z.string().trim().min(1).max(256);

const inlineButton = z.object({
  text: label,
  url: z.string().max(2048).optional(),
  callback_data: z.string().optional(),
  copy_text: z.object({ text: z.string().min(1).max(256) }).optional()
});

const replyButton = z.union([label, z.object({ text: label }).passthrough()]);

function webAddress(value: string): string {
  try {
    const url = new URL(/^[a-z][\w+.-]*:/i.test(value) ? value : `https://${value}`);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    // Falls through to the error below.
  }
  throw new BotMarkupError("BUTTON_URL_INVALID");
}

function checkCount(rows: unknown[][]) {
  if (rows.reduce((sum, row) => sum + row.length, 0) > MAX_BUTTONS) {
    throw new BotMarkupError("REPLY_MARKUP_TOO_LONG");
  }
}

function parseInlineButton(raw: unknown): InlineButton {
  const button = inlineButton.safeParse(raw);
  if (!button.success) throw new BotMarkupError("wrong button in inline_keyboard");
  const { text, url, callback_data, copy_text } = button.data;
  if ([url, callback_data, copy_text].filter((x) => x !== undefined).length !== 1) {
    throw new BotMarkupError(
      "a button needs exactly one of url, callback_data and copy_text; other kinds are not supported"
    );
  }
  if (url !== undefined) return { text, url: webAddress(url) };
  if (copy_text) return { text, copy_text };
  const bytes = Buffer.byteLength(callback_data!);
  if (bytes < 1 || bytes > 64) throw new BotMarkupError("BUTTON_DATA_INVALID");
  return { text, callback_data };
}

export function parseMarkup(value: Record<string, unknown> | undefined): Markup {
  if (!value) return {};

  if ("inline_keyboard" in value) {
    const rows = z.array(z.array(z.unknown())).safeParse(value.inline_keyboard);
    if (!rows.success) throw new BotMarkupError("inline_keyboard must be an array of arrays");
    checkCount(rows.data);
    return {
      inline: {
        inline_keyboard: rows.data.filter((row) => row.length).map((row) => row.map(parseInlineButton))
      }
    };
  }

  if ("keyboard" in value) {
    const rows = z.array(z.array(replyButton)).safeParse(value.keyboard);
    if (!rows.success) throw new BotMarkupError("wrong button in keyboard");
    checkCount(rows.data);
    const keyboard = rows.data
      .filter((row) => row.length)
      .map((row) =>
        row.map((button) => {
          if (typeof button === "string") return button;
          const special = Object.keys(button).find((key) => /^(request_|web_app$)/.test(key) && button[key]);
          if (special) throw new BotMarkupError(`${special} buttons are not supported`);
          return button.text;
        })
      );
    const placeholder = label.max(64).safeParse(value.input_field_placeholder);
    return {
      keyboard: {
        keyboard,
        one_time_keyboard: value.one_time_keyboard === true,
        ...(placeholder.success && { input_field_placeholder: placeholder.data })
      }
    };
  }

  return value.remove_keyboard === true ? { keyboard: null } : {};
}

/** The database does not keep the order of keys, so the values are compared. */
export function sameButtons(a: InlineKeyboard | null, b: InlineKeyboard | null): boolean {
  const values = (markup: InlineKeyboard | null) =>
    JSON.stringify(
      markup?.inline_keyboard.map((row) =>
        row.map((x) => [x.text, x.url, x.callback_data, x.copy_text?.text])
      ) ?? null
    );
  return values(a) === values(b);
}
