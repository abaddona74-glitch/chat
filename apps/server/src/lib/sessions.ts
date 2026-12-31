import crypto from "node:crypto";
import type { Request } from "express";
import type { Server } from "socket.io";
import { prisma } from "./prisma.js";
import { readTokenExpiry, signAccessToken, verifyAccessToken } from "./auth.js";

export type SignedIn = {
  userId: string;
  email: string;
  /** Null for a token signed before sessions existed. */
  sessionId: string | null;
};

const SEEN_EVERY_MS = 5 * 60 * 1000;

/** An IPv4 address without the IPv6 wrapping Node gives it. */
const plainIp = (ip: string) => ip.replace(/^::ffff:/, "").slice(0, 45);

const sessionRoom = (sessionId: string) => `session:${sessionId}`;
const legacyRoom = (userId: string) => `legacy-session:${userId}`;

/** The room by which this device can be signed out. */
export const roomOfDevice = ({ userId, sessionId }: SignedIn) =>
  sessionId ? sessionRoom(sessionId) : legacyRoom(userId);

/** Remembers the device that signs in and gives its token. */
export async function openSession(user: { id: string; email: string }, req: Request): Promise<string> {
  const id = crypto.randomUUID();
  const token = signAccessToken(user.id, user.email, id);
  await prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lte: new Date() } } });
  await prisma.session.create({
    data: {
      id,
      userId: user.id,
      userAgent: req.get("user-agent")?.slice(0, 300) ?? null,
      ip: req.ip ? plainIp(req.ip) : null,
      expiresAt: readTokenExpiry(token)
    }
  });
  return token;
}

/** Whose token this is, or null when it must not be let in. Throws only when the database can't answer. */
export async function readSession(token: string): Promise<SignedIn | null> {
  let payload: ReturnType<typeof verifyAccessToken>;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return null;
  }
  const { userId, email, sid } = payload;

  if (sid) {
    const session = await prisma.session.findUnique({ where: { id: sid }, select: { userId: true, lastSeenAt: true } });
    if (session?.userId !== userId) return null;
    if (Date.now() - session.lastSeenAt.getTime() > SEEN_EVERY_MS) {
      void prisma.session
        .updateMany({ where: { id: sid }, data: { lastSeenAt: new Date() } })
        .catch(() => undefined);
    }
    return { userId, email, sessionId: sid };
  }

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { legacyTokensRevokedAt: true } });
  if (!user) return null;
  if (user.legacyTokensRevokedAt && (payload.iat ?? 0) * 1000 <= user.legacyTokensRevokedAt.getTime()) return null;
  return { userId, email, sessionId: null };
}

/** What the device says about itself when it connects: at sign-in through Google only the browser is known. */
export async function describeSession(
  sessionId: string,
  device: { userAgent?: string; ip: string; clientType: string; clientVersion: string | null }
) {
  await prisma.session.updateMany({
    where: { id: sessionId },
    data: { ...device, ip: plainIp(device.ip), userAgent: device.userAgent?.slice(0, 300), lastSeenAt: new Date() }
  });
}

function signOutRooms(io: Server, rooms: string[]) {
  if (rooms.length === 0) return;
  io.to(rooms).emit("session:revoked");
  io.in(rooms).disconnectSockets(true);
}

/** Signs one device out. False when the user has no such session. */
export async function closeSession(io: Server, userId: string, sessionId: string): Promise<boolean> {
  const { count } = await prisma.session.deleteMany({ where: { id: sessionId, userId } });
  if (count > 0) signOutRooms(io, [sessionRoom(sessionId)]);
  return count > 0;
}

/** Signs out every device of the user but `keepId`, the ones with an old token too. */
export async function closeOtherSessions(io: Server, userId: string, keepId: string | null) {
  const others = await prisma.session.findMany({
    where: { userId, ...(keepId && { id: { not: keepId } }) },
    select: { id: true }
  });
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { id: { in: others.map((s) => s.id) } } }),
    prisma.user.update({ where: { id: userId }, data: { legacyTokensRevokedAt: new Date() } }),
    prisma.userDeviceToken.deleteMany({ where: { userId, sessionId: null } })
  ]);
  signOutRooms(io, [legacyRoom(userId), ...others.map((s) => sessionRoom(s.id))]);
}
