import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { monitorEventLoopDelay } from "node:perf_hooks";
import type { Incident } from "@prisma/client";
import { env } from "../config/env.js";
import { subscribeLogs } from "./monitor.js";
import { prisma } from "./prisma.js";

/** Gathers the errors of the server and of the apps, one row for each kind. Cardinal reports them. */

/** Log lines about the watching itself, which must not be watched. */
export const OWN_LOG = "[Cardinal]";

const FLUSH_MS = 5_000;
/** While the database is away, asking it all the time only fills the log. */
const RETRY_MS = 30_000;
const NOTICE_GAP_MS = 60_000;
const REMIND_MS = 24 * 60 * 60 * 1000;
const KEEP_DAYS = 30;
/** A flood of different errors must not fill the memory or the table. */
const MAX_WAITING = 100;
const MAX_ROWS = 500;
const HEALTH_MS = 5 * 60 * 1000;
const MIN_FREE = 0.1;
const MAX_FREEZE_MS = 5_000;

export type IncidentSource = "server" | "desktop" | "mobile" | "web";
type Waiting = { source: IncidentSource; title: string; detail: string; version: string | null; count: number; lastAt: Date };

/** Errors can quote addresses and requests; what opens a door must not be kept. */
export const withoutSecrets = (text: string) =>
  text
    .replace(/\u0000/g, "")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[token]")
    .replace(/\b(Bearer|Basic)\s+[^\s"',]+/gi, "$1 [token]")
    .replace(/\b\d+:[\w-]{20,}/g, "[bot token]")
    .replace(/(\w+:\/\/)[^\s/@]+@/g, "$1[login]@")
    .replace(/((?:password|passwd|secret|token|api_?key|code)["']?\s*[=:]\s*["']?)[^\s"'&,}]+/gi, "$1[...]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]");

/** The message without the stack: its first line and, when Prisma explains itself at length, the last. */
function titleOf(text: string) {
  const lines = text.split(/\n\s+at /)[0].split("\n").map((line) => line.trim()).filter(Boolean);
  const [first = "Noma'lum xato", last] = [lines[0], lines.length > 1 ? lines[lines.length - 1] : undefined];
  return (last ? `${first} ${last}` : first).slice(0, 300);
}

/** The same error has other ids, numbers and times on another day. */
const shapeOf = (title: string) =>
  title
    .replace(/\b(?=\w*\d)[a-z0-9]{16,}\b/gi, "ID")
    .replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, "ID")
    .replace(/\d+/g, "N");

const waiting = new Map<string, Waiting>();

export function recordIncident(source: IncidentSource, text: string, version: string | null = null, lastAt = new Date()) {
  const detail = withoutSecrets(text).trim().slice(0, 8000);
  const title = titleOf(detail);
  const fingerprint = createHash("sha256").update(`${source}\n${shapeOf(title)}`).digest("hex").slice(0, 32);
  const same = waiting.get(fingerprint);
  if (!same && waiting.size >= MAX_WAITING) return;
  waiting.set(fingerprint, { source, title, detail, version, count: (same?.count ?? 0) + 1, lastAt });
}

async function save(fingerprint: string, item: Waiting) {
  const { count, ...latest } = item;
  const known = await prisma.incident.findUnique({ where: { fingerprint } });
  if (!known) {
    if ((await prisma.incident.count()) >= MAX_ROWS) return;
    await prisma.incident.create({ data: { ...latest, fingerprint, count, firstAt: item.lastAt } });
    return;
  }
  const back = known.status === "DONE";
  const remind = known.status === "OPEN" && !!known.noticedAt && Date.now() - known.noticedAt.getTime() > REMIND_MS;
  await prisma.incident.update({
    where: { fingerprint },
    data: { ...latest, count: { increment: count }, ...(back && { status: "OPEN" }), ...((back || remind) && { notice: true }) }
  });
}

/** Keeps what could not be saved: an error of the database can only be written once it is back. */
async function flush() {
  for (const [fingerprint, item] of [...waiting]) {
    await save(fingerprint, item);
    const now = waiting.get(fingerprint)!;
    if (now === item) waiting.delete(fingerprint);
    else waiting.set(fingerprint, { ...now, count: now.count - item.count });
  }
}

// ── What the server cannot tell while it dies ──

const crashFile = path.resolve(process.cwd(), "last-crash.txt");
const runningFile = path.resolve(process.cwd(), "running.pid");

function readLastEnd() {
  try {
    const crash = fs.existsSync(crashFile) && fs.readFileSync(crashFile, "utf8");
    if (crash) recordIncident("server", `Server qulab, qayta ishga tushdi: ${crash}`, null, fs.statSync(crashFile).mtime);
    // Left behind only when the process was killed, for example for want of memory.
    else if (fs.existsSync(runningFile)) recordIncident("server", "Server to'satdan to'xtab, qayta ishga tushdi. Xotira yetmagan bo'lishi mumkin.");
    fs.rmSync(crashFile, { force: true });
    fs.writeFileSync(runningFile, String(process.pid));
  } catch (error) {
    console.error(OWN_LOG, "Oldingi to'xtash sababi o'qilmadi:", error);
  }
}

function watchTheEnd() {
  // Only looks on: the process still dies as it would, and systemd starts it again.
  process.on("uncaughtExceptionMonitor", (error) => {
    try {
      const text = error instanceof Error ? error.stack || error.message : String(error);
      fs.writeFileSync(crashFile, withoutSecrets(text).slice(0, 8000), { mode: 0o600 });
    } catch {
      // Dying anyway.
    }
  });
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      fs.rmSync(runningFile, { force: true });
      process.kill(process.pid, signal);
    });
  }
}

