// Stands in for @mtcute/node in telegram.smoke.mjs: no network, the test says over IPC what happens in Telegram.
import { registerHooks } from "node:module";

// Loaded twice: by --import, to take the library's place, and then as the library.
const isLibrary = import.meta.url.endsWith("?library");
if (!isLibrary) {
  registerHooks({
    resolve: (name, context, next) =>
      name === "@mtcute/node" ? { url: import.meta.url + "?library", shortCircuit: true } : next(name, context)
  });
}

const { Long, tl } = await import("@mtcute/core");
export { Long, tl };
export class MemoryStorage {}

class Emitter {
  listeners = new Set();
  add(listener) { this.listeners.add(listener); }
  emit(value) { for (const listener of this.listeners) listener(value); }
}

const person = (id, displayName, more = {}) => ({
  id, displayName, username: null, type: "user", ...more,
  inputPeer: { _: "inputPeerUser", userId: id, accessHash: Long.fromString(`${id}99`) }
});
const ALI = person(1001, "Ali", { username: "ali" });
const VALI = person(1002, "Vali");
const world = { newest: 500, missed: [], readOut: 0, readIn: 0, failWith: null, history: [], downloads: true };
const tell = (call) => process.send?.(call);
const message = ({ id, chat = 1001, text = "", out = false, media = null, replyTo = null, ago = 0 }) => ({
  id, text, media, isOutgoing: out, isService: false, chat: { id: chat, type: "user" },
  date: new Date(Math.floor((Date.now() - ago) / 1000) * 1000), replyToMessage: replyTo && { id: replyTo }
});

/** Of `size` bytes, or the given ones in base64. */
const bytesOf = ({ bytes, size = 10 }) => (bytes ? Buffer.from(bytes, "base64") : Buffer.alloc(size, 7));

let current;
export class TelegramClient {
  onError = new Emitter();
  onNewMessage = new Emitter();
  onHistoryRead = new Emitter();
  constructor() { current = this; }
  async signInQr({ onUrlUpdated, password, invalidPasswordCallback }) {
    onUrlUpdated("tg://login?token=fake", new Date(Date.now() + 30_000));
    await new Promise((resolve) => (this.scanned = resolve));
    while ((await password()) !== "right") await invalidPasswordCallback();
    return person(1, "Egasi");
  }
  async exportSession() { return "SECRET-SESSION"; }
  async importSession(session) { tell({ call: "importSession", session }); }
  async getMe() { return person(1, "Egasi"); }
  async startUpdatesLoop() {}
  async destroy() {}
  async logOut() { tell({ call: "logOut" }); }
  async *iterDialogs() {
    yield { peer: ALI };
    yield { peer: person(1003, "Bot", { isBot: true }) };
    yield { peer: { id: -5, type: "chat" } };
  }
  async getContacts() { return [ALI, VALI]; }
  async getPeerDialogs() {
    return [{ lastMessage: { id: world.newest }, lastReadOutgoing: world.readOut, lastReadIngoing: world.readIn }];
  }
  async *iterHistory(peer, { minId }) {
    for (const m of [...world.missed].sort((a, b) => b.id - a.id)) if (m.id > minId) yield message(m);
  }
  async getMessages(peer, ids) {
    tell({ call: "getMessages", to: peer.userId, ids });
    return ids.map((id) => { const found = world.history.find((m) => m.id === id); return found ? message(found) : null; });
  }
  async *downloadAsIterable(file) {
    tell({ call: "download", name: file.fileName });
    if (file.slow) await new Promise((resolve) => setTimeout(resolve, file.slow));
    if (!world.downloads) throw new tl.RpcError(400, "FILE_REFERENCE_EXPIRED");
    const all = bytesOf(file);
    for (let i = 0; i < all.length; i += 1 << 20) yield all.subarray(i, i + (1 << 20));
  }
  async downloadAsBuffer(file) { return bytesOf(file); }
  async sendText(peer, text, { replyTo } = {}) {
    if (world.failWith) throw new tl.RpcError(400, world.failWith);
    const id = ++world.newest;
    tell({ call: "sendText", to: peer.userId, hash: peer.accessHash.toString(), text, replyTo, id });
    // The other side is quick: "read" comes before the answer to the sending does.
    if (text === "tez o'qildi") this.onHistoryRead.emit({ chatId: peer.userId, isOutbox: true, maxReadId: id });
    return { id };
  }
  async deleteMessagesById(peer, ids, { revoke } = {}) {
    if (world.failWith) throw new tl.RpcError(400, world.failWith);
    tell({ call: "deleteMessagesById", to: peer.userId, ids, revoke });
  }
  async readHistory(peer, { maxId }) { tell({ call: "readHistory", to: peer.userId, maxId }); }
}

if (isLibrary) process.on("message", ({ op, ...data }) => {
  if (op === "world") Object.assign(world, data);
  if (op === "scan") current.scanned();
  if (op === "message") { world.newest = Math.max(world.newest, data.id); current.onNewMessage.emit(message(data)); }
  if (op === "read") current.onHistoryRead.emit(data);
  if (op === "error") current.onError.emit(new tl.RpcError(401, data.text));
});
if (process.env.FAKE_TELEGRAM_WORLD) Object.assign(world, JSON.parse(process.env.FAKE_TELEGRAM_WORLD));
