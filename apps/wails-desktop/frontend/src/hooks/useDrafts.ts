import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

type Drafts = Record<string, string>;

const storageKey = (userId: string) => `chat_drafts:${userId}`;

function readDrafts(userId: string): Drafts {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(userId)) ?? "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

/** Unsent text of every chat. The composer shows the open chat's one, or the message being edited. */
export function useDrafts(userId: string | undefined, chatId: string) {
  const [drafts, setDrafts] = useState<Drafts>({});
  const [editText, setEditText] = useState<string | null>(null);
  const editing = useRef(false);

  useEffect(() => {
    setDrafts(userId ? readDrafts(userId) : {});
  }, [userId]);

  // Bound to one chat, so a send that finishes after switching clears the chat it was sent from.
  const setMessageText: Dispatch<SetStateAction<string>> = useCallback(
    (value) => {
      const next = (prev: string) => (typeof value === "function" ? value(prev) : value);
      if (editing.current) {
        setEditText((prev) => next(prev ?? ""));
        return;
      }
      if (!chatId) return;
      setDrafts((prev) => {
        const { [chatId]: current = "", ...others } = prev;
        const text = next(current);
        if (text === current) return prev;
        const drafts = text ? { ...others, [chatId]: text } : others;
        if (userId) {
          try {
            localStorage.setItem(storageKey(userId), JSON.stringify(drafts));
          } catch {
            // Storage is full: the draft still lives until the app is closed.
          }
        }
        return drafts;
      });
    },
    [userId, chatId],
  );

  /** Editing borrows the composer; the draft comes back afterwards. */
  const startEditText = useCallback((text: string) => {
    editing.current = true;
    setEditText(text);
  }, []);
  const endEditText = useCallback(() => {
    editing.current = false;
    setEditText(null);
  }, []);

  /** For signing out: unsent text must not stay on the computer. */
  const forgetDrafts = useCallback(() => {
    if (userId) localStorage.removeItem(storageKey(userId));
    setDrafts({});
  }, [userId]);

  return {
    drafts,
    messageText: editText ?? drafts[chatId] ?? "",
    setMessageText,
    startEditText,
    endEditText,
    forgetDrafts,
  };
}
