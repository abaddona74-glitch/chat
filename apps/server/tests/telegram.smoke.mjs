// Runs the built server on a database of its own with a pretended Telegram. Needs: npm run build, a local PostgreSQL.
// node apps/server/tests/telegram.smoke.mjs
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const server = path.resolve(here, "..");
const root = path.resolve(server, "../..");
const need = createRequire(path.join(server, "package.json"));
const { PrismaClient } = need("@prisma/client");
const jwt = need("jsonwebtoken");
const { io } = createRequire(path.join(root, "apps/wails-desktop/frontend/package.json"))("socket.io-client");

const own = need("dotenv").parse(fs.readFileSync(path.join(server, ".env")));
const NAME = "chat_telegram_smoke";
const url = new URL(own.DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("The database must be on this computer.");
const admin = new PrismaClient({ datasources: { db: { url: own.DATABASE_URL } } });
url.pathname = `/${NAME}`;
const PORT = 47833;
const BASE = `http://127.0.0.1:${PORT}`;
const JWT_SECRET = "telegram-smoke-secret-0123456789";
const work = fs.mkdtempSync(path.join(os.tmpdir(), "chat-telegram-"));
fs.mkdirSync(path.join(work, "uploads"));

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failed = 0;
const check = (name, ok, seen) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(seen)}`}`);
};
async function until(what, ms = 5000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(40)) {
    const found = await what();
    if (found) return found;
  }
  return null;
}

let child, db, socket;
let log = "";
let calls = [];
const telegram = (op, data = {}) => child.send({ op, ...data });
async function start(world = {}) {
  child = spawn(process.execPath, ["--import", pathToFileURL(path.join(here, "telegram.fake.mjs")).href, path.join(server, "dist/index.js")], {
    cwd: work,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe", "ipc"],
    env: {
      ...process.env, PORT: String(PORT), DATABASE_URL: url.href, JWT_SECRET, CLIENT_URL: BASE, PUBLIC_BASE_URL: BASE, UPLOAD_DIR: "uploads",
      SMTP_HOST: "127.0.0.1", SMTP_PORT: "1", SMTP_FROM: "smoke@chat.invalid",
      TELEGRAM_API_ID: "1", TELEGRAM_API_HASH: "0123456789abcdef", TELEGRAM_SESSION_KEY: "ab".repeat(32),
      FAKE_TELEGRAM_WORLD: JSON.stringify(world)
    }
  });
  child.on("message", (call) => calls.push(call));
  for (const out of [child.stdout, child.stderr]) out.setEncoding("utf8").on("data", (d) => (log += d));
  if (!(await until(() => fetch(`${BASE}/health`).then((r) => r.ok, () => false), 20_000))) throw new Error(`No start:\n${log}`);
}
const stop = () => new Promise((resolve) => (child.exitCode === null ? (child.once("exit", resolve), child.kill()) : resolve()));