const loopDelay = monitorEventLoopDelay({ resolution: 100 });

async function checkHealth() {
  const disk = await fs.promises.statfs(path.resolve(process.cwd(), env.UPLOAD_DIR));
  const freeDisk = disk.bavail / disk.blocks;
  if (freeDisk < MIN_FREE) recordIncident("server", `Diskda joy tugayapti: ${Math.round(freeDisk * 100)}% bo'sh`);
  const freeMemory = os.freemem() / os.totalmem();
  if (freeMemory < MIN_FREE) recordIncident("server", `Serverda xotira tugayapti: ${Math.round(freeMemory * 100)}% bo'sh`);
  const freeze = loopDelay.max / 1e6;
  loopDelay.reset();
  if (freeze > MAX_FREEZE_MS) recordIncident("server", `Server ${Math.round(freeze / 1000)} soniya qotib qoldi`);
}

/** Listens from the very start, so errors before Cardinal is ready are not lost. */
export function collectIncidents() {
  subscribeLogs((line) => {
    if (line.level === "error" && !line.text.startsWith(OWN_LOG)) recordIncident("server", line.text);
  });
  // On Windows, where it is only developed, every restart looks like a kill.
  if (process.platform !== "win32") readLastEnd();
  watchTheEnd();
  loopDelay.enable();
}

/** Saves what was gathered and calls `tell` with the new ones, once a minute at most. */
export function reportIncidents(tell: (incidents: Incident[]) => Promise<void>) {
  const fail = (error: unknown) => console.error(OWN_LOG, error);
  let busy = false;
  let toldAt = 0;
  let resumeAt = 0;
  let cleanedAt = 0;
  const tick = async () => {
    await flush();
    if (Date.now() - toldAt >= NOTICE_GAP_MS) {
      const fresh = await prisma.incident.findMany({ where: { notice: true, status: "OPEN" }, orderBy: { id: "asc" } });
      if (fresh.length) {
        toldAt = Date.now();
        await tell(fresh);
        await prisma.incident.updateMany({
          where: { id: { in: fresh.map((i) => i.id) } },
          data: { notice: false, noticedAt: new Date() }
        });
      }
    }
    if (Date.now() - cleanedAt > REMIND_MS) {
      cleanedAt = Date.now();
      const old = new Date(Date.now() - KEEP_DAYS * REMIND_MS);
      await prisma.incident.deleteMany({ where: { status: { not: "MUTED" }, lastAt: { lt: old } } });
    }
  };
  setInterval(() => {
    if (busy || Date.now() < resumeAt) return;
    busy = true;
    void tick()
      .catch((error) => {
        resumeAt = Date.now() + RETRY_MS;
        fail(error);
      })
      .finally(() => (busy = false));
  }, FLUSH_MS).unref();
  setInterval(() => void checkHealth().catch(fail), HEALTH_MS).unref();
}
