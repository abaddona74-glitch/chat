import type { Server } from "socket.io";
import { prisma } from "./prisma.js";

/** What the blocked person sees instead of the real presence of the blocker. */
export const HIDDEN_PRESENCE = { isOnline: false, lastSeenAt: null, statusText: null, statusEmoji: null } as const;

/** Whether either of the two has blocked the other. */
export async function areBlocked(aId: string, bId: string): Promise<boolean> {
  const count = await prisma.block.count({
    where: {
      OR: [
        { blockerId: aId, blockedId: bId },
        { blockerId: bId, blockedId: aId }
      ]
    }
  });
  return count > 0;
}

/** Everyone the user has blocked, and everyone who has blocked the user. */
export async function blocksOf(userId: string): Promise<{ blocked: Set<string>; blockedBy: Set<string> }> {
  const rows = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true }
  });
  return {
    blocked: new Set(rows.filter((b) => b.blockerId === userId).map((b) => b.blockedId)),
    blockedBy: new Set(rows.filter((b) => b.blockedId === userId).map((b) => b.blockerId))
  };
}

/** Tells everyone about the user's presence, except the people the user has blocked. */
export async function emitPresence<T extends { userId: string }>(io: Server, event: string, payload: T) {
  const rows = await prisma.block
    .findMany({ where: { blockerId: payload.userId }, select: { blockedId: true } })
    .catch(() => null);
  // Better nobody hears of it than someone who must not.
  if (!rows) return;
  io.except(rows.map((b) => `user:${b.blockedId}`)).emit(event, payload);
}
