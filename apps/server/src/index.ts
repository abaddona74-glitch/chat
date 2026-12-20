import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "express-async-errors";
import cors from "cors";
import express from "express";
import { Server } from "socket.io";
import { z } from "zod";
import { env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";
import { authRequired, adminRequired } from "./middleware/auth.js";
import { createMessagesRouter } from "./routes/messages.js";
import { createGroupsRouter } from "./routes/groups.js";
import { authRouter } from "./routes/auth.js";
import { uploadRouter } from "./routes/upload.js";
import { usersRouter } from "./routes/users.js";
import { createFriendsRouter } from "./routes/friends.js";
import { ttsRouter } from "./routes/tts.js";
import { devRouter } from "./routes/dev.js";
import { createBotsRouter } from "./routes/bots.js";
import { createBotApiRouter } from "./routes/botApi.js";
import { startBotUpdateCleanup } from "./lib/bots.js";
import { registerSocketHandlers } from "./socket.js";
import { getRecentEvents, getRecentLogs, getStats, subscribeLogs, subscribeMonitor } from "./lib/monitor.js";
import { sendPushUpdateAvailableToAndroid } from "./lib/push.js";

// Support multiple client origins (desktop + web + dev)
const allowedOrigins = env.CLIENT_URL.split(",").map((o) => o.trim());

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true; // Native Wails, Electron, Mobile app requests don't send Origin
  if (allowedOrigins.includes(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  if (origin.startsWith("wails://") || origin.startsWith("capacitor://") || origin.startsWith("http://wails.localhost")) return true;
  return false;
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingTimeout: 60000,
  pingInterval: 25000,
  cors: {
    origin: (origin, cb) => {
      if (isOriginAllowed(origin)) {
        cb(null, true);
      } else {
        cb(new Error("CORS taqiqlangan"), false);
      }
    },
    credentials: true
  }
});

const uploadDir = path.resolve(process.cwd(), env.UPLOAD_DIR);
fs.mkdirSync(uploadDir, { recursive: true });

app.use(
  cors({
    origin: (origin, cb) => {
      if (isOriginAllowed(origin)) {
        cb(null, true);
      } else {
        cb(new Error("CORS taqiqlangan"), false);
      }
    },
    credentials: true
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(
  "/uploads",
  (_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    next();
  },
  express.static(uploadDir)
);

// Make io accessible to routes via req.app.get("io")
app.set("io", io);

// ── AUTO-UPDATE ENDPOINTS ──
const updatesDir = path.resolve(process.cwd(), "updates");
const androidUpdatesDir = path.join(updatesDir, "android");
const desktopUpdateHistoryDir = path.join(updatesDir, "history");
fs.mkdirSync(updatesDir, { recursive: true });
fs.mkdirSync(androidUpdatesDir, { recursive: true });
fs.mkdirSync(desktopUpdateHistoryDir, { recursive: true });

type DesktopUpdateMetadata = {
  version: string;
  notes: string;
  releasedAt: string;
};

type DesktopUpdateHistoryItem = DesktopUpdateMetadata & {
  isLatest: boolean;
};

const desktopUpdateVersionPattern = /^\d+(?:\.\d+){1,3}$/;

function normalizeDesktopUpdateVersion(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }

  const normalized = value.trim().replace(/^v/i, "");
  return desktopUpdateVersionPattern.test(normalized) ? normalized : "";
}

function parseDesktopUpdateVersionPart(part: string): number {
  const match = part.match(/\d+/);
  return match ? Number.parseInt(match[0], 10) || 0 : 0;
}

function compareDesktopUpdateVersions(left: string, right: string): number {
  const leftParts = left.split(".");
  const rightParts = right.split(".");
  const maxLength = Math.max(leftParts.length, rightParts.length);

  for (let index = 0; index < maxLength; index += 1) {
    const leftPart = index < leftParts.length ? parseDesktopUpdateVersionPart(leftParts[index]) : 0;
    const rightPart = index < rightParts.length ? parseDesktopUpdateVersionPart(rightParts[index]) : 0;

    if (leftPart > rightPart) {
      return 1;
    }
    if (leftPart < rightPart) {
      return -1;
    }
  }

  return 0;
}

function readDesktopUpdateMetadata(versionFile: string): DesktopUpdateMetadata | null {
  if (!fs.existsSync(versionFile)) {
    return null;
  }

  try {
    const stat = fs.statSync(versionFile);
    const info = JSON.parse(fs.readFileSync(versionFile, "utf-8")) as { version?: string; notes?: string };
    const version = normalizeDesktopUpdateVersion(info.version);
    if (!version) {
      return null;
    }

    return {
      version,
      notes: typeof info.notes === "string" ? info.notes.trim() : "",
      releasedAt: stat.mtime.toISOString()
    };
  } catch {
    return null;
  }
}

function collectDesktopUpdateHistory(): DesktopUpdateHistoryItem[] {
  const entries = new Map<string, DesktopUpdateHistoryItem>();
  const latestMetadata = readDesktopUpdateMetadata(path.join(updatesDir, "version.json"));

  if (latestMetadata) {
    entries.set(latestMetadata.version, {
      ...latestMetadata,
      isLatest: true
    });
  }

  if (fs.existsSync(desktopUpdateHistoryDir)) {
    for (const entry of fs.readdirSync(desktopUpdateHistoryDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        continue;
      }

      const versionFile = path.join(desktopUpdateHistoryDir, entry.name, "version.json");
      const metadata = readDesktopUpdateMetadata(versionFile);
      if (!metadata || entries.has(metadata.version)) {
        continue;
      }

      entries.set(metadata.version, {
        ...metadata,
        isLatest: false
      });
    }
  }

  return [...entries.values()].sort((left, right) => {
    const versionCompare = compareDesktopUpdateVersions(right.version, left.version);
    if (versionCompare !== 0) {
      return versionCompare;
    }

    return Date.parse(right.releasedAt) - Date.parse(left.releasedAt);
  });
}

function resolveDesktopUpdateBundle(requestedVersion?: string): { filePath: string; downloadName: string } | null {
  const version = normalizeDesktopUpdateVersion(requestedVersion);
  const latestMetadata = readDesktopUpdateMetadata(path.join(updatesDir, "version.json"));
  const latestExePath = path.join(updatesDir, "ChatDesktop.exe");

  if (!version) {
    if (!latestMetadata || !fs.existsSync(latestExePath)) {
      return null;
    }

    return {
      filePath: latestExePath,
      downloadName: "ChatDesktop.exe"
    };
  }

  if (latestMetadata?.version === version && fs.existsSync(latestExePath)) {
    return {
      filePath: latestExePath,
      downloadName: `ChatDesktop-${version.replace(/[^0-9A-Za-z._-]/g, "_")}.exe`
    };
  }

  const historyDir = path.join(desktopUpdateHistoryDir, version);
  const historyVersionFile = path.join(historyDir, "version.json");
  const historyExePath = path.join(historyDir, "ChatDesktop.exe");

  if (!fs.existsSync(historyVersionFile) || !fs.existsSync(historyExePath)) {
    return null;
  }

  return {
    filePath: historyExePath,
    downloadName: `ChatDesktop-${version.replace(/[^0-9A-Za-z._-]/g, "_")}.exe`
  };
}

app.get("/update/check", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  const versionFile = path.join(updatesDir, "version.json");
  const info = readDesktopUpdateMetadata(versionFile);
  if (!info) {
    return res.json({ update: false });
  }
  return res.json({ update: true, version: info.version, notes: info.notes || "" });
});

app.get("/update/history", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  return res.json({ versions: collectDesktopUpdateHistory() });
});

app.get("/update/download", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  const requestedVersion = normalizeDesktopUpdateVersion(req.query.version);
  const bundle = resolveDesktopUpdateBundle(requestedVersion || undefined);
  if (!bundle) {
    return res.status(404).json({ error: "Update file not found" });
  }

  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader("Content-Disposition", `attachment; filename=${bundle.downloadName}`);
  res.sendFile(bundle.filePath);
});

