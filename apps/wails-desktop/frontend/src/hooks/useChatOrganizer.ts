import { useState, useCallback, useMemo } from "react";
import { UnifiedChatItem } from "../components/chat/ChatListItem";
import { PublicUser, Group, SidebarTab } from "../types";

type ChatOrganizerOptions = {
  users: PublicUser[];
  groups: Group[];
  unreadCounts: Record<string, number>;
};

/** Sidebar rows: search, tabs, pinning, archive and manual order. */
export function useChatOrganizer({
  users,
  groups,
  unreadCounts,
}: ChatOrganizerOptions) {
  // ── SAVED MESSAGES (now handled via self-chat) ──

  // ── CHAT ORDER & PIN/ARCHIVE ──
  const [chatOrder, setChatOrder] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("chat_order") ?? "[]");
    } catch {
      return [];
    }
  });
  const [pinnedChats, setPinnedChats] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("pinned_chats") ?? "[]"));
    } catch {
      return new Set();
    }
  });
  const [archivedChats, setArchivedChats] = useState<Set<string>>(() => {
    try {
      return new Set(
        JSON.parse(localStorage.getItem("archived_chats") ?? "[]"),
      );
    } catch {
      return new Set();
    }
  });
  const [showArchived, setShowArchived] = useState(false);
  const [chatActivity, setChatActivity] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem("chat_activity") ?? "{}");
    } catch {
      return {};
    }
  });

  const updateChatActivity = useCallback(
    (chatId: string, timestamp?: number | string) => {
      if (!chatId) return;
      const t = timestamp
        ? typeof timestamp === "string"
          ? new Date(timestamp).getTime()
          : timestamp
        : Date.now();
      if (isNaN(t) || t <= 0) return;
      setChatActivity((prev) => {
        if (prev[chatId] && prev[chatId] >= t) return prev;
        const next = { ...prev, [chatId]: t };
        try {
          localStorage.setItem("chat_activity", JSON.stringify(next));
        } catch { }
        return next;
      });
    },
    [],
  );
  const [draggedChatId, setDraggedChatId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // ── CHAT SEARCH ──
  const [chatSearch, setChatSearch] = useState("");
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("all");

  // ── AUTO-LOCK: lock app after idle/minimized timeout ──
  // (useAppLock hook ichiga ko'chirildi)
  // ── CHAT PIN / ARCHIVE / ORDER HELPERS ──
  const togglePin = (chatId: string) => {
    setPinnedChats((prev) => {
      const next = new Set(prev);
      if (next.has(chatId)) next.delete(chatId);
      else next.add(chatId);
      localStorage.setItem("pinned_chats", JSON.stringify([...next]));
      return next;
    });
  };
  const toggleArchive = (chatId: string) => {
    setArchivedChats((prev) => {
      const next = new Set(prev);
      if (next.has(chatId)) next.delete(chatId);
      else next.add(chatId);
      localStorage.setItem("archived_chats", JSON.stringify([...next]));
      return next;
    });
  };
  const saveChatOrder = (order: string[]) => {
    setChatOrder(order);
    localStorage.setItem("chat_order", JSON.stringify(order));
  };

  const handleDragStart = (chatId: string) => setDraggedChatId(chatId);
  const handleDragOver = (e: React.DragEvent, chatId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (draggedChatId && chatId !== draggedChatId && dragOverId !== chatId) {
      setDragOverId(chatId);
    }
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (
      e.currentTarget &&
      e.relatedTarget &&
      e.currentTarget.contains(e.relatedTarget as Node)
    ) {
      return;
    }
    setDragOverId(null);
  };
  const handleDrop = (targetChatId: string, items: { id: string }[]) => {
    if (!draggedChatId || draggedChatId === targetChatId) {
      setDraggedChatId(null);
      setDragOverId(null);
      return;
    }
    const ids = items.map((i) => i.id);
    const fromIdx = ids.indexOf(draggedChatId);
    const toIdx = ids.indexOf(targetChatId);
    if (fromIdx < 0 || toIdx < 0) {
      setDraggedChatId(null);
      setDragOverId(null);
      return;
    }
    const newOrder = [...ids];
    newOrder.splice(fromIdx, 1);
    newOrder.splice(toIdx, 0, draggedChatId);
    const otherIds = chatOrder.filter((id) => !newOrder.includes(id));
    const merged = [...newOrder, ...otherIds];
    saveChatOrder(merged);
    setDraggedChatId(null);
    setDragOverId(null);
  };
  const handleDragEnd = () => {
    setDraggedChatId(null);
    setDragOverId(null);
  };

  const getUserTimestamp = useCallback(
    (u: PublicUser): number => {
      if (chatActivity[u.id]) return chatActivity[u.id];
      if (u.lastMessageAt) {
        const t = new Date(u.lastMessageAt).getTime();
        if (!isNaN(t) && t > 0) return t;
      }
      if (u.lastSeenAt) {
        const t = new Date(u.lastSeenAt).getTime();
        if (!isNaN(t) && t > 0) return t;
      }
      return 0;
    },
    [chatActivity],
  );

  const getGroupTimestamp = useCallback(
    (g: Group): number => {
      if (chatActivity[g.id]) return chatActivity[g.id];
      if (g.createdAt) {
        const t = new Date(g.createdAt).getTime();
        if (!isNaN(t) && t > 0) return t;
      }
      return 0;
    },
    [chatActivity],
  );

  /** Pinned first, then the manual order, then the latest activity, then the name. */
  const compareChats = useCallback(
    (a: UnifiedChatItem, b: UnifiedChatItem) => {
      const aPinned = pinnedChats.has(a.id);
      const bPinned = pinnedChats.has(b.id);
      if (aPinned !== bPinned) return aPinned ? -1 : 1;

      const ai = chatOrder.indexOf(a.id);
      const bi = chatOrder.indexOf(b.id);
      if (ai !== -1 && bi !== -1 && ai !== bi) return ai - bi;
      if (ai !== -1 && bi === -1) return -1;
      if (ai === -1 && bi !== -1) return 1;

      const timeOf = (c: UnifiedChatItem) =>
        c.kind === "user" ? getUserTimestamp(c.user) : getGroupTimestamp(c.group);
      const nameOf = (c: UnifiedChatItem) =>
        c.kind === "user" ? c.user.displayName : c.group.name;
      return timeOf(b) - timeOf(a) || nameOf(a).localeCompare(nameOf(b));
    },
    [pinnedChats, chatOrder, getUserTimestamp, getGroupTimestamp],
  );

  // ── Filtered chat lists (sorted: pinned first, then by latest message/activity timestamp desc) ──
  const filteredUsers = useMemo(() => {
    let list = users.filter((u) => !archivedChats.has(u.id) || showArchived);
    if (chatSearch.trim()) {
      const q = chatSearch.toLowerCase();
      list = list.filter(
        (u) =>
          u.displayName.toLowerCase().includes(q) ||
          u.username?.toLowerCase().includes(q.replace(/^@/, "")) ||
          u.email.toLowerCase().includes(q),
      );
    }
    return [...list].sort((a, b) =>
      compareChats({ kind: "user", id: a.id, user: a }, { kind: "user", id: b.id, user: b }),
    );
  }, [users, chatSearch, archivedChats, showArchived, compareChats]);

  const filteredGroups = useMemo(() => {
    let list = groups.filter((g) => !archivedChats.has(g.id) || showArchived);
    if (chatSearch.trim()) {
      const q = chatSearch.toLowerCase();
      list = list.filter((g) => g.name.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) =>
      compareChats({ kind: "group", id: a.id, group: a }, { kind: "group", id: b.id, group: b }),
    );
  }, [groups, chatSearch, archivedChats, showArchived, compareChats]);

  /** People and groups in one list, in the order of the sidebar. */
  const sortChats = useCallback(
    (people: PublicUser[], inGroups: Group[]): UnifiedChatItem[] =>
      [
        ...people.map((u) => ({ kind: "user" as const, id: u.id, user: u })),
        ...inGroups.map((g) => ({ kind: "group" as const, id: g.id, group: g })),
      ].sort(compareChats),
    [compareChats],
  );

  const allUnifiedChats = useMemo(
    () => sortChats(filteredUsers, filteredGroups),
    [filteredUsers, filteredGroups, sortChats],
  );

  const unreadUnifiedChats = useMemo<UnifiedChatItem[]>(() => {
    return allUnifiedChats.filter((item) => (unreadCounts[item.id] || 0) > 0);
  }, [allUnifiedChats, unreadCounts]);

  /** Rows of the open sidebar tab. Users and groups are already sorted the same way in every tab. */
  const visibleChats = useMemo<UnifiedChatItem[]>(() => {
    if (sidebarTab === "unread") return unreadUnifiedChats;
    if (sidebarTab === "all") return allUnifiedChats;
    if (sidebarTab === "groups") return allUnifiedChats.filter((item) => item.kind === "group");
    const fromTelegram = sidebarTab === "telegram";
    return allUnifiedChats.filter((item) => item.kind === "user" && Boolean(item.user.isTelegram) === fromTelegram);
  }, [sidebarTab, allUnifiedChats, unreadUnifiedChats]);

  return {
    setChatOrder,
    pinnedChats,
    setPinnedChats,
    archivedChats,
    setArchivedChats,
    showArchived,
    setShowArchived,
    updateChatActivity,
    draggedChatId,
    dragOverId,
    togglePin,
    toggleArchive,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd,
    filteredUsers,
    filteredGroups,
    allUnifiedChats,
    unreadUnifiedChats,
    visibleChats,
    sortChats,
    chatSearch,
    setChatSearch,
    sidebarTab,
    setSidebarTab,
  };
}
