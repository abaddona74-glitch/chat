import { MutableRefObject, Dispatch, SetStateAction, useCallback } from "react";
import { Socket } from "socket.io-client";
import { api } from "../lib/api";
import { isNativeMobileRuntime, GetSystemIdleTimeMs } from "../platform/bridge";
import { ChatMode, CallStatus, GroupMessage } from "../types";

type ReadReceiptsOptions = {
  socketRef: MutableRefObject<Socket | null>;
  currentUserIdRef: MutableRefObject<string>;
  chatModeRef: MutableRefObject<ChatMode>;
  selectedGroupIdRef: MutableRefObject<string>;
  isAppActiveRef: MutableRefObject<boolean>;
  isMobileChatOpenRef: MutableRefObject<boolean>;
  callStatusRef: MutableRefObject<CallStatus>;
  lastUserActivityRef: MutableRefObject<number>;
  pendingSeenGroupIdsRef: MutableRefObject<Set<string>>;
  selectedUserIdRef: MutableRefObject<string>;
  pendingReadSenderIdsRef: MutableRefObject<Set<string>>;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  groupMessagesRef: MutableRefObject<GroupMessage[]>;
};

/** Decides when open chats count as read and tells the server. */
export function useReadReceipts({
  socketRef,
  currentUserIdRef,
  chatModeRef,
  selectedGroupIdRef,
  isAppActiveRef,
  isMobileChatOpenRef,
  callStatusRef,
  lastUserActivityRef,
  pendingSeenGroupIdsRef,
  selectedUserIdRef,
  pendingReadSenderIdsRef,
  setUnreadCounts,
  groupMessagesRef,
}: ReadReceiptsOptions) {
  const IDLE_READ_TIMEOUT_MS = 25000;

  const markGroupMessagesSeen = useCallback(
    (groupId: string, messagesToCheck: GroupMessage[]) => {
      const socket = socketRef.current;
      const me = currentUserIdRef.current;

      const canEmitSeen =
        chatModeRef.current === "group" &&
        selectedGroupIdRef.current === groupId &&
        !document.hidden &&
        document.hasFocus() &&
        (!isNativeMobileRuntime ||
          (isAppActiveRef.current && isMobileChatOpenRef.current));

      if (!groupId || !messagesToCheck.length) return;
      if (!socket || !canEmitSeen) {
        // The chat is open but nobody is looking: they are seen when the user comes back.
        if (selectedGroupIdRef.current === groupId) pendingSeenGroupIdsRef.current.add(groupId);
        return;
      }

      // If user is idle (not in call and idle >= 25s), defer seen until user returns
      if (callStatusRef.current === "idle" && Date.now() - lastUserActivityRef.current >= IDLE_READ_TIMEOUT_MS) {
        pendingSeenGroupIdsRef.current.add(groupId);
        return;
      }

      const unseenMessageIds = messagesToCheck
        .filter((msg) => msg.senderId !== me)
        .filter((msg) => !(msg.seenBy ?? []).some((seen) => seen.userId === me))
        .map((msg) => msg.id);

      if (unseenMessageIds.length > 0) {
        socket.emit("group:message:seen", {
          groupId,
          messageIds: unseenMessageIds,
        });
      }
    },
    [IDLE_READ_TIMEOUT_MS],
  );

  const isUserActiveForReads = useCallback(async (): Promise<boolean> => {
    // If in an active call, user is engaged in conversation (never inactive)
    if (callStatusRef.current !== "idle") return true;

    // If window is minimized or hidden in tray, user is not looking at chat
    if (document.hidden) return false;

    // If window does not have focus, user is interacting with another application (game, browser, etc.)
    if (!document.hasFocus()) return false;

    // Check OS-level idle time (Windows API GetLastInputInfo across the entire OS)
    try {
      const osIdleMs = await GetSystemIdleTimeMs();
      if (osIdleMs >= IDLE_READ_TIMEOUT_MS) {
        return false;
      }
    } catch {
      // ignore
    }

    // Check local webview activity fallback
    if (Date.now() - lastUserActivityRef.current >= IDLE_READ_TIMEOUT_MS) {
      return false;
    }

    return true;
  }, [IDLE_READ_TIMEOUT_MS]);

  const checkPendingReadsOnActivity = useCallback(() => {
    if (document.hidden || !document.hasFocus()) return;

    if (chatModeRef.current === "user" && selectedUserIdRef.current) {
      const sel = selectedUserIdRef.current;
      if (pendingReadSenderIdsRef.current.has(sel)) {
        pendingReadSenderIdsRef.current.delete(sel);
        socketRef.current?.emit("message:read", { senderId: sel });
        api.post(`/messages/read/${sel}`).catch(() => { });
        setUnreadCounts((prev) => {
          if (!prev[sel]) return prev;
          const next = { ...prev };
          delete next[sel];
          return next;
        });
      }
    } else if (chatModeRef.current === "group" && selectedGroupIdRef.current) {
      const grp = selectedGroupIdRef.current;
      if (pendingSeenGroupIdsRef.current.has(grp)) {
        pendingSeenGroupIdsRef.current.delete(grp);
        markGroupMessagesSeen(grp, groupMessagesRef.current);
        setUnreadCounts((prev) => {
          if (!prev[grp]) return prev;
          const next = { ...prev };
          delete next[grp];
          return next;
        });
      }
    }
  }, [markGroupMessagesSeen]);

  return {
    markGroupMessagesSeen,
    isUserActiveForReads,
    checkPendingReadsOnActivity,
  };
}
