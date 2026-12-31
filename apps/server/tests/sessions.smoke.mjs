// Runs the built server on a database of its own; signs devices out and blocks people. Needs: npm run build, a local PostgreSQL.
// node apps/server/tests/sessions.smoke.mjs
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
const bcrypt = need("bcryptjs");
const { io } = createRequire(path.join(root, "apps/wails-desktop/frontend/package.json"))("socket.io-client");

const own = need("dotenv").parse(fs.readFileSync(path.join(server, ".env")));
const NAME = "chat_sessions_smoke";
const url = new URL(own.DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("The database must be on this computer.");
const admin = new PrismaClient({ datasources: { db: { url: own.DATABASE_URL } } });
url.pathname = `/${NAME}`;
const PORT = 47832;
const BASE = `http://127.0.0.1:${PORT}`;
const JWT_SECRET = "sessions-smoke-secret-0123456789";
const PASSWORD = "smoke-password";
const work = fs.mkdtempSync(path.join(os.tmpdir(), "chat-sessions-"));
fs.mkdirSync(path.join(work, "uploads"));

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failed = 0;
const check = (name, ok, seen) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(seen)}`}`);
};
async function until(what, ms = 6000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(50)) {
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
  const passwordHash = await bcrypt.hash(PASSWORD, 4);

  const ask = async (token, method, route, body) => {
    const r = await fetch(`${BASE}${route}`, {
      method,
      headers: { ...(token && { authorization: `Bearer ${token}` }), "content-type": "application/json" },
      body: body && JSON.stringify(body)
    });
    return { status: r.status, body: await r.json() };
  };
  const newUser = (name) =>
    db.user.create({ data: { email: `${name}@chat.invalid`, displayName: name, passwordHash, isEmailVerified: true } });
  /** An open app with this token. */
  async function open(token, clientType = "desktop") {
    const seen = [];
    const socket = io(BASE, { auth: { token, clientType, clientVersion: "9.9.9" }, transports: ["websocket"], reconnection: false });
    sockets.push(socket);
    socket.onAny((event, data) => seen.push({ event, data }));
    socket.on("connect_error", (e) => seen.push({ event: "connect_error", data: e.message }));
    await until(() => socket.connected || seen.length);
    const got = (event, test = () => true, ms) => until(() => seen.find((s) => s.event === event && test(s.data)), ms);
    const send = (event, data) => socket.timeout(5000).emitWithAck(event, data);
    return { token, socket, seen, got, send, ask: (...rest) => ask(token, ...rest) };
  }
  async function signIn(name, clientType) {
    const { body } = await ask(null, "POST", "/auth/login", { email: `${name}@chat.invalid`, password: PASSWORD });
    return open(body.token, clientType);
  }
  const legacyToken = (user) => jwt.sign({ userId: user.id, email: user.email, type: "access" }, JWT_SECRET, { expiresIn: "10m" });

  const parts = [
    async function sessions() {
      const user = await newUser("ali");
      const [pc, phone, thief] = [await signIn("ali"), await signIn("ali", "mobile"), await signIn("ali", "web")];
      const list = await until(async () => {
        const { body } = await pc.ask("GET", "/auth/sessions");
        return body.sessions?.every((s) => s.clientType && s.clientVersion === "9.9.9" && s.ip) && body.sessions;
      });
      check("every device is listed, one of them is this one", list?.length === 3 && list.filter((s) => s.isCurrent).length === 1, list);

      await phone.ask("POST", "/users/push-token", { token: "p".repeat(40), platform: "android" });
      const phoneId = jwt.decode(phone.token).sid;
      const stranger = await newUser("begona");
      const other = await signIn("begona");
      check("nobody signs out another person's device", (await other.ask("DELETE", `/auth/sessions/${phoneId}`)).status === 404, stranger.id);
      check("one device is signed out", (await pc.ask("DELETE", `/auth/sessions/${phoneId}`)).status === 200);
      check("it is told and disconnected", (await phone.got("session:revoked")) && (await until(() => !phone.socket.connected)), phone.seen.slice(-3));
      check("its token is refused", (await phone.ask("GET", "/auth/me")).status === 401);
      check("it can't connect again", await (await open(phone.token)).got("connect_error"));
      check("it gets no more pushes", (await db.userDeviceToken.count({ where: { userId: user.id } })) === 0);
      check("the others stay", (await pc.ask("GET", "/auth/me")).status === 200 && thief.socket.connected);

      const old = await open(legacyToken(user));
      check("a token from before sessions still works", old.socket.connected && (await old.ask("GET", "/auth/me")).status === 200, old.seen);
      check("but can't sign the others out", (await old.ask("DELETE", "/auth/sessions")).status === 409);
      const upgraded = await old.ask("POST", "/auth/sessions/upgrade");
      check("it can get a session", Boolean(jwt.decode(upgraded.body.token)?.sid), upgraded);

      check("all others are signed out", (await pc.ask("DELETE", "/auth/sessions")).status === 200);
      const after = await Promise.all([thief.token, old.token, upgraded.body.token].map((t) => ask(t, "GET", "/auth/me")));
      check("the old token among them", after.every((r) => r.status === 401), after);
      check("their connections too", await until(() => !thief.socket.connected && !old.socket.connected));
      check("this device stays", pc.socket.connected && (await pc.ask("GET", "/auth/me")).status === 200);

      check("sign out", (await pc.ask("POST", "/auth/logout")).status === 200 && (await pc.ask("GET", "/auth/me")).status === 401);
    },

    async function passwordReset() {
      const user = await newUser("bek");
      const [app, old] = [await signIn("bek"), await open(legacyToken(user))];
      await db.user.update({ where: { id: user.id }, data: { resetCode: "123456", resetExpiresAt: new Date(Date.now() + 60_000) } });
      const reset = await ask(null, "POST", "/auth/reset-password", { email: user.email, code: "123456", newPassword: "another-password" });
      check("the password is changed", reset.status === 200, reset);
      check("a new password signs every device out", (await app.ask("GET", "/auth/me")).status === 401 && (await old.ask("GET", "/auth/me")).status === 401);
      const again = await ask(null, "POST", "/auth/login", { email: user.email, password: "another-password" });
      check("the new password signs in", (await ask(again.body.token, "GET", "/auth/me")).status === 200, again);
    },

    async function blocking() {
      const [vali, dono] = [await newUser("vali"), await newUser("dono")];
      const [v, d] = [await signIn("vali"), await signIn("dono")];
      const text = (to, body = "salom") => ({ recipientId: to.id, type: "TEXT", text: body });
      await db.friendship.create({ data: { senderId: vali.id, receiverId: dono.id, status: "ACCEPTED" } });
      const first = await d.send("message:send", text(vali));
      check("friends can write", first.ok, first);
      const planned = await d.send("message:schedule", { ...text(vali, "rejali"), chatMode: "user", delaySeconds: 3 });
      check("and plan a message", planned.ok, planned);

      check("block", (await v.ask("POST", `/friends/block/${dono.id}`)).status === 200);
      check("the blocker's devices know", await v.got("block:changed", (e) => e.userId === dono.id && e.isBlocked));
      check("the blocker looks offline", await d.got("presence:update", (e) => e.userId === vali.id && !e.isOnline));
      check("it is in the list", (await v.ask("GET", "/friends/blocked")).body.users[0]?.id === dono.id);
      const seenBy = async (p, who) => (await p.ask("GET", "/users")).body.users.find((u) => u.id === who.id);
      const [mine, theirs] = [await seenBy(v, dono), await seenBy(d, vali)];
      check("only the blocker sees the block", mine.isBlocked === true && theirs.isBlocked === false, { mine, theirs });
      check("presence is hidden in lists", theirs.isOnline === false && theirs.lastSeenAt === null, theirs);
      const found = await d.ask("GET", "/friends/search?q=vali");
      const hit = found.body.users.find((u) => u.id === vali.id);
      check("and in search", hit?.isOnline === false && hit.lastSeenAt === null, hit);

      const from = v.seen.length;
      const refused = {
        socket: await d.send("message:send", text(vali)),
        rest: await d.ask("POST", "/messages", text(vali)),
        forward: await d.ask("POST", "/messages/forward", { messageIds: [first.message.id], recipientId: vali.id }),
        edit: await d.send("message:edit", { messageId: first.message.id, text: "tahrir" }),
        editRest: await d.ask("PATCH", `/messages/${first.message.id}`, { text: "tahrir" }),
        schedule: await d.send("message:schedule", { ...text(vali), chatMode: "user", delaySeconds: 5 }),
        game: await d.send("game:invite", { recipientId: vali.id, game: "LOL" }),
        blocker: await v.send("message:send", text(dono))
      };
      check("no way to write", Object.values(refused).every((r) => r.ok === false || r.status === 403), refused);
      check("the blocked person isn't told", !/blok/i.test(refused.socket.error), refused.socket);
      d.socket.emit("typing:start", { recipientId: vali.id });
      d.socket.emit("message:react", { messageId: first.message.id, emoji: "👍" });
      d.socket.emit("call:offer", { recipientId: vali.id, sdp: { type: "offer", sdp: "x" } });
      d.socket.emit("p2p:transfer-request", { toUserId: vali.id, transferId: "t1", fileName: "a", fileSize: 1 });
      check("a file offer is declined at once", await d.got("p2p:transfer-declined", (e) => e.transferId === "t1"));
      await until(async () => (await db.scheduledMessage.findFirst({ where: { senderId: dono.id } })).status === "FAILED");
      const late = await db.scheduledMessage.findFirst({ where: { senderId: dono.id } });
      check("the planned message doesn't go", late.status === "FAILED", late);
      const leaked = v.seen.slice(from).filter((s) => !/^(presence|status|block)/.test(s.event));
      check("nothing reaches the blocker", leaked.length === 0, leaked);

      const group = await d.ask("POST", "/groups", { name: "tuzoq", memberIds: [vali.id] });
      check("nor by a new group", group.body.group && !group.body.group.members.some((m) => m.userId === vali.id), group);
      check("nor by adding to one", (await d.ask("POST", `/groups/${group.body.group.id}/members`, { memberIds: [vali.id] })).status === 400);
      await db.friendship.deleteMany({});
      check("nor by a friend request", (await d.ask("POST", "/friends/request", { targetUserId: vali.id })).status === 403);

      check("unblock", (await v.ask("DELETE", `/friends/block/${dono.id}`)).status === 200);
      check("the blocker is online again", await d.got("presence:update", (e) => e.userId === vali.id && e.isOnline));
      const back = await d.send("message:send", text(vali, "yana salom"));
      check("they can write again", back.ok && (await v.got("message:new", (m) => m.text === "yana salom")), back);
      check("nobody blocks themselves", (await v.ask("POST", `/friends/block/${vali.id}`)).status === 400);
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
  await wait(300);
  await db?.$disconnect();
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`).catch((e) => console.error(String(e)));
  await admin.$disconnect();
  fs.rmSync(work, { recursive: true, force: true });
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
