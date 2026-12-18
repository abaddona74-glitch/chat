import { MutableRefObject, useState, useCallback } from "react";
import { Socket } from "socket.io-client";

type ReactionsOptions = {
  currentUserIdRef: MutableRefObject<string>;
  socketRef: MutableRefObject<Socket | null>;
  selectedGroupIdRef: MutableRefObject<string>;
  selectedUserIdRef: MutableRefObject<string>;
};

/** Message reactions. */
export function useReactions({
  currentUserIdRef,
  socketRef,
  selectedGroupIdRef,
  selectedUserIdRef,
}: ReactionsOptions) {
  const [messageReactions, setMessageReactions] = useState<
    Record<string, Record<string, string[]>>
  >(() => {
    try {
      const raw = localStorage.getItem("chat_message_reactions");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const toggleReaction = useCallback(
    (messageId: string, emoji: string, isGroup?: boolean) => {
      const myId = currentUserIdRef.current;
      if (!myId) return;

      setMessageReactions((prev) => {
        const msgReactions = { ...(prev[messageId] || {}) };
        const userList = [...(msgReactions[emoji] || [])];
        const existsIndex = userList.indexOf(myId);
        if (existsIndex >= 0) {
          userList.splice(existsIndex, 1);
          if (userList.length === 0) {
            delete msgReactions[emoji];
          } else {
            msgReactions[emoji] = userList;
          }
        } else {
          userList.push(myId);
          msgReactions[emoji] = userList;
        }
        const next = { ...prev, [messageId]: msgReactions };
        try {
          localStorage.setItem("chat_message_reactions", JSON.stringify(next));
        } catch { }
        return next;
      });

      if (socketRef.current) {
        if (isGroup && selectedGroupIdRef.current) {
          socketRef.current.emit("group:message:react", {
            groupId: selectedGroupIdRef.current,
            messageId,
            emoji,
          });
        } else if (selectedUserIdRef.current) {
          socketRef.current.emit("message:react", {
            recipientId: selectedUserIdRef.current,
            messageId,
            emoji,
          });
        }
      }
    },
    [],
  );

  return {
    toggleReaction,
    messageReactions,
    setMessageReactions,
  };
}
