import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { env } from "../config/env.js";
import { messageInclude, toUpdate, type FullUpdate } from "./botFormat.js";
import { botUpdates } from "./bots.js";
import { prisma } from "./prisma.js";

/**
 * Posts updates to the address a bot has given, one at a time and in order. Anyone can create a bot,
 * so the address must never lead into this machine or its private networks.
 */

const TIMEOUT_MS = 20_000;
const MAX_RETRY_SECONDS = 300;
const MAX_ANSWER_BYTES = 256 * 1024;
const PORTS = ["", "443", "80", "88", "8443"];

const blocked4 = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]
] as const) {
  blocked4.addSubnet(address, prefix);
}
// Of IPv6 only ordinary public addresses are let through, without those that wrap an IPv4 one.
const public6 = new net.BlockList();
public6.addSubnet("2000::", 3, "ipv6");
const blocked6 = new net.BlockList();
blocked6.addSubnet("2001::", 23, "ipv6");
blocked6.addSubnet("2001:db8::", 32, "ipv6");
blocked6.addSubnet("2002::", 16, "ipv6");

export const isPublicAddress = (address: string) =>
  net.isIPv4(address)
    ? !blocked4.check(address)
    : public6.check(address, "ipv6") && !blocked6.check(address, "ipv6");

const reserved = () => new Error("IP address is reserved");
const hostOf = (url: URL) => url.hostname.replace(/^\[|\]$/g, "");

/** Checks the very address the connection then goes to, so a changed DNS answer can't slip past. */
const safeLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "");
    if (!env.BOT_WEBHOOK_ALLOW_LOCAL && !addresses.every((a) => isPublicAddress(a.address))) {
      return callback(reserved(), "");
    }
    if (options.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
};

/** Throws with the reason when a webhook can't be set to this address. */
export async function checkWebhookUrl(value: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("invalid webhook URL");
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error("invalid webhook URL");
  if (url.username || url.password) throw new Error("credentials in the URL are not allowed");
  if (env.BOT_WEBHOOK_ALLOW_LOCAL) return url.href;
  if (url.protocol !== "https:") throw new Error("an HTTPS URL must be provided for webhook");
  if (!PORTS.includes(url.port)) {
    throw new Error("Webhook can be set up only on ports 80, 88, 443 or 8443");
  }
  const host = hostOf(url);
  const addresses = net.isIP(host)
    ? [{ address: host }]
    : await dns.promises.lookup(host, { all: true }).catch(() => {
        throw new Error("Failed to resolve host");
      });
  if (!addresses.every((a) => isPublicAddress(a.address))) throw reserved();
  return url.href;
}

function post(url: string, secret: string | null, body: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    // No lookup happens for a bare address, so it is checked here.
    const host = hostOf(target);
    if (!env.BOT_WEBHOOK_ALLOW_LOCAL && net.isIP(host) && !isPublicAddress(host)) return reject(reserved());

    // Redirects are not followed: they could lead anywhere.
    const request = (target.protocol === "https:" ? https : http).request(
      target,
      {
        method: "POST",
        lookup: safeLookup,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(body),
          ...(secret && { "x-telegram-bot-api-secret-token": secret })
        }
      },
      (response) => {
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_ANSWER_BYTES) request.destroy(new Error("the answer is too long"));
          else chunks.push(chunk);
        });
        response.on("end", () =>
          resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString() })
        );
        response.on("error", reject);
      }
    );
    request.on("error", reject);
    request.end(body);
  });
}

type Sender = { running: boolean; again: boolean; failures: number; timer?: NodeJS.Timeout };

type WebhookHandlers = {
  onDelivered: (botId: string, updates: FullUpdate[]) => void;
  /** The webhook's answer may itself be a method call. */
  onAnswer: (botId: string, params: Record<string, unknown>) => Promise<void>;
};

export function startWebhooks({ onDelivered, onAnswer }: WebhookHandlers) {
  const senders = new Map<string, Sender>();

  /** False when there is nothing more to send now. */
  async function deliverNext(botId: string, sender: Sender): Promise<boolean> {
    const bot = await prisma.bot.findUnique({ where: { userId: botId } });
    if (!bot?.webhookUrl) return false;
    const update = await prisma.botUpdate.findFirst({
      where: { botId },
      orderBy: { id: "asc" },
      include: { message: { include: messageInclude } }
    });
    if (!update) return false;

    let answer: string;
    try {
      const response = await post(bot.webhookUrl, bot.webhookSecret, JSON.stringify(await toUpdate(update)));
      if (response.status < 200 || response.status > 299) {
        throw new Error(`Wrong response from the webhook: ${response.status}`);
      }
      answer = response.body;
    } catch (error) {
      sender.failures += 1;
      const text = error instanceof Error ? error.message : String(error);
      await prisma.bot.updateMany({
        where: { userId: botId, webhookUrl: bot.webhookUrl },
        data: { webhookError: text.slice(0, 300), webhookErrorAt: new Date() }
      });
      const wait = Math.min(2 ** sender.failures, MAX_RETRY_SECONDS);
      sender.timer = setTimeout(() => pump(botId), wait * 1000);
      return false;
    }

    sender.failures = 0;
    await prisma.botUpdate.deleteMany({ where: { id: update.id } });
    onDelivered(botId, [update]);
    try {
      const params: unknown = JSON.parse(answer);
      if (params && typeof params === "object" && "method" in params) {
        await onAnswer(botId, params as Record<string, unknown>);
      }
    } catch {
      // Most webhooks answer with nothing or plain "ok".
    }
    return true;
  }

  function pump(botId: string) {
    const sender: Sender = senders.get(botId) ?? { running: false, again: false, failures: 0 };
    senders.set(botId, sender);
    if (sender.running) {
      sender.again = true;
      return;
    }
    clearTimeout(sender.timer);
    sender.timer = undefined;
    sender.running = true;
    void (async () => {
      try {
        do {
          sender.again = false;
          while (await deliverNext(botId, sender));
        } while (sender.again && !sender.timer);
      } catch (error) {
        console.error("[Bots] Webhook xatosi:", error);
        sender.timer = setTimeout(() => pump(botId), 30_000);
      } finally {
        sender.running = false;
        if (!sender.timer) senders.delete(botId);
      }
    })();
  }

  // While a failed delivery waits for its turn, new updates just join the queue.
  botUpdates.on("queued", (botId: string) => {
    if (!senders.get(botId)?.timer) pump(botId);
  });

  prisma.bot
    .findMany({ where: { webhookUrl: { not: null }, updates: { some: {} } }, select: { userId: true } })
    .then((bots) => bots.forEach((bot) => pump(bot.userId)))
    .catch((error) => console.error("[Bots] Webhooklarni boshlab bo'lmadi:", error));

  return {
    /** The address has changed: forget past failures and try at once. */
    restart(botId: string) {
      const sender = senders.get(botId);
      if (sender) sender.failures = 0;
      pump(botId);
    }
  };
}
