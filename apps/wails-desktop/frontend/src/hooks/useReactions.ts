import { MutableRefObject, useCallback, useState } from "react";
import { Socket } from "socket.io-client";
import type { MessageReaction } from "../types";

/** Message id → emoji → who put it. */
export type ReactionMap = Record<string, Record<string, string[]>>;

/** The map with one reaction put or taken back. The same map when that changes nothing. */
export function withReaction(
  all: ReactionMap,
  messageId: string,
  userId: string,
  emoji: string,
  active: boolean,
): ReactionMap {
  const before = all[messageId]?.[emoji] ?? [];
  if (before.includes(userId) === active) return all;
  const { [emoji]: _, ...others } = all[messageId] ?? {};
  const after = active ? [...before, userId] : before.filter((id) => id !== userId);
  return { ...all, [messageId]: after.length ? { ...others, [emoji]: after } : others };
}

/** Takes over the reactions the server sent with the history. */
export function withHistory(
  all: ReactionMap,
  messages: { id: string; reactions?: MessageReaction[] }[],
): ReactionMap {
  const next = { ...all };
  for (const { id, reactions } of messages) {
    if (!reactions) continue;
    const byEmoji: Record<string, string[]> = {};
    for (const { emoji, userId } of reactions) (byEmoji[emoji] ??= []).push(userId);
    if (reactions.length) next[id] = byEmoji;
    else delete next[id];
  }
  return next;
}

type ReactionsOptions = {
  currentUserIdRef: MutableRefObject<string>;
  socketRef: MutableRefObject<Socket | null>;
};

/** Message reactions. The server keeps them; a tap shows at once and its answer confirms it. */
export function useReactions({ currentUserIdRef, socketRef }: ReactionsOptions) {
  const [messageReactions, setMessageReactions] = useState<ReactionMap>({});

  const toggleReaction = useCallback((messageId: string, emoji: string, isGroup?: boolean) => {
    const me = currentUserIdRef.current;
    const socket = socketRef.current;
    // Unlike messages, reactions don't wait in a queue: one that can't be sent must not look put.
    if (!me || !socket?.connected) return;
    setMessageReactions((prev) =>
      withReaction(prev, messageId, me, emoji, !prev[messageId]?.[emoji]?.includes(me)),
    );
    socket.emit(isGroup ? "group:message:react" : "message:react", { messageId, emoji });
  }, []);

  return { toggleReaction, messageReactions, setMessageReactions };
}
