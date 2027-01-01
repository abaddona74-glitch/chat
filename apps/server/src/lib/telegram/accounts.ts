import { randomUUID } from "node:crypto";
import type { TelegramClient, User } from "@mtcute/node";
import type { Server } from "socket.io";
import { prisma } from "../prisma.js";
import { fetchFiles, fetchMissed, listen } from "./bridge.js";
import { clients, explain, inputPeer, isSignedOut, newClient, telegramKeys } from "./clients.js";
import { seal, unseal } from "./seal.js";

const LINK_TTL_MS = 5 * 60_000;
const LOGOUT_TIMEOUT_MS = 10_000;
/** Telegram watches unofficial apps for mass messages: this is for one's own people, not for a mailing. */
export const MAX_CONTACTS = 50;

type Step =
  | { status: "starting" }
  | { status: "qr"; url: string }
  | { status: "password"; wrong: boolean }
  | { status: "failed"; message: string };

type Attempt = { step: Step; cancel: AbortController; givePassword?: (password: string) => void };

/** Links being made now, or the last one that failed. */
const attempts = new Map<string, Attempt>();

// ── Linking ──

export async function telegramState(userId: string) {
  if (!telegramKeys) return { status: "unavailable" as const };
  const attempt = attempts.get(userId);
  if (attempt) return attempt.step;
  const account = await prisma.telegramAccount.findUnique({ where: { userId }, select: { name: true } });
  if (!account) return { status: "none" as const };
  const contacts = await prisma.telegramContact.count({ where: { ownerId: userId, active: true } });
  return { status: "linked" as const, name: account.name, contacts, isConnected: clients.has(userId) };
}

export function cancelLink(userId: string) {
  attempts.get(userId)?.cancel.abort();
  attempts.delete(userId);
}

/** Starts showing QR codes. Everything after that is seen in telegramState(). */
export async function beginLink(io: Server, userId: string) {
  if (!telegramKeys || (await prisma.telegramAccount.count({ where: { userId } })) > 0) return;
  cancelLink(userId);
  const attempt: Attempt = { step: { status: "starting" }, cancel: new AbortController() };
  attempts.set(userId, attempt);
  void link(io, userId, attempt, telegramKeys);
}

async function link(io: Server, userId: string, attempt: Attempt, keys: NonNullable<typeof telegramKeys>) {
  const abortSignal = AbortSignal.any([attempt.cancel.signal, AbortSignal.timeout(LINK_TTL_MS)]);
  const client = newClient(keys);
  client.onError.add(() => undefined);
  let signedIn = false;
  try {
    let wrong = false;
    const person = await untilAborted(
      client.signInQr({
        abortSignal,
        onUrlUpdated: (url) => (attempt.step = { status: "qr", url }),
        onQrScanned: () => (attempt.step = { status: "starting" }),
        // Asked again after a wrong one.
        password: () => {
          attempt.step = { status: "password", wrong };
          return new Promise<string>((resolve) => {
            attempt.givePassword = (password) => {
              attempt.givePassword = undefined;
              attempt.step = { status: "starting" };
              resolve(password);
            };
          });
        },
        invalidPasswordCallback: () => void (wrong = true)
      }),
      abortSignal
    );
    signedIn = true;
    const session = seal(await client.exportSession(), userId, keys.sessionKey);
    abortSignal.throwIfAborted();
    await prisma.telegramAccount.create({
      data: { userId, telegramId: BigInt(person.id), name: person.displayName, session }
    });
    await run(io, userId, client);
    attempts.delete(userId);
  } catch (error) {
    if (signedIn) {
      await logOut(client);
      await forget(io, userId, client).catch(console.error);
    } else void client.destroy().catch(() => undefined);
    if (attempts.get(userId) !== attempt) return;
    if (!abortSignal.aborted) console.error("[Telegram] Ulab bo'lmadi:", error);
    attempt.step = {
      status: "failed",
      message: abortSignal.aborted ? "Vaqt tugadi. Qaytadan urinib ko'ring." : explain(error)
    };
  }
}

/** The library does not stop waiting for a password by itself. */
function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    work.then(resolve, reject);
  });
}

/** False when no password is being waited for. */
export function givePassword(userId: string, password: string): boolean {
  const give = attempts.get(userId)?.givePassword;
  give?.(password);
  return Boolean(give);
}

// ── Running ──

async function run(io: Server, userId: string, client: TelegramClient) {
  client.onError.add((error) => {
    if (isSignedOut(error) && clients.get(userId) === client) void forget(io, userId, client).catch(console.error);
  });
  const contacts = await prisma.telegramContact.findMany({ where: { ownerId: userId, active: true }, select: { userId: true } });
  listen(io, userId, client);
  clients.set(userId, client);
  await client.startUpdatesLoop();
  for (const contact of contacts) {
    await fetchMissed(io, client, contact.userId).catch((error) => {
      client.onError.emit(error);
      console.error("[Telegram] O'tkazib yuborilganlar olinmadi:", error);
    });
    await fetchFiles(io, client, contact.userId).catch((error) => console.error("[Telegram] Fayllar olinmadi:", error));
  }
}

