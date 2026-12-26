import { prisma } from "./prisma.js";

/** How many messages each person sent me that I have not read. */
export async function unreadByUser(me: string): Promise<Map<string, number>> {
  const rows = await prisma.message.groupBy({
    by: ["senderId"],
    where: { recipientId: me, senderId: { not: me }, readAt: null, deletedForRecipient: false },
    _count: { _all: true }
  });
  return new Map(rows.map((row) => [row.senderId, row._count._all]));
}

/**
 * The same for groups. Apps report only the messages they showed, so everything
 * before the newest one I saw or wrote counts as read.
 */
export async function unreadByGroup(me: string): Promise<Map<string, number>> {
  const rows = await prisma.$queryRaw<{ groupId: string; count: number }[]>`
    SELECT mine."groupId", unread.count
    FROM "GroupMember" mine
    LEFT JOIN LATERAL (
      SELECT m."createdAt" FROM "GroupMessage" m
      WHERE m."groupId" = mine."groupId"
        AND (m."senderId" = ${me} OR EXISTS (
          SELECT 1 FROM "GroupMessageSeen" s WHERE s."messageId" = m."id" AND s."userId" = ${me}
        ))
      ORDER BY m."createdAt" DESC LIMIT 1
    ) last ON true
    CROSS JOIN LATERAL (
      SELECT COUNT(*)::int AS count FROM "GroupMessage" m
      WHERE m."groupId" = mine."groupId" AND m."senderId" <> ${me}
        AND m."createdAt" > GREATEST(mine."joinedAt", last."createdAt")
    ) unread
    WHERE mine."userId" = ${me} AND unread.count > 0`;
  return new Map(rows.map((row) => [row.groupId, row.count]));
}
