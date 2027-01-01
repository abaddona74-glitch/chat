import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { pipeline, type Readable } from "node:stream";
import zlib from "node:zlib";
import { checkBareAddress, guardedLookup, isPublicAddress, PUBLIC_PORTS, type AddressCheck } from "./publicAddress.js";

const TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 5;
/** The tags of a preview stand at the start of a page. */
export const MAX_PAGE_BYTES = 100 * 1024;

type Options = {
  /** Tests let their own local server through. */
  isAllowed?: AddressCheck;
  anyPort?: boolean;
};

function open(url: URL, signal: AbortSignal, { isAllowed = isPublicAddress, anyPort = false }: Options) {
  if (!/^https?:$/.test(url.protocol)) throw new Error("only http and https are allowed");
  if (url.username || url.password) throw new Error("credentials in the URL are not allowed");
  if (!anyPort && !PUBLIC_PORTS.includes(url.port)) throw new Error("the port is not allowed");
  checkBareAddress(url, isAllowed);
  return new Promise<IncomingMessage>((resolve, reject) => {
    (url.protocol === "https:" ? https : http)
      .get(
        url,
        {
          // A shared agent could hand over a connection that was opened without the check.
          agent: false,
          lookup: guardedLookup(isAllowed),
          signal,
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; ChatBot/1.0)",
            Accept: "text/html",
            "Accept-Encoding": "gzip, deflate, br"
          }
        },
        resolve
      )
      .on("error", reject);
  });
}

function unpacked(response: IncomingMessage): Readable {
  const encoding = response.headers["content-encoding"]?.trim().toLowerCase();
  const decoder =
    encoding === "gzip" || encoding === "x-gzip" ? zlib.createGunzip()
    : encoding === "br" ? zlib.createBrotliDecompress()
    : encoding === "deflate" ? zlib.createInflate()
    : null;
  // The reader below gets the errors from the decoder itself.
  return decoder ? pipeline(response, decoder, () => {}) : response;
}

/** The start of the page a link leads to, or null when it isn't a page. Every redirect is checked anew. */
export async function readPage(link: string, options: Options = {}): Promise<string | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(link);
  for (let redirects = 0; ; redirects += 1) {
    const response = await open(url, signal, options);
    const { location } = response.headers;
    if (location && [301, 302, 303, 307, 308].includes(response.statusCode ?? 0)) {
      response.destroy();
      if (redirects === MAX_REDIRECTS) throw new Error("too many redirects");
      url = new URL(location, url);
      continue;
    }
    if (!response.headers["content-type"]?.toLowerCase().includes("text/html")) {
      response.destroy();
      return null;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    // Leaving the loop closes the connection.
    for await (const chunk of unpacked(response) as AsyncIterable<Buffer>) {
      chunks.push(chunk);
      size += chunk.length;
      if (size >= MAX_PAGE_BYTES) break;
    }
    return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, MAX_PAGE_BYTES));
  }
}

/** Remembers answers for a while: at most `maxEntries` of them, none longer than `maxLength`. */
export class PreviewCache {
  private readonly entries = new Map<string, { json: string; until: number }>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries: number,
    private readonly maxLength: number
  ) {}

  get size() {
    return this.entries.size;
  }

  get(url: string): unknown {
    const entry = this.entries.get(url);
    if (!entry) return undefined;
    if (entry.until > Date.now()) return JSON.parse(entry.json);
    this.entries.delete(url);
    return undefined;
  }

  set(url: string, data: unknown) {
    // Kept as text: strings cut out of a page would hold the whole page in memory.
    const json = JSON.stringify(data);
    if (url.length + json.length > this.maxLength) return;
    this.entries.delete(url);
    this.entries.set(url, { json, until: Date.now() + this.ttlMs });
    // A Map keeps the order of insertion, so the first one is the oldest.
    if (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value!);
  }
}