app.get("/update/android/check", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  const versionFile = path.join(androidUpdatesDir, "version.json");
  if (!fs.existsSync(versionFile)) {
    return res.json({ update: false });
  }
  try {
    const info = JSON.parse(fs.readFileSync(versionFile, "utf-8"));
    return res.json({ update: true, version: info.version, notes: info.notes || "" });
  } catch {
    return res.json({ update: false });
  }
});

app.get("/update/android/download", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  const candidateApks = [
    path.join(androidUpdatesDir, "ChatMobile.apk"),
    path.join(androidUpdatesDir, "chat-android.apk"),
    path.join(androidUpdatesDir, "app-debug.apk"),
  ].filter((p) => fs.existsSync(p));

  if (candidateApks.length === 0) {
    return res.status(404).json({ error: "Update file not found" });
  }

  // If multiple candidates exist, pick the most recently modified one
  candidateApks.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  const apkPath = candidateApks[0];

  let downloadName = "ChatMobile.apk";
  const versionFile = path.join(androidUpdatesDir, "version.json");
  if (fs.existsSync(versionFile)) {
    try {
      const info = JSON.parse(fs.readFileSync(versionFile, "utf-8")) as { version?: string };
      if (info.version) {
        const safeVersion = info.version.replace(/[^0-9A-Za-z._-]/g, "_");
        downloadName = `ChatMobile-${safeVersion}.apk`;
      }
    } catch {
      // keep default filename if metadata is invalid
    }
  }

  res.setHeader("Content-Type", "application/vnd.android.package-archive");
  res.setHeader("Content-Disposition", `attachment; filename=${downloadName}`);
  res.sendFile(apkPath);
});

