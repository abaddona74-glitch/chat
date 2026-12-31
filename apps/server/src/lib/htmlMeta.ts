const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|(amp|lt|gt|quot|apos));/gi, (whole, dec, hex, name) => {
    if (name) return NAMED[name.toLowerCase()];
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

/** A quoted attribute; the other kind of quote may stand inside it, as in "qo'ng'iroq". */
const QUOTED = `(?:"([^"]*)"|'([^']*)')`;

/** The content of `<meta property="…">` or `<meta name="…">`. */
export function readMeta(html: string, property: string): string | null {
  for (const key of ["property", "name"]) {
    const named = `${key}=["']${property}["']`;
    for (const pattern of [`<meta[^>]*${named}[^>]*content=${QUOTED}`, `<meta[^>]*content=${QUOTED}[^>]*${named}`]) {
      const match = new RegExp(pattern, "i").exec(html);
      const content = match?.[1] ?? match?.[2];
      if (content) return decode(content);
    }
  }
  return null;
}

export function readTitle(html: string): string | null {
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1];
  return title ? decode(title) : null;
}
