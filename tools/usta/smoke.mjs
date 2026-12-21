/** Starts the repaired server on an empty test database and uses it a little. Arguments: the "ci" copy, the work folder. */
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import { cleanEnv, killTree, run } from "./run.mjs";

const [, , ci, work] = process.argv;
const server = path.join(ci, "apps/server");
const database = process.env.USTA_DATABASE_URL;
const need = createRequire(path.join(server, "package.json"));
const { PrismaClient } = need("@prisma/client");
const jwt = need("jsonwebtoken");
const { io } = createRequire(path.join(ci, "apps/wails-desktop/frontend/package.json"))("socket.io-client");

const db = new PrismaClient({ datasources: { db: { url: database } } });
const [{ name }] = await db.$queryRawUnsafe("SELECT current_database() AS name");
if (name !== "chat_usta") throw new Error(`Sinov bazasi emas: ${name}`);
await db.$executeRawUnsafe("DROP SCHEMA public CASCADE");
await db.$executeRawUnsafe("CREATE SCHEMA public");
const pushed = await run(process.execPath, [path.join(ci, "node_modules/prisma/build/index.js"), "db", "push", "--skip-generate"], { cwd: server, env: { DATABASE_URL: database } });
if (!pushed.ok) throw new Error(`Sinov bazasi tayyorlanmadi: ${pushed.all.slice(-800)}`);

const port = await new Promise((resolve) => {
  const probe = net.createServer().listen(0, "127.0.0.1", () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});
const home = path.join(work, "smoke");
fs.rmSync(home, { recursive: true, force: true });
fs.mkdirSync(path.join(home, "uploads"), { recursive: true });
const secret = "usta-smoke-secret-0123456789";
const url = `http://127.0.0.1:${port}`;
let log = "";
// The code was written a minute ago and nobody has read it: it sees only its own folders and starts no programs.
const child = spawn(
  process.execPath,
  ["--permission", "--allow-addons", "--allow-worker", `--allow-fs-read=${path.join(ci, "*")}`, `--allow-fs-read=${path.join(home, "*")}`, `--allow-fs-write=${path.join(home, "*")}`, path.join(server, "dist/index.js")],
  {
    cwd: home,
    windowsHide: true,
    env: {
      ...cleanEnv, DATABASE_URL: database, PORT: String(port), CLIENT_URL: url, PUBLIC_BASE_URL: url, JWT_SECRET: secret,
      SMTP_HOST: "127.0.0.1", SMTP_PORT: "9", SMTP_FROM: "usta@example.com", UPLOAD_DIR: "uploads"
    }
  }
);
for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (d) => (log = (log + d).slice(-20_000)));

const startedAt = Date.now();
/** Long enough for what starts a little later, such as the schedulers. */
const WATCH_MS = 8000;
const dead = () => child.exitCode !== null;
const failures = [];
const expect = (what, ok) => ok || failures.push(what);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (check, ms = 10_000) => {
  for (const end = Date.now() + ms; Date.now() < end && !dead(); await wait(100)) {
    const value = await Promise.resolve(check()).catch(() => null);
    if (value) return value;
  }
  return null;
};
const sockets = [];
try {
  const up = await until(async () => (await fetch(`${url}/health`)).ok, 30_000);
  expect("server ishga tushmadi", up);
  if (up) {
    const person = (id, isAdmin = false) =>
      db.user.create({ data: { id, email: `${id}@example.com`, displayName: id, passwordHash: "!", isEmailVerified: true, isAdmin } });
    await person("ali");
    await person("vali", true);
    await person("begona");
    await db.friendship.create({ data: { senderId: "ali", receiverId: "vali", status: "ACCEPTED" } });
    const token = (id) => jwt.sign({ userId: id, email: `${id}@example.com`, type: "access" }, secret, { expiresIn: "10m" });
    const ask = (route, id, body) =>
      fetch(url + route, {
        method: body ? "POST" : "GET",
        headers: { ...(id && { authorization: `Bearer ${token(id)}` }), "content-type": "application/json" },
        ...(body && { body: JSON.stringify(body) })
      });
    expect("tokensiz odam ichkariga kirdi", (await ask("/users")).status === 401);
    expect("oddiy odam admin paneliga kirdi", (await ask("/monitor/api/stats", "ali")).status === 403);
    expect("admin paneli ochilmadi", (await ask("/monitor/api/stats", "vali")).ok);
    expect("profil ochilmadi", (await ask("/auth/me", "ali")).ok);

    const connect = async (id) => {
      const socket = io(url, { transports: ["websocket"], auth: { token: token(id), clientType: "desktop", clientVersion: "9.9.9" } });
      sockets.push(socket);
      await until(() => socket.connected);
      expect(`${id} ulana olmadi`, socket.connected);
      return socket;
    };
    const ali = await connect("ali");
    const vali = await connect("vali");
    const refused = await new Promise((resolve) => {
      ali.emit("message:send", { recipientId: "begona", type: "TEXT", text: "sinov" }, resolve);
      setTimeout(resolve, 5000);
    });
    expect("do'st bo'lmagan odamga xabar ketdi", refused?.ok === false);
    const got = new Promise((resolve) => vali.on("message:new", (m) => m.senderId === "ali" && resolve(m)));
    ali.emit("message:send", { recipientId: "vali", type: "TEXT", text: "sinov" }, () => undefined);
    expect("shaxsiy xabar yetib bormadi", (await Promise.race([got, wait(8000)]))?.text === "sinov");
    const history = await ask("/messages/ali?limit=5", "vali");
    expect("yozishma o'qilmadi", history.ok && (await history.json()).messages.length === 1);
    expect("chatlar ro'yxati ochilmadi", (await ask("/users", "vali")).ok);
    const group = await ask("/groups", "ali", { name: "Sinov", memberIds: ["vali"] });
    expect("guruh yaratilmadi", group.ok);
    expect("guruhlar ochilmadi", (await ask("/groups", "vali")).ok);
    while (!dead() && Date.now() - startedAt < WATCH_MS) await wait(200);
    const errors = log.split("\n").filter((line) => /error/i.test(line));
    expect(`jurnalda xato: ${errors[0]}`, !errors.length);
  }
} catch (error) {
  failures.push(`sinov to'xtadi: ${error.message}`);
} finally {
  expect("server qulab tushdi", !dead());
  sockets.forEach((s) => s.disconnect());
  killTree(child);
  await db.$disconnect();
}
if (failures.length) console.log(`${failures.join("\n")}\n\nJurnal:\n${log.slice(-2500)}`);
process.exit(failures.length ? 1 : 0);