app.post("/update/android/notify", async (req, res) => {
  const requiredToken = env.UPDATE_NOTIFY_TOKEN;
  const providedToken = req.get("x-update-notify-token") || req.query.token;
  if (requiredToken && providedToken !== requiredToken) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const versionFile = path.join(androidUpdatesDir, "version.json");
  let version = typeof req.body?.version === "string" ? req.body.version : "";
  let notes = typeof req.body?.notes === "string" ? req.body.notes : "";

  if ((!version || !notes) && fs.existsSync(versionFile)) {
    try {
      const info = JSON.parse(fs.readFileSync(versionFile, "utf-8")) as { version?: string; notes?: string };
      if (!version) version = info.version ?? "";
      if (!notes) notes = info.notes ?? "";
    } catch {
      // ignore invalid version file and use body values if any
    }
  }

  if (!version) {
    return res.status(400).json({ message: "version is required" });
  }

  const result = await sendPushUpdateAvailableToAndroid({ version, notes });
  return res.json({ ok: true, version, ...result });
});

// ── LINK PREVIEW (OG META) ENDPOINT ──
const ogCache = new Map<string, { data: unknown; ts: number }>();
const OG_CACHE_TTL = 1000 * 60 * 60; // 1 hour

app.get("/og-meta", async (req, res) => {
  const url = req.query.url as string;
  if (!url) return res.status(400).json({ error: "url query param required" });

  // Check cache
  const cached = ogCache.get(url);
  if (cached && Date.now() - cached.ts < OG_CACHE_TTL) {
    return res.json(cached.data);
  }

  try {
    // ── YouTube oEmbed (YouTube blocks normal OG scraping) ──
    const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]+)/);
    if (ytMatch) {
      const videoId = ytMatch[1];
      const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
      const oRes = await fetch(oembedUrl, { signal: AbortSignal.timeout(5000) });
      if (oRes.ok) {
        const oe = await oRes.json() as { title?: string; author_name?: string; thumbnail_url?: string };
        const data = {
          url,
          title: oe.title || null,
          description: oe.author_name ? `by ${oe.author_name}` : null,
          image: oe.thumbnail_url || `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
          siteName: "YouTube",
          type: "video",
          video: null,
        };
        ogCache.set(url, { data, ts: Date.now() });
        return res.json(data);
      }
    }

    // ── Spotify oEmbed ──
    if (/open\.spotify\.com/i.test(url)) {
      try {
        const oRes = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(5000) });
        if (oRes.ok) {
          const oe = await oRes.json() as { title?: string; description?: string; thumbnail_url?: string; provider_name?: string };
          const data = {
            url,
            title: oe.title || null,
            description: oe.description || null,
            image: oe.thumbnail_url || null,
            siteName: oe.provider_name || "Spotify",
            type: "music",
            video: null,
          };
          ogCache.set(url, { data, ts: Date.now() });
          return res.json(data);
        }
      } catch {}
    }

    // ── Generic OG scraping ──
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ChatBot/1.0)",
        Accept: "text/html",
      },
    });
    clearTimeout(timeout);

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return res.json({ url, title: null, description: null, image: null, siteName: null });
    }

    // Only read first 50KB to find OG tags
    const reader = response.body?.getReader();
    if (!reader) return res.json({ url, title: null, description: null, image: null, siteName: null });

    let html = "";
    const decoder = new TextDecoder();
    let done = false;
    while (!done && html.length < 50000) {
      const chunk = await reader.read();
      done = chunk.done;
      if (chunk.value) html += decoder.decode(chunk.value, { stream: true });
    }
    reader.cancel().catch(() => {});

    const getMetaContent = (property: string): string | null => {
      // Match og:property or name="property"
      const patterns = [
        new RegExp(`<meta[^>]*property=["']${property}["'][^>]*content=["']([^"']*)["']`, "i"),
        new RegExp(`<meta[^>]*content=["']([^"']*)["'][^>]*property=["']${property}["']`, "i"),
        new RegExp(`<meta[^>]*name=["']${property}["'][^>]*content=["']([^"']*)["']`, "i"),
        new RegExp(`<meta[^>]*content=["']([^"']*)["'][^>]*name=["']${property}["']`, "i"),
      ];
      for (const p of patterns) {
        const m = html.match(p);
        if (m?.[1]) return m[1];
      }
      return null;
    };

    // Extract title from <title> tag as fallback
    const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || null;

    const data = {
      url,
      title: getMetaContent("og:title") || getMetaContent("twitter:title") || titleTag,
      description: getMetaContent("og:description") || getMetaContent("twitter:description") || getMetaContent("description"),
      image: getMetaContent("og:image") || getMetaContent("twitter:image"),
      siteName: getMetaContent("og:site_name"),
      type: getMetaContent("og:type"),
      video: getMetaContent("og:video:url") || getMetaContent("og:video"),
    };

    // Make relative image URLs absolute
    if (data.image && !data.image.startsWith("http")) {
      try {
        data.image = new URL(data.image, url).href;
      } catch {}
    }

    ogCache.set(url, { data, ts: Date.now() });
    return res.json(data);
  } catch (err) {
    return res.json({ url, title: null, description: null, image: null, siteName: null });
  }
});