try {
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`);
  await admin.$executeRawUnsafe(`CREATE DATABASE ${NAME}`);
  const push = spawnSync(process.execPath, [path.join(root, "node_modules/prisma/build/index.js"), "db", "push", "--skip-generate"], {
    cwd: server, encoding: "utf8", env: { ...process.env, DATABASE_URL: url.href }
  });
  if (push.status !== 0) throw new Error(push.stderr || push.stdout);
  await start();
  db = new PrismaClient({ datasources: { db: { url: url.href } } });

  const newUser = async (name) => {
    const user = await db.user.create({ data: { email: `${name}@chat.invalid`, displayName: name, passwordHash: "!", isEmailVerified: true } });
    return { ...user, token: jwt.sign({ userId: user.id, email: user.email, type: "access" }, JWT_SECRET, { expiresIn: "10m" }) };
  };
  const [me, stranger] = [await newUser("egasi"), await newUser("begona")];
  const ask = async (who, method, route, body) => {
    const r = await fetch(`${BASE}${route}`, {
      method,
      headers: { authorization: `Bearer ${who.token}`, "content-type": "application/json" },
      body: body && JSON.stringify(body)
    });
    return { status: r.status, body: await r.json() };
  };
  const events = [];
  const connect = async () => {
    socket = io(BASE, { auth: { token: me.token }, transports: ["websocket"] });
    socket.onAny((name, data) => events.push({ name, data }));
    if (!(await until(() => socket.connected))) throw new Error(`No socket:\n${log}`);
  };
  await connect();
  const emit = (name, data) => socket.timeout(5000).emitWithAck(name, data);
  const status = async () => (await ask(me, "GET", "/telegram")).body;
  const event = (name, fits) => until(() => events.find((e) => e.name === name && fits(e.data)));
  const call = (name, fits = () => true) => until(() => calls.find((c) => c.call === name && fits(c)));

  // Linking
  check("not linked at first", (await status()).status === "none", await status());
  await ask(me, "POST", "/telegram/link");
  const qr = await until(async () => ((await status()).status === "qr" ? status() : null));
  check("the QR link is shown", qr?.url === "tg://login?token=fake", qr);
  check("nobody else sees it", (await ask(stranger, "GET", "/telegram")).body.status === "none");
  telegram("scan");
  check("asks for the password", await until(async () => (await status()).status === "password"), await status());
  await ask(me, "POST", "/telegram/password", { password: "wrong" });
  check("a wrong password is asked again", await until(async () => (await status()).wrong === true), await status());
  await ask(me, "POST", "/telegram/password", { password: "right" });
  check("linked", await until(async () => (await status()).status === "linked"), await status());
  const { session } = await db.telegramAccount.findFirst();
  check("the session is encrypted", !session.includes("SECRET") && !Buffer.from(session, "base64").toString("latin1").includes("SECRET"));

  // Choosing people
  const { people } = (await ask(me, "GET", "/telegram/people")).body;
  check("people without bots and groups", people.map((p) => p.name).join() === "Ali,Vali", people);
  check("only offered people can be chosen", (await ask(me, "PUT", "/telegram/people", { ids: ["777"] })).status === 400);
  check("choosing", (await ask(me, "PUT", "/telegram/people", { ids: ["1001"] })).status === 200);
  const users = (await ask(me, "GET", "/users")).body.users;
  const ali = users.find((u) => u.displayName === "Ali");
  check("the person is among the chats", ali?.isTelegram && ali.telegramActive, users);
  check("strangers don't find the person", (await ask(stranger, "GET", "/friends/search?q=Ali")).body.users.every((u) => u.displayName !== "Ali"));
  const text = (more) => ({ recipientId: ali.id, type: "TEXT", ...more });
  check("strangers can't write to the person", (await ask(stranger, "POST", "/messages", text({ text: "x" }))).status === 403);
  check("the person can't be put in a group", !(await ask(me, "POST", "/groups", { name: "Guruh", memberIds: [ali.id] })).body.group?.members?.some((m) => m.userId === ali.id));

  // Sending
  const sent = await emit("message:send", text({ text: "salom" }));
  const inTelegram = await call("sendText", (c) => c.text === "salom");
  check("text goes to Telegram", sent.ok && inTelegram?.to === 1001 && inTelegram.hash === "100199", { sent, inTelegram });
  check("a file is refused", !(await emit("message:send", { recipientId: ali.id, type: "FILE", fileUrl: "/uploads/a.png" })).ok);
  const quick = await emit("message:send", text({ text: "tez o'qildi" }));
  check("read at once is not lost", await until(async () => (await db.message.findUnique({ where: { id: quick.message.id } })).readAt));
  telegram("world", { failWith: "PEER_FLOOD" });
  const count = await db.message.count();
  const refused = await emit("message:send", text({ text: "bormadi" }));
  check("what Telegram refused is not saved", !refused.ok && (await db.message.count()) === count, refused);
  telegram("world", { failWith: null });
  const forwarded = await ask(me, "POST", "/messages/forward", { messageIds: [sent.message.id], recipientId: ali.id });
  check("forwarding goes there too", forwarded.status === 201 && (await call("sendText", (c) => c.text === "⤳ salom")), forwarded);
  await emit("message:schedule", { chatMode: "user", recipientId: ali.id, type: "TEXT", text: "keyinroq", delaySeconds: 1 });
  check("a scheduled one goes there too", await call("sendText", (c) => c.text === "keyinroq"));
  check("over HTTP too", (await ask(me, "POST", "/messages", text({ text: "http" }))).status === 201 && (await call("sendText", (c) => c.text === "http")));

  // Receiving
  telegram("message", { id: 600, text: "va alaykum", replyTo: inTelegram.id });
  const received = await event("message:new", (m) => m.text === "va alaykum");
  check("an answer comes", received?.data.senderId === ali.id && received.data.replyToId === sent.message.id, received);
  telegram("message", { id: 600, text: "va alaykum" });
  telegram("message", { id: 601, chat: 1002, text: "tanlanmagan" });
  telegram("message", { id: 602, text: "telefondan", out: true });
  telegram("message", { id: 603, text: "izoh", media: { type: "photo", thumbnails: [], ttlSeconds: 5 } });
  check("what I wrote on the phone is mine", (await event("message:new", (m) => m.text === "telefondan"))?.data.senderId === me.id);
  check("a photo to be seen once is only mentioned", await event("message:new", (m) => m.text === "[Rasm: Telegram'da oching]\nizoh"));
  check("nothing comes twice", (await db.message.count({ where: { text: "va alaykum" } })) === 1);
  check("people not chosen are never saved", (await db.message.count({ where: { text: "tanlanmagan" } })) === 0);

  // Read
  await emit("message:read", { senderId: ali.id });
  check("reading here is told to Telegram", await call("readHistory", (c) => c.to === 1001 && c.maxId === 603), calls);
  telegram("read", { chatId: 1001, isOutbox: true, maxReadId: inTelegram.id });
  check("their reading is shown", (await event("message:read", (r) => r.readByUserId === ali.id)) && (await until(async () => (await db.message.findUnique({ where: { id: sent.message.id } })).readAt)));
  telegram("message", { id: 604, text: "telefonda o'qildi" });
  await event("message:new", (m) => m.text === "telefonda o'qildi");
  telegram("read", { chatId: 1001, isOutbox: false, maxReadId: 604 });
  check("reading on the phone clears it here", await event("message:read", (r) => r.fromSenderId === ali.id && r.readByUserId === me.id));

  // Files
  const png = (await need("sharp")({ create: { width: 640, height: 400, channels: 3, background: "#2a8" } }).png().toBuffer()).toString("base64");
  const incoming = (id, media, more = {}) => telegram("message", { id, media: { thumbnails: [], mimeType: "application/octet-stream", ...media }, ...more });
  const row = (id) => db.message.findFirst({ where: { telegram: { telegramId: id } } });
  const filled = (id) => until(async () => { const m = await row(id); return m?.type !== "TEXT" && m; });
  const stored = (url) => path.join(work, url);
  const uploads = () => fs.readdirSync(path.join(work, "uploads"));
  // Pictures of the server's own bots.
  const before = uploads();
  incoming(610, { type: "document", fileName: "katta.zip", slow: 1500 });
  incoming(611, { type: "photo", bytes: png }, { text: "manzara" });
  telegram("message", { id: 612, text: "navbatda turmadi" });
  await event("message:new", (m) => m.text === "navbatda turmadi");
  check("a long download holds up no message", (await row(610)).text === "[Fayl: Telegram'da oching]");
  const photo = await filled(611);
  check("a photo comes with its text and a small copy", photo?.type === "FILE" && photo.text === "manzara" && photo.fileMime === "image/jpeg" && fs.existsSync(stored(photo.thumbUrl)), photo);
  check("its name can't be guessed", /^\/uploads\/[0-9a-f]{32}\.jpg$/.test(photo?.fileUrl), photo);
  check("the file is whole", fs.readFileSync(stored(photo.fileUrl)).toString("base64") === png && photo.fileSize === Buffer.from(png, "base64").length);
  check("the app is told", (await event("message:file", (m) => m.id === photo.id))?.data.fileUrl === photo.fileUrl);
  check("it opens by its address", (await fetch(BASE + photo.fileUrl)).headers.get("content-type") === "image/jpeg");
  incoming(613, { type: "voice", duration: 4.4 });
  const voice = await filled(613);
  check("a voice message is a voice message", voice?.type === "VOICE" && voice.durationSec === 4 && voice.fileMime === "audio/ogg" && voice.text === null, voice);
  incoming(614, { type: "video", mimeType: "video/mp4", fileName: null, duration: 12, size: 3_000_000, thumbnails: [{ type: "i", width: 999, isVideo: false }, { type: "m", width: 320, isVideo: false, bytes: png }] });
  const video = await filled(614);
  check("a video has a picture", video?.fileMime === "video/mp4" && video.durationSec === 12 && video.fileSize === 3_000_000 && video.thumbUrl?.endsWith("_thumb.webp"), video);
  incoming(615, { type: "sticker", emoji: "👍", sourceType: "static", bytes: png });
  incoming(616, { type: "sticker", emoji: "🔥", sourceType: "animated", thumbnails: [{ type: "m", width: 128, isVideo: false, bytes: png }] });
  incoming(617, { type: "sticker", emoji: "", sourceType: "video" });
  check("stickers", [await filled(615), await filled(616), await filled(617)].map((m) => `${m?.fileName} ${m?.fileMime}`).join() === "👍 Stiker.webp image/webp;sticker,🔥 Stiker.webp image/webp;sticker,Stiker.webm video/webm;sticker");
  incoming(618, { type: "document", fileName: "..\\..\\hisobot\u202e.pdf", mimeType: "text/html\r\nx: y" });
  const report = await filled(618);
  check("a hostile name and type are cleaned", report?.fileName === "hisobot.pdf" && report.fileMime === "application/octet-stream", report);
  incoming(619, { type: "document", fileName: "dastur.EXE. " });
  incoming(620, { type: "document", fileName: "film.mkv", fileSize: 51 * 1024 * 1024 });
  incoming(621, { type: "document", fileName: "yolg'on.bin", fileSize: 10, size: 51 * 1024 * 1024 });
  incoming(622, { type: "document", fileName: "telefondan.txt" }, { out: true });
  check("what I sent from the phone comes too", (await filled(622))?.senderId === me.id);
  check("programs and large files stay in Telegram", (await Promise.all([619, 620, 621].map(row))).every((m) => m.text === "[Fayl: Telegram'da oching]") && !calls.some((c) => c.call === "download" && /EXE|mkv/.test(c.name)));
  const names = (await db.message.findMany({ where: { fileUrl: { not: null } } })).flatMap((m) => [m.fileUrl, m.thumbUrl]).filter(Boolean).map((u) => path.basename(u));
  const extra = () => uploads().filter((f) => !before.includes(f) && !names.includes(f));
  check("nothing is left of a broken download", extra().length === 0, extra());
  incoming(623, { type: "document", fileName: "o'chirilgan.txt", slow: 400 });
  const short = await until(() => row(623));
  await ask(me, "DELETE", "/messages", { messageIds: [short.id], forEveryone: true });
  await db.message.deleteMany({ where: { id: short.id } });
  await wait(700);
  check("a file of a deleted message is thrown away", extra().length === 0, extra());
  telegram("world", { downloads: false });
  incoming(624, { type: "photo", bytes: png }, { text: "keyin keladi" });
  await call("download", (c) => c === calls.at(-1));
  await event("message:new", (m) => m.text?.endsWith("keyin keladi"));
  const clip = { thumbnails: [], mimeType: "application/octet-stream" };
  const history = [
    { id: 624, text: "keyin keladi", media: { ...clip, type: "photo", bytes: png } },
    { id: 619, media: { ...clip, type: "document", fileName: "dastur.exe" } },
    { id: 620, chat: 1002, media: { ...clip, type: "document", fileName: "begona.txt" } }
  ];

  // What would differ from Telegram is refused
  check("no editing", !(await emit("message:edit", { messageId: sent.message.id, text: "boshqa" })).ok);
  check("no clearing for both", (await ask(me, "DELETE", `/messages/clear/${ali.id}?forEveryone=true`)).status === 400);

  // Deleting
  const inDb = (id) => db.message.findUnique({ where: { id } });
  const gone = [];
  for (const t of ["ikkovidan", "faqat menda", "bittalik"]) gone.push((await emit("message:send", text({ text: t }))).message.id);
  const idOf = async (t) => (await call("sendText", (c) => c.text === t)).id;
  const theirs = await db.message.findFirst({ where: { senderId: ali.id } });
  telegram("world", { failWith: "FLOOD_WAIT_9" });
  const stuck = await ask(me, "DELETE", "/messages", { messageIds: [gone[0]], forEveryone: true });
  check("what Telegram did not delete stays here", stuck.status === 502 && (await inDb(gone[0])), stuck);
  telegram("world", { failWith: null });
  await ask(stranger, "DELETE", "/messages", { messageIds: [gone[0]], forEveryone: true });
  check("a stranger deletes nothing", (await inDb(gone[0])) && !calls.some((c) => c.call === "deleteMessagesById"), calls);
  await ask(me, "DELETE", "/messages", { messageIds: [gone[1]] });
  check("deleting for oneself is not told to Telegram", (await inDb(gone[1])).deletedForSender && !calls.some((c) => c.call === "deleteMessagesById"), calls);
  await ask(me, "DELETE", "/messages", { messageIds: [gone[0], theirs.id], forEveryone: true });
  const deleted = await call("deleteMessagesById");
  check("deleting for both reaches Telegram, only own messages", deleted?.to === 1001 && deleted.revoke === true && deleted.ids.join() === String(await idOf("ikkovidan")), deleted);
  check("and is gone here", !(await inDb(gone[0])) && (await inDb(theirs.id)).deletedForRecipient);
  const singleId = await idOf("bittalik");
  await ask(me, "DELETE", `/messages/${gone[2]}?forEveryone=true`);
  check("one message too", !(await inDb(gone[2])) && (await call("deleteMessagesById", (c) => c.ids.join() === String(singleId))), calls);

  // Call links
  const page = (address, agent = "Mozilla/5.0 (Windows NT 10.0)") =>
    fetch(address, { headers: { "user-agent": agent } }).then(async (r) => ({ status: r.status, html: await r.text() }));
  await db.user.update({ where: { id: me.id }, data: { displayName: 'Egasi <b>"' } });
  const made = await ask(me, "POST", "/call-links", { recipientId: ali.id });
  const token = made.body.url?.split("/call/")[1];
  check("a call link is made", made.status === 200 && /^[\w-]{22}$/.test(token), made);
  check("only for one's own people in Telegram", (await ask(stranger, "POST", "/call-links", { recipientId: ali.id })).status === 400 && (await ask(me, "POST", "/call-links", { recipientId: stranger.id })).status === 400);
  const onWindows = await page(made.body.url);
  check("its page opens the app and offers it", onWindows.status === 200 && onWindows.html.includes(`chatdesktop://call/${token}`) && onWindows.html.includes("/update/download"), onWindows);
  check("a name can't put markup in it", !onWindows.html.includes("<b>") && onWindows.html.includes("Egasi &#60;b&#62;&#34;"));
  check("on Android too", (await page(made.body.url, "Mozilla/5.0 (Linux; Android 14)")).html.includes(`chatmobile://call/${token}`));
  check("a wrong link says so", (await page(`${BASE}/call/${"x".repeat(22)}`)).status === 404 && (await page(`${BASE}/call/x`)).status === 404);
  check("the page needs no account, using it does", (await fetch(`${BASE}/call-links/${token}/join`, { method: "POST" })).status === 401);
  check("not for oneself", (await ask(me, "POST", `/call-links/${token}/join`)).status === 400);
  const friends = () => db.friendship.count({ where: { status: "ACCEPTED", senderId: me.id, receiverId: stranger.id } });
  check("looking at it changes nothing", (await ask(stranger, "GET", `/call-links/${token}`)).body.owner?.id === me.id && (await friends()) === 0);
  const joins = await Promise.all([1, 2].map(() => ask(stranger, "POST", `/call-links/${token}/join`)));
  check("using it makes them friends", joins.every((j) => j.status === 200 && j.body.owner.id === me.id) && (await friends()) === 1, joins);
  check("the owner is told", await event("friend:request_accepted", (f) => f.user.id === stranger.id));
  const third = await newUser("uchinchi");
  check("then it is no good to others", (await ask(third, "POST", `/call-links/${token}/join`)).status === 410 && (await db.friendship.count({ where: { receiverId: third.id } })) === 0);
  const second = (await ask(me, "POST", "/call-links", { recipientId: ali.id })).body.url.split("/call/")[1];
  const race = await Promise.all([third, stranger].map((who) => ask(who, "POST", `/call-links/${second}/join`)));
  check("two at once: only one gets in", race.map((r) => r.status).sort().join() === "200,410", race);
  await db.callLink.update({ where: { id: token }, data: { expiresAt: new Date(Date.now() - 1000) } });
  check("after a day it is over", (await ask(stranger, "GET", `/call-links/${token}`)).status === 404 && (await page(made.body.url)).status === 404);
  await ask(me, "POST", `/friends/block/${third.id}`);
  const forBlocked = (await ask(me, "POST", "/call-links", { recipientId: ali.id })).body.url.split("/call/")[1];
  check("not for the blocked", (await ask(third, "POST", `/call-links/${forBlocked}/join`)).status === 403);

  // A restart: the session opens again and what was missed comes, in order
  socket.close();
  await stop();
  calls = [];
  events.length = 0;
  await start({ history, newest: 702, readIn: 701, missed: [{ id: 604, text: "eski", ago: 9e6 }, { id: 701, text: "birinchi", ago: 7.2e6 }, { id: 702, text: "ikkinchi", ago: 7.2e6 }] });
  check("the session is opened again", (await call("importSession"))?.session === "SECRET-SESSION", calls);
  check("missed messages come", await until(async () => (await db.message.count({ where: { text: { in: ["birinchi", "ikkinchi"] } } })) === 2));
  const missed = await db.message.findMany({ where: { text: { in: ["birinchi", "ikkinchi", "eski"] } }, orderBy: { createdAt: "asc" } });
  check("in order, without the old ones, read as on the phone", missed.map((m) => m.text + Boolean(m.readAt)).join() === "birinchitrue,ikkinchifalse", missed);

  const late = await filled(624);
  check("a file that did not come is fetched at the next start", late?.type === "FILE" && late.text === "keyin keladi" && fs.existsSync(stored(late.fileUrl)), late);
  check("but not one from another chat", (await row(620)).type === "TEXT" && (await row(619)).type === "TEXT");

  // Telegram ends the session
  await connect();
  telegram("error", { text: "AUTH_KEY_UNREGISTERED" });
  check("a session ended on the phone is forgotten", await until(async () => (await status()).status === "none"), await status());
  const after = await emit("message:send", text({ text: "yo'q" }));
  check("then nothing is sent", !after.ok && !calls.some((c) => c.call === "sendText"), after);
  check("the history stays", (await ask(me, "GET", `/messages/${ali.id}`)).body.messages.length > 5);

  // Linking again and unlinking
  await ask(me, "POST", "/telegram/link");
  await until(async () => (await status()).status === "qr");
  telegram("scan");
  await until(async () => (await status()).status === "password");
  await ask(me, "POST", "/telegram/password", { password: "right" });
  await until(async () => (await status()).status === "linked");
  await ask(me, "GET", "/telegram/people");
  await ask(me, "PUT", "/telegram/people", { ids: ["1001"] });
  check("the same person comes back", (await emit("message:send", text({ text: "yana" }))).ok && (await db.telegramContact.count()) === 1);
  check("unlinking closes the session in Telegram", (await ask(me, "DELETE", "/telegram")).body.loggedOut === true && (await call("logOut")));
  check("and leaves no session here", (await db.telegramAccount.count()) === 0);
  check("no secret in the log", !/SECRET-SESSION|token=fake|"right"/.test(log));
} catch (error) {
  failed++;
  console.error(error, "\n", log.slice(-3000));
} finally {
  socket?.close();
  if (child) await stop();
  await db?.$disconnect();
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`);
  await admin.$disconnect();
  fs.rmSync(work, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