/** Connects everyone who has linked their Telegram. One who can't connect does not hold up the others. */
export async function startTelegram(io: Server) {
  const keys = telegramKeys;
  if (!keys) return;
  const start = async ({ userId, session }: { userId: string; session: string }) => {
    const client = newClient(keys);
    try {
      await client.importSession(unseal(session, userId, keys.sessionKey));
      await client.getMe();
      await run(io, userId, client);
    } catch (error) {
      console.error("[Telegram] Hisob ishga tushmadi:", error);
      if (isSignedOut(error)) await forget(io, userId, client);
      else if (!clients.has(userId)) void client.destroy().catch(() => undefined);
    }
  };
  await Promise.all((await prisma.telegramAccount.findMany()).map(start));
}

// ── Unlinking ──

async function logOut(client: TelegramClient): Promise<boolean> {
  const late = new Promise<false>((resolve) => setTimeout(resolve, LOGOUT_TIMEOUT_MS, false).unref());
  return Promise.race([client.logOut().then(() => true, () => false), late]);
}

/** Removes the session from here. The history stays, but nothing more comes or goes. */
async function forget(io: Server, userId: string, client?: TelegramClient) {
  if (clients.get(userId) === client) clients.delete(userId);
  await prisma.$transaction([
    prisma.telegramAccount.deleteMany({ where: { userId } }),
    prisma.telegramContact.updateMany({ where: { ownerId: userId }, data: { active: false } }),
    // Another Telegram account numbers its messages in its own way.
    prisma.telegramMessage.deleteMany({ where: { contact: { ownerId: userId } } })
  ]);
  await client?.destroy().catch(() => undefined);
  io.to(`user:${userId}`).emit("telegram:changed");
}

/** Returns false when Telegram could not be told: then the session has to be closed from the phone. */
export async function unlink(io: Server, userId: string): Promise<boolean> {
  cancelLink(userId);
  const client = clients.get(userId);
  const loggedOut = client ? await logOut(client) : false;
  await forget(io, userId, client);
  return loggedOut;
}

// ── Choosing people ──

type Candidate = { id: string; name: string; username: string | null; accessHash: string };

/** Those last offered to each user; only they can be chosen. */
const offered = new Map<string, Map<string, Candidate>>();

function asCandidate(user: User): Candidate | null {
  const { inputPeer } = user;
  if (user.isSelf || user.isBot || user.isDeleted || user.isSupport || inputPeer._ !== "inputPeerUser") return null;
  return { id: String(user.id), name: user.displayName, username: user.username, accessHash: inputPeer.accessHash.toString() };
}

/** People from the latest chats, then the rest of the contacts. */
export async function listPeople(userId: string) {
  const client = clients.get(userId);
  if (!client) return null;
  const found = new Map<string, Candidate>();
  const add = (user: User) => {
    const candidate = asCandidate(user);
    if (candidate && !found.has(candidate.id)) found.set(candidate.id, candidate);
  };
  for await (const dialog of client.iterDialogs({ limit: 200, archived: "keep" })) {
    if (dialog.peer.type === "user") add(dialog.peer);
  }
  (await client.getContacts()).forEach(add);
  offered.set(userId, found);

  const chosen = await prisma.telegramContact.findMany({
    where: { ownerId: userId, active: true },
    include: { user: { select: { displayName: true } } }
  });
  const chosenIds = new Set(chosen.map((c) => String(c.telegramId)));
  return [
    // Someone chosen long ago may be in neither list.
    ...chosen
      .filter((c) => !found.has(String(c.telegramId)))
      .map((c) => ({ id: String(c.telegramId), name: c.user.displayName, username: null, isChosen: true })),
    ...[...found.values()].map(({ id, name, username }) => ({ id, name, username, isChosen: chosenIds.has(id) }))
  ];
}

/** Makes exactly these people the chosen ones. Returns what is wrong, or null. */
export async function choosePeople(io: Server, userId: string, telegramIds: string[]): Promise<string | null> {
  const client = clients.get(userId);
  if (!client) return "Telegram ulanmagan.";
  const wanted = new Set(telegramIds);
  if (wanted.size > MAX_CONTACTS) return `Ko'pi bilan ${MAX_CONTACTS} kishini tanlash mumkin.`;
  const known = new Map(
    (await prisma.telegramContact.findMany({ where: { ownerId: userId } })).map((c) => [String(c.telegramId), c])
  );
  const added = [...wanted].filter((id) => !known.get(id)?.active);
  const candidates = added.flatMap((id) => offered.get(userId)?.get(id) ?? []);
  if (candidates.length < added.length) return "Ro'yxat eskirgan. Uni qaytadan oching.";

  await prisma.telegramContact.updateMany({
    where: { ownerId: userId, active: true, telegramId: { notIn: [...wanted].map(BigInt) } },
    data: { active: false }
  });
  for (const { id, name, accessHash } of candidates) {
    const telegramId = BigInt(id);
    const [dialog] = await client.getPeerDialogs(inputPeer({ telegramId, accessHash }));
    // Only what is written from now on comes over.
    const state = { accessHash, active: true, lastMessageId: dialog?.lastMessage?.id ?? 0 };
    const existing = known.get(id);
    if (existing) {
      await prisma.telegramContact.update({
        where: { userId: existing.userId },
        data: { ...state, user: { update: { displayName: name } } }
      });
    } else {
      await prisma.user.create({
        data: {
          // Nobody can register or sign in with it: .invalid has no mail and "!" is no password's hash.
          email: `${randomUUID()}@telegram.invalid`,
          passwordHash: "!",
          displayName: name,
          isEmailVerified: true,
          telegramContact: { create: { ...state, telegramId, ownerId: userId } }
        }
      });
    }
  }
  io.to(`user:${userId}`).emit("telegram:changed");
  return null;
}