app.get("/health", (_, res) => {
  res.json({ status: "ok" });
});

// ── MONITOR DASHBOARD ──
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const monitorHtmlPath = path.join(__dirname, "monitor.html");

app.get("/", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  if (!fs.existsSync(monitorHtmlPath)) {
    return res.status(404).send("monitor.html topilmadi");
  }
  res.sendFile(monitorHtmlPath);
});

app.get("/monitor", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  if (!fs.existsSync(monitorHtmlPath)) {
    return res.status(404).send("monitor.html topilmadi");
  }
  res.sendFile(monitorHtmlPath);
});

app.get("/monitor/api/session", adminRequired, (req, res) => {
  res.json({ ok: true, user: req.user });
});

function readLatestClientVersions() {
  const read = (dir: string) => readDesktopUpdateMetadata(path.join(dir, "version.json"))?.version ?? null;
  return { desktop: read(updatesDir), mobile: read(androidUpdatesDir) };
}

app.get("/monitor/api/stats", adminRequired, async (_req, res) => {
  const stats = await getStats();
  const latest: Record<string, string | null> = readLatestClientVersions();
  const sockets = [...io.sockets.sockets.values()];
  const online = stats.online.map((user) => ({
    ...user,
    devices: sockets
      .filter((socket) => socket.data.userId === user.userId)
      .map((socket) => {
        const type = String(socket.data.clientType || "web");
        const version = normalizeDesktopUpdateVersion(socket.data.clientVersion);
        const newest = latest[type];
        return {
          type,
          version,
          outdated: Boolean(newest && version && compareDesktopUpdateVersions(version, newest) < 0)
        };
      })
  }));
  res.json({ ...stats, online });
});

