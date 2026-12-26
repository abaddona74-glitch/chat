import { prisma } from "./prisma.js";

/** Reactions as the apps get them with the message history. */
export const reactionSelect = { select: { emoji: true, userId: true }, orderBy: { id: "asc" } } as const;

const MAX_EMOJI_LENGTH = 32;

export const isReactionEmoji = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= MAX_EMOJI_LENGTH;

/** Puts the reaction, or takes it back when it is already there. Returns whether it is there now. */
export async function toggleReaction(
  target: { messageId: string } | { groupMessageId: string },
  userId: string,
  emoji: string
): Promise<boolean> {
  const removed = await prisma.reaction.deleteMany({ where: { ...target, userId, emoji } });
  if (removed.count > 0) return false;
  // Two quick taps may come at once: the second finds the row already there.
  await prisma.reaction.createMany({ data: [{ ...target, userId, emoji }], skipDuplicates: true });
  return true;
}
