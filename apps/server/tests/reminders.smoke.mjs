// Runs the built server on a database of its own and lets reminders come. Needs: npm run build, a local PostgreSQL.
// node apps/server/tests/reminders.smoke.mjs
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(server, "../..");
const need = createRequire(path.join(server, "package.json"));
const { PrismaClient } = need("@prisma/client");
const jwt = need("jsonwebtoken");
const { io } = createRequire(path.join(root, "apps/wails-desktop/frontend/package.json"))("socket.io-client");

const own = need("dotenv").parse(fs.readFileSync(path.join(server, ".env")));
const NAME = "chat_reminders_smoke";
const url = new URL(own.DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("The database must be on this computer.");
const admin = new PrismaClient({ datasources: { db: { url: own.DATABASE_URL } } });
url.pathname = `/${NAME}`;
const PORT = 47831;
const BASE = `http://127.0.0.1:${PORT}`;
const JWT_SECRET = "reminders-smoke-secret-0123456789";
const work = fs.mkdtempSync(path.join(os.tmpdir(), "chat-reminders-"));
fs.mkdirSync(path.join(work, "uploads"));

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failed = 0;
const check = (name, ok, seen) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(seen)}`}`);
};
async function until(what, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(100)) {
    const found = await what();
    if (found) return found;
  }
  return null;
}

