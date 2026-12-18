import { Dispatch, SetStateAction } from "react";
import { UnifiedChatItem } from "../components/chat/ChatListItem";
import { ChatMode } from "../types";

type OpenChatOptions = {
  setChatMode: Dispatch<SetStateAction<ChatMode>>;
  setSelectedUserId: Dispatch<SetStateAction<string>>;
  setSelectedGroupId: Dispatch<SetStateAction<string>>;
  setIsSelectionMode: Dispatch<SetStateAction<boolean>>;
  setSelectedMessageIds: Dispatch<SetStateAction<Set<string>>>;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setMentionCounts: Dispatch<SetStateAction<Record<string, number>>>;
  isMobileViewport: boolean;
  setIsMobileChatOpen: Dispatch<SetStateAction<boolean>>;
};

/** Opens a chat from the sidebar and clears its counters. */
export function useOpenChat({
  setChatMode,
  setSelectedUserId,
  setSelectedGroupId,
  setIsSelectionMode,
  setSelectedMessageIds,
  setUnreadCounts,
  setMentionCounts,
  isMobileViewport,
  setIsMobileChatOpen,
}: OpenChatOptions) {
  const openChat = (item: UnifiedChatItem) => {
    const without = (counts: Record<string, number>) => {
      const next = { ...counts };
      delete next[item.id];
      return next;
    };
    setChatMode(item.kind);
    setSelectedUserId(item.kind === "user" ? item.id : "");
    setSelectedGroupId(item.kind === "group" ? item.id : "");
    setIsSelectionMode(false);
    setSelectedMessageIds(new Set());
    setUnreadCounts(without);
    setMentionCounts(without);
    if (isMobileViewport) setIsMobileChatOpen(true);
  };

  return {
    openChat,
  };
}