// The app checks for an update itself, which may take it 10 seconds.
const CLIENT_UPDATE_REPLY_MS = 15000;
const CLIENT_UPDATE_REPLIES = ["latest", "updating", "waiting", "asked", "failed"];

/** Tells the apps of one user, or of everybody, to update now. Apps before 2.3.71 don't reply. */
app.post("/monitor/api/update-clients", adminRequired, async (req, res) => {
  const { userId, all } = (req.body ?? {}) as { userId?: unknown; all?: unknown };
  if (all !== true && (typeof userId !== "string" || !userId)) {
    return res.status(400).json({ message: "userId yoki all kerak." });
  }
  const targets = [...io.sockets.sockets.values()].filter(
    (socket) =>
      ["desktop", "mobile"].includes(socket.data.clientType) && (all === true || socket.data.userId === userId)
  );
  console.info("[Update] ordered", { by: req.user?.id, userId: all === true ? "all" : userId, devices: targets.length });
  const devices = await Promise.all(
    targets.map(async (socket) => {
      const reply = await socket
        .timeout(CLIENT_UPDATE_REPLY_MS)
        .emitWithAck("app:update")
        .catch(() => "no-reply");
      return {
        type: socket.data.clientType,
        result: CLIENT_UPDATE_REPLIES.includes(reply) ? reply : "no-reply"
      };
    })
  );
  return res.json({ devices });
});

app.get("/monitor/api/events", adminRequired, (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 200, 2000);
  res.json({ events: getRecentEvents(limit) });
});

app.get("/monitor/api/logs", adminRequired, (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 200, 2000);
  res.json({ logs: getRecentLogs(limit) });
});

// ── DESKTOP ACTIVITY (chat-monitor Windows service) ──
// The per-session agent buffers samples offline and POSTs batches here; the
// dashboard reads the aggregated view from GET /monitor/api/activity.

const activitySampleSchema = z.object({
  app: z.string().max(200).default(""),
  title: z.string().max(500).optional().nullable(),
  idleMs: z.number().int().min(0).max(86_400_000).default(0),
  durationMs: z.number().int().min(0).max(86_400_000).default(0),
  ts: z.number().int().positive(),
});

const activityBatchSchema = z.object({
  samples: z.array(activitySampleSchema).max(2000),
});

app.post("/monitor/api/activity", authRequired, async (req, res) => {
  const me = req.user!;
  const parsed = activityBatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Noto'g'ri ma'lumot.", issues: parsed.error.issues });
  }

  const rows = parsed.data.samples
    .filter((s) => s.app.trim() !== "" || (s.title ?? "").trim() !== "")
    .map((s) => ({
      userId: me.id,
      app: (s.app.trim() || "unknown").slice(0, 200),
      title: s.title?.trim() ? s.title.trim().slice(0, 500) : null,
      idleMs: s.idleMs,
      durationMs: s.durationMs,
      capturedAt: new Date(s.ts),
    }))
    .filter((r) => !Number.isNaN(r.capturedAt.getTime()));

  if (rows.length === 0) {
    return res.json({ ok: true, accepted: 0 });
  }

  await prisma.activitySample.createMany({ data: rows });
  return res.json({ ok: true, accepted: rows.length });
});

