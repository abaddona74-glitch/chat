import fs from "node:fs";
import path from "node:path";
import type { Server } from "socket.io";

/** Versions of the apps, and telling running ones to update. */

export const updatesDir = path.resolve(process.cwd(), "updates");
export const androidUpdatesDir = path.join(updatesDir, "android");

const VERSION = /^\d+(?:\.\d+){1,3}$/;

/** Empty when it isn't a version. */
export function normalizeVersion(value: unknown): string {
  const version = typeof value === "string" ? value.trim().replace(/^v/i, "") : "";
  return VERSION.test(version) ? version : "";
}

export function compareVersions(left: string, right: string): number {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] || 0) - (b[i] || 0);
    if (difference) return Math.sign(difference);
  }
  return 0;
}

function latestVersion(dir: string): string {
  try {
    return normalizeVersion(JSON.parse(fs.readFileSync(path.join(dir, "version.json"), "utf-8")).version);
  } catch {
    return "";
  }
}

export const latestVersions = (): Record<string, string> => ({
  desktop: latestVersion(updatesDir),
  mobile: latestVersion(androidUpdatesDir)
});

export type Device = { userId: string; type: string; version: string; outdated: boolean };

/** Every connected app; one person can have several. */
export function connectedDevices(io: Server): Device[] {
  const latest = latestVersions();
  return [...io.sockets.sockets.values()].map(({ data }) => {
    const type = String(data.clientType || "web");
    const version = normalizeVersion(data.clientVersion);
    const newest = latest[type];
    return {
      userId: String(data.userId),
      type,
      version,
      outdated: Boolean(newest && version && compareVersions(version, newest) < 0)
    };
  });
}

// The app checks for an update itself, which may take it 10 seconds.
const REPLY_MS = 15000;
const REPLIES = ["latest", "updating", "waiting", "asked", "failed"] as const;
export type UpdateResult = (typeof REPLIES)[number] | "no-reply";

/** Tells the apps of one person, or of everybody, to update now. Apps before 2.3.71 don't reply. */
export async function orderUpdates(io: Server, byUserId: string, target: { userId: string } | "all") {
  const sockets = [...io.sockets.sockets.values()].filter(
    ({ data }) =>
      ["desktop", "mobile"].includes(data.clientType) && (target === "all" || data.userId === target.userId)
  );
  console.info("[Update] ordered", {
    by: byUserId,
    userId: target === "all" ? "all" : target.userId,
    devices: sockets.length
  });
  return Promise.all(
    sockets.map(async (socket) => {
      const reply = await socket
        .timeout(REPLY_MS)
        .emitWithAck("app:update")
        .catch(() => "no-reply");
      const result: UpdateResult = REPLIES.includes(reply) ? reply : "no-reply";
      return { userId: String(socket.data.userId), type: String(socket.data.clientType), result };
    })
  );
}