let child, db;
const sockets = [];
let log = "";
try {
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`);
  await admin.$executeRawUnsafe(`CREATE DATABASE ${NAME}`);
  const push = spawnSync(process.execPath, [path.join(root, "node_modules/prisma/build/index.js"), "db", "push", "--skip-generate"], {
    cwd: server, encoding: "utf8", env: { ...process.env, DATABASE_URL: url.href }
  });
  if (push.status !== 0) throw new Error(push.stderr || push.stdout);

  child = spawn(process.execPath, [path.join(server, "dist/index.js")], {
    cwd: work,
    windowsHide: true,
    env: {
      ...process.env, PORT: String(PORT), DATABASE_URL: url.href, JWT_SECRET, CLIENT_URL: BASE, PUBLIC_BASE_URL: BASE, UPLOAD_DIR: "uploads",
      SMTP_HOST: "127.0.0.1", SMTP_PORT: "1", SMTP_FROM: "smoke@chat.invalid"
    }
  });
  for (const out of [child.stdout, child.stderr]) out.setEncoding("utf8").on("data", (d) => (log += d));
  if (!(await until(() => fetch(`${BASE}/health`).then((r) => r.ok, () => false), 20_000))) throw new Error(`No start:\n${log}`);

  db = new PrismaClient({ datasources: { db: { url: url.href } } });
  const bot = await until(() => db.user.findUnique({ where: { email: "reminders@bots.invalid" }, include: { bot: true } }));
  check("bot has its account and picture", bot?.bot && fs.existsSync(path.join(work, "uploads/reminder-bot.png")), bot);
  await until(() => db.user.findUnique({ where: { email: "server-console@bots.invalid" } }));

  /** A person with an open app. */
  async function person(name, isAdmin = false) {
    const user = await db.user.create({ data: { email: `${name}@chat.invalid`, displayName: name, passwordHash: "!", isEmailVerified: true, isAdmin } });
    const token = jwt.sign({ userId: user.id, email: user.email, type: "access" }, JWT_SECRET, { expiresIn: "10m" });
    const ask = async (method, route, body) => {
      const r = await fetch(`${BASE}${route}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body && JSON.stringify(body) });
      return { status: r.status, body: await r.json() };
    };
    const seen = [];
    const socket = io(BASE, { auth: { token }, transports: ["websocket"] });
    sockets.push(socket);
    socket.onAny((event, data) => seen.push({ event, data }));
    await until(() => socket.connected);
    const got = (event, test = () => true, ms) => until(() => seen.find((s) => s.event === event && test(s.data))?.data, ms);
    return { user, ask, seen, got, socket };
  }
  const soon = { time: "07:30", days: [1, 2, 3, 4, 5, 6, 7], timeZone: "Asia/Tashkent" };
  const dueNow = (id, data = {}) => db.reminder.update({ where: { id }, data: { nextAt: new Date(), ...data } });
  const row = (id) => db.reminder.findUnique({ where: { id } });
  const press = async (p, message, data) => p.ask("POST", `/bots/${bot.id}/callback`, { messageId: message.id, data });
  const [a, b, c, d] = await Promise.all(["ali", "bek", "vali", "dono"].map((n) => person(n)));

  const parts = [
    async function text() {
      const bad = await Promise.all([
        a.ask("POST", "/reminders", { ...soon, way: "TEXT", text: " " }),
        a.ask("POST", "/reminders", { ...soon, way: "TEXT", text: "x", timeZone: "Mars/Base" }),
        a.ask("POST", "/reminders", { ...soon, way: "TEXT", text: "x", days: [], date: "2020-01-01" }),
        a.ask("POST", "/reminders", { ...soon, way: "TEXT", text: "x", days: [], date: "2027-02-31" })
      ]);
      check("wrong plans are refused", bad.every((r) => r.status === 400 && r.body.message), bad);
      const made = await a.ask("POST", "/reminders", { ...soon, way: "TEXT", text: "suv ichish" });
      check("a plan is kept", made.status === 201 && made.body.nextAt, made);
      const { id } = made.body;
      const others = [await b.ask("DELETE", `/reminders/${id}`), await b.ask("PUT", `/reminders/${id}`, { ...soon, way: "TEXT", text: "x" }), await b.ask("POST", `/reminders/${id}/done`)];
      check("nobody else can touch it", others.every((r) => r.status === 404), others);
      await dueNow(id);
      const message = await a.got("message:new", (m) => m.text?.includes("suv ichish"));
      check("it comes as a message with buttons", message?.senderId === bot.id && message.replyMarkup?.inline_keyboard[0].length === 2, message);
      const after = await row(id);
      check("the next day is planned", after.nextAt > new Date() && after.againAt === null, after);
      await wait(1500);
      check("it comes once", a.seen.filter((s) => s.event === "message:new" && s.data.text?.includes("suv ichish")).length === 1);
      await press(a, message, `/later ${id}`);
      const snoozed = await until(async () => (await row(id)).againAt);
      check("later means in ten minutes", Math.abs(snoozed - Date.now() - 600_000) < 5000, snoozed);
      const edited = await a.got("message:edited", (m) => m.id === message.id);
      check("the pressed buttons are gone", edited?.replyMarkup === null && edited.text.includes("10 daqiqadan"), edited);
      check("an old button does nothing", (await press(a, message, `/done ${id}`)).status === 404);
      check("deleting", (await a.ask("DELETE", `/reminders/${id}`)).status === 200 && (await a.ask("GET", "/reminders")).body.reminders.length === 0);
    },
    async function voice() {
      const { body } = await b.ask("POST", "/reminders", { ...soon, way: "VOICE", text: "dars <1> & 2" });
      await dueNow(body.id);
      const message = await b.got("message:new", (m) => m.text?.includes("dars"), 25_000);
      check("the voice message comes", message?.type === "VOICE" && message.durationSec > 0, { message, log: log.slice(-500) });
      if (message?.fileUrl) {
        const audio = await fetch(new URL(message.fileUrl, BASE));
        check("its sound can be fetched", audio.ok && (await audio.arrayBuffer()).byteLength > 3000, audio.status);
      }
    },
    async function answered() {
      const { body } = await c.ask("POST", "/reminders", { ...soon, way: "CALL", text: "onamga tel" });
      check("no call before its time", (await c.ask("GET", "/reminders/call")).body.call === null);
      await dueNow(body.id);
      const call = await c.got("reminder:call");
      check("the app rings", call?.say.includes("onamga tel") && call.bot.id === bot.id && call.ringMs > 30_000, call);
      check("an app opened later learns of it", (await c.ask("GET", "/reminders/call")).body.call?.callId === call.callId);
      check("a stranger can't answer", (await a.ask("POST", "/reminders/call", { callId: call.callId, answer: "accept" })).body.ok === false);
      check("answering", (await c.ask("POST", "/reminders/call", { callId: call.callId, answer: "accept" })).body.ok === true);
      check("other devices stop ringing", await c.got("reminder:call:end", (e) => e.callId === call.callId));
      const after = await row(body.id);
      check("an answered call isn't repeated", after.againAt === null && after.tries === 0 && after.nextAt > new Date(), after);
      await dueNow(body.id);
      const second = await c.got("reminder:call", (x) => x.callId !== call.callId);
      await c.ask("POST", "/reminders/call", { callId: second.callId, answer: "decline" });
      check("a declined call leaves a message", await c.got("message:new", (m) => m.text?.includes("onamga tel")));
    },
    async function missed() {
      const { body } = await d.ask("POST", "/reminders", { ...soon, way: "CALL", text: "dori ichish" });
      await dueNow(body.id);
      const first = await d.got("reminder:call");
      const again = await until(async () => (await row(body.id)).againAt);
      check("the next call is written down at once", Math.abs(again - Date.now() - 340_000) < 5000, again);
      check("nobody answered: the ringing ends", await d.got("reminder:call:end", (e) => e.callId === first.callId, 45_000));
      check("no message after the first miss", !d.seen.some((s) => s.event === "message:new"));
      await db.reminder.update({ where: { id: body.id }, data: { againAt: new Date() } });
      check("it calls a second time", await d.got("reminder:call", (x) => x.callId !== first.callId));
      await db.reminder.update({ where: { id: body.id }, data: { againAt: new Date() } });
      const message = await d.got("message:new");
      check("then it writes", message?.text.startsWith("Qo'ng'iroq qildim"), message);
      const { body: old } = await d.ask("POST", "/reminders", { ...soon, way: "CALL", text: "kechikkan" });
      await dueNow(old.id, { nextAt: new Date(Date.now() - 3600_000) });
      const late = await d.got("message:new", (m) => m.text?.includes("kechikkan"));
      check("long after its time it writes and doesn't call", late && !late.text.startsWith("Qo'ng'iroq"), late);
    },
    async function chat() {
      const e = await person("eldor", true);
      await e.ask("POST", `/bots/${bot.id}/start`);
      check("the bot explains itself", await e.got("message:new", (m) => m.senderId === bot.id && m.text.includes("/list")));
      const say = (text) => e.socket.emit("message:send", { recipientId: bot.id, type: "TEXT", text });
      say("har kuni 7:30 da yugurish");
      const set = await e.got("message:new", (m) => m.senderId === bot.id && m.text.startsWith("Eslataman"));
      const r = await db.reminder.findFirst({ where: { userId: e.user.id } });
      check("a reminder set by writing", set?.text.includes("Har kuni, 07:30") && r?.days.length === 7, { set, r });
      await press(e, set, `/way ${r.id} CALL`);
      check("choosing a call", await until(async () => (await row(r.id)).way === "CALL"));
      const card = await e.got("message:edited", (m) => m.id === set.id);
      check("the message shows the choice", card?.text.includes("qo'ng'iroq") && card.replyMarkup, card);
      say("1 daqiqadan keyin manga qongiroq qivor");
      const promised = await e.got("message:new", (m) => m.senderId === bot.id && m.text.startsWith("Bo'ldi, qo'ng'iroq qilaman"));
      const wish = await db.reminder.findFirst({ where: { userId: e.user.id, way: "CALL", id: { not: r.id } } });
      check("a call asked for in words", promised && wish && Math.abs(wish.nextAt - Date.now() - 60_000) < 5000, { promised, wish });
      await dueNow(wish.id);
      const ringing = await e.got("reminder:call", (x) => x.reminderId === wish.id);
      check("it rings and says why", ringing?.say === "Qo'ng'iroq qilishimni so'ragan eding.", ringing);
      await e.ask("POST", "/reminders/call", { callId: ringing.callId, answer: "accept" });
      say("salom");
      check("other words get an explanation", await e.got("message:new", (m) => m.text?.startsWith("Vaqtini tushunmadim")));
      const console_ = await db.user.findUnique({ where: { email: "server-console@bots.invalid" } });
      await db.botChat.create({ data: { botId: console_.id, userId: e.user.id } });
      e.socket.emit("message:send", { recipientId: console_.id, type: "TEXT", text: "/stats" });
      check("Cardinal still answers", await e.got("message:new", (m) => m.senderId === console_.id && m.text.includes("Server holati")));
      await e.ask("POST", `/bots/${bot.id}/stop`);
      await dueNow(r.id, { way: "TEXT" });
      await wait(2500);
      check("a stopped bot keeps silent and doesn't insist", (await row(r.id)).againAt === null && !e.seen.some((s) => s.event === "message:new" && s.data.text?.startsWith("Shuni")));
    }
  ];
  await Promise.all(parts.map((part) => part().catch((error) => check(part.name, false, String(error.stack)))));
  const errors = log.split("\n").filter((l) => /error|xato/i.test(l) && !/smtp/i.test(l));
  check("nothing in the log of errors", errors.length === 0, errors.slice(0, 5));
} catch (error) {
  failed++;
  console.error(error);
} finally {
  sockets.forEach((s) => s.close());
  child?.kill();
  await wait(500);
  await db?.$disconnect();
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`).catch((e) => console.error(String(e)));
  await admin.$disconnect();
  fs.rmSync(work, { recursive: true, force: true });
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
