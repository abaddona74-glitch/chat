const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|(amp|lt|gt|quot|apos));/gi, (whole, dec, hex, name) => {
    if (name) return NAMED[name.toLowerCase()];
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

/** An attribute; the other kind of quote may stand inside it, as in "qo'ng'iroq". */
const ATTRIBUTE = /[\s/]*([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/y;

/** The page is a stranger's: one pass over each tag, as a pattern over the whole page can take minutes. */
function* metaTags(html: string) {
  for (const tag of html.split(/<meta(?=[\s/])/i).slice(1)) {
    const attributes: Record<string, string> = {};
    ATTRIBUTE.lastIndex = 0;
    for (let match; (match = ATTRIBUTE.exec(tag)); ) {
      attributes[match[1].toLowerCase()] ??= match[2] ?? match[3] ?? match[4] ?? "";
    }
    yield attributes;
  }
}

/** The content of `<meta property="…">` or `<meta name="…">`. */
export function readMeta(html: string, property: string): string | null {
  const tags = [...metaTags(html)];
  for (const key of ["property", "name"]) {
    const content = tags.find((tag) => tag[key]?.toLowerCase() === property && tag.content)?.content;
    if (content) return decode(content);
  }
  return null;
}

export function readTitle(html: string): string | null {
  const title = /<title[^<>]*>([^<]*)<\/title>/i.exec(html)?.[1];
  return title ? decode(title) : null;
}
