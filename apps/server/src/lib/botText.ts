/**
 * Chat clients draw this markup: **bold**, *italic*, __underline__, ~~strike~~, `code`, ||spoiler||,
 * [link](url). Bots send HTML or Telegram's Markdown, so it is translated here.
 */
export class BotTextError extends Error {}

const HTML_TAGS: Record<string, string> = {
  b: "**", strong: "**", i: "*", em: "*", u: "__", ins: "__", s: "~~", strike: "~~", del: "~~",
  code: "`", "tg-spoiler": "||"
};

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

const decode = (text: string) =>
  text.replace(/&(#x?[\da-f]+|\w+);/gi, (whole, name: string) => {
    if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? whole;
    const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

function fromHtml(html: string): string {
  const open: { tag: string; close: string }[] = [];
  let out = "";
  let last = 0;
  for (const m of html.matchAll(/<(\/?)([a-z][\w-]*)((?:\s[^<>]*)?)>/gi)) {
    out += decode(html.slice(last, m.index));
    last = m.index + m[0].length;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      const top = open.pop();
      if (top?.tag !== tag) {
        throw new BotTextError(`can't parse entities: unexpected end tag "${tag}"`);
      }
      out += top.close;
    } else if (tag === "a") {
      const href = /href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[3]);
      const url = decode(href?.[1] ?? href?.[2] ?? "");
      const isWeb = /^https?:\/\/[^\s)]+$/.test(url);
      out += isWeb ? "[" : "";
      open.push({ tag, close: isWeb ? `](${url})` : "" });
    } else if (tag === "pre" || tag === "blockquote") {
      open.push({ tag, close: "" });
    } else if (HTML_TAGS[tag]) {
      out += HTML_TAGS[tag];
      open.push({ tag, close: HTML_TAGS[tag] });
    } else {
      throw new BotTextError(`can't parse entities: unsupported start tag "${tag}"`);
    }
  }
  if (open.length) {
    throw new BotTextError(`can't parse entities: can't find end tag for "${open.pop()!.tag}"`);
  }
  return out + decode(html.slice(last));
}

/** In both Telegram dialects one star is bold and one underscore is italic. */
function fromMarkdown(text: string): string {
  const pattern =
    /\\([^\w\s])|(`[^`\n]+`)|(\[[^\]\n]+\]\([^\s)]+\))|(__|\|\|)|\*([^*\n]+)\*|_([^_\n]+)_|~([^~\n]+)~/g;
  return text.replace(pattern, (whole, escaped, code, link, pair, bold, italic, strike) => {
    if (escaped) return escaped;
    if (bold) return `**${fromMarkdown(bold)}**`;
    if (italic) return `*${fromMarkdown(italic)}*`;
    if (strike) return `~~${fromMarkdown(strike)}~~`;
    return code ?? link ?? pair ?? whole;
  });
}

export function toChatMarkup(text: string, parseMode?: string): string {
  switch (parseMode?.toLowerCase()) {
    case undefined:
    case "":
      return text;
    case "html":
      return fromHtml(text);
    case "markdown":
    case "markdownv2":
      return fromMarkdown(text);
    default:
      throw new BotTextError("unsupported parse_mode");
  }
}