app.get("/monitor/api/activity", adminRequired, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 1000);
  const empty = { users: [], topApps: [], recent: [], updatedAt: new Date().toISOString() };

  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [latest, topApps, perUser, recent] = await Promise.all([
      prisma.activitySample.findMany({
        orderBy: { capturedAt: "desc" },
        take: 400,
        include: { user: { select: { id: true, displayName: true, email: true } } },
      }),
      prisma.activitySample.groupBy({
        by: ["app"],
        where: { capturedAt: { gte: since } },
        _sum: { durationMs: true },
        orderBy: { _sum: { durationMs: "desc" } },
        take: 10,
      }),
      prisma.activitySample.groupBy({
        by: ["userId"],
        where: { capturedAt: { gte: since } },
        _sum: { durationMs: true },
      }),
      prisma.activitySample.findMany({
        orderBy: { capturedAt: "desc" },
        take: limit,
        include: { user: { select: { displayName: true, email: true } } },
      }),
    ]);

    // Keep only the newest sample per user for the "who is doing what" panel.
    const seen = new Set<string>();
    const users: Array<Record<string, unknown>> = [];
    const todayByUser = new Map(perUser.map((p) => [p.userId, p._sum.durationMs ?? 0]));

    for (const s of latest) {
      if (seen.has(s.userId)) continue;
      seen.add(s.userId);
      users.push({
        id: s.user.id,
        displayName: s.user.displayName,
        email: s.user.email,
        app: s.app,
        title: s.title,
        idleMs: s.idleMs,
        lastSeen: s.capturedAt,
        todayMs: todayByUser.get(s.userId) ?? 0,
      });
    }

    return res.json({
      users,
      topApps: topApps.map((t) => ({ app: t.app, durationMs: t._sum.durationMs ?? 0 })),
      recent: recent.map((s) => ({
        id: s.id,
        user: s.user.displayName,
        email: s.user.email,
        app: s.app,
        title: s.title,
        idleMs: s.idleMs,
        durationMs: s.durationMs,
        capturedAt: s.capturedAt,
      })),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("activity query failed:", err);
    return res.json({ ...empty, error: "Faollik jadvali hali tayyor emas." });
  }
});

app.get("/monitor/stream", adminRequired, (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const send = (event: { type: string; data: Record<string, unknown>; id: number; ts: number }) => {
    res.write(`event: ${event.type}\n`);
    res.write(`id: ${event.id}\n`);
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  const heartbeat = setInterval(() => res.write(": keepalive\n\n"), 25000);
  const unsubscribe = subscribeMonitor(send);
  const unsubscribeLogs = subscribeLogs((line) => {
    res.write(`event: log\n`);
    res.write(`id: ${line.id}\n`);
    res.write(`data: ${JSON.stringify(line)}\n\n`);
  });

  req.on("close", () => {
    clearInterval(heartbeat);
    unsubscribe();
    unsubscribeLogs();
  });
});

app.use("/auth", authRouter);
app.use("/users", usersRouter);
app.use("/friends", createFriendsRouter(io));
app.use("/messages", createMessagesRouter(io));
app.use("/groups", createGroupsRouter(io));
app.use("/upload", uploadRouter);
app.use("/tts", ttsRouter);
app.use("/dev", devRouter);
app.use("/bots", createBotsRouter(io));
app.use(createBotApiRouter(io));

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  return res.status(500).json({ message: "Server xatosi." });
});

import { startMessageScheduler } from "./lib/scheduler.js";

registerSocketHandlers(io);
startMessageScheduler(io);
startBotUpdateCleanup();

server.listen(env.PORT, () => {
  console.log(`Server running on http://localhost:${env.PORT}`);
});
