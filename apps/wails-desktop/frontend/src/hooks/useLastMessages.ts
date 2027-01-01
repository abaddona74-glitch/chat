import { useCallback, useRef, useState } from "react";
import type { LastMessage } from "../types";

/** Last message of every chat, shown in the chat list. */
export function useLastMessages() {
  const [lastMessages, setLastMessages] = useState<Record<string, LastMessage>>({});
  const lastMessagesRef = useRef(lastMessages);

  const commit = useCallback((next: Record<string, LastMessage>) => {
    lastMessagesRef.current = next;
    setLastMessages(next);
  }, []);

  /** Keeps the newer message, so a late response can't overwrite a live one. */
  const noteLastMessage = useCallback(
    (chatId: string, message?: LastMessage | null) => {
      if (!chatId || !message) return;
      const prev = lastMessagesRef.current;
      const known = prev[chatId];
      if (known && new Date(known.createdAt) > new Date(message.createdAt)) return;
      commit({ ...prev, [chatId]: message });
    },
    [commit],
  );

  const editLastMessage = useCallback(
    (chatId: string, messageId: string, change: Partial<LastMessage>) => {
      const prev = lastMessagesRef.current;
      if (prev[chatId]?.id !== messageId) return;
      commit({ ...prev, [chatId]: { ...prev[chatId], ...change } });
    },
    [commit],
  );

  /** Returns true when a shown message was deleted and the list must be re-read. */
  const forgetDeletedMessages = useCallback(
    (messageIds: string[]) => {
      const deleted = new Set(messageIds);
      const entries = Object.entries(lastMessagesRef.current);
      const kept = entries.filter(([, message]) => !deleted.has(message.id));
      if (kept.length === entries.length) return false;
      commit(Object.fromEntries(kept));
      return true;
    },
    [commit],
  );

  const clearLastMessages = useCallback(() => commit({}), [commit]);

  return {
    lastMessages,
    noteLastMessage,
    editLastMessage,
    forgetDeletedMessages,
    clearLastMessages,
  };
}
