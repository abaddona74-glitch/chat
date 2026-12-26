import { Dispatch, SetStateAction, MutableRefObject, useCallback, useRef, useState } from "react";
import { Socket } from "socket.io-client";
import { api } from "../lib/api";
import {
  ChatMode,
  PublicUser,
  FriendRequestItem,
  Message,
  Group,
  GroupMessage,
  LastMessage,
} from "../types";
import { ReactionMap, withHistory } from "./useReactions";

const PAGE = 50;

type ChatDataOptions = {
  setUsers: Dispatch<SetStateAction<PublicUser[]>>;
  updateChatActivity: (chatId: string, timestamp?: string | number | undefined) => void;
  noteLastMessage: (chatId: string, message?: LastMessage | null) => void;
  chatModeRef: MutableRefObject<ChatMode>;
  selectedUserIdRef: MutableRefObject<string>;
  selectedGroupIdRef: MutableRefObject<string>;
  setIncomingFriendRequests: Dispatch<SetStateAction<FriendRequestItem[]>>;
  setOutgoingFriendRequests: Dispatch<SetStateAction<FriendRequestItem[]>>;
  messagesRef: MutableRefObject<Message[]>;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  setIsLoadingMessages: Dispatch<SetStateAction<boolean>>;
  socketRef: MutableRefObject<Socket | null>;
  setGroups: Dispatch<SetStateAction<Group[]>>;
  groupMessagesRef: MutableRefObject<GroupMessage[]>;
  setGroupMessages: Dispatch<SetStateAction<GroupMessage[]>>;
  setIsLoadingGroupMessages: Dispatch<SetStateAction<boolean>>;
  markGroupMessagesSeen: (groupId: string, messagesToCheck: GroupMessage[]) => void;
  setCurrentUser: Dispatch<SetStateAction<PublicUser | null>>;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setMessageReactions: Dispatch<SetStateAction<ReactionMap>>;
};

type ChatPage<T> = { messages: T[]; nextCursor: string | null };

/**
 * Puts the newest page under the history already on screen. The older part stays only
 * when the two meet: otherwise messages between them would be missing.
 */
function joinNewest<T extends { id: string; createdAt: string; isPending?: boolean }>(
  shown: T[],
  newest: T[],
): { messages: T[]; keptOlder: boolean } {
  const fresh = new Set(newest.map((m) => m.id));
  const end = newest[newest.length - 1]?.createdAt;
  // Not sent yet, or arrived while the page was on its way.
  const waiting = shown.filter(
    (m) => !fresh.has(m.id) && (m.isPending || (end !== undefined && m.createdAt > end)),
  );
  const meet = newest.length > 0 ? shown.findIndex((m) => m.id === newest[0].id) : -1;
  const older = meet > 0 ? shown.slice(0, meet).filter((m) => !m.isPending) : [];
  return { messages: [...older, ...newest, ...waiting], keptOlder: older.length > 0 };
}

/** Loads users, friends, groups and message history. */
export function useChatData({
  setUsers,
  updateChatActivity,
  noteLastMessage,
  chatModeRef,
  selectedUserIdRef,
  selectedGroupIdRef,
  setIncomingFriendRequests,
  setOutgoingFriendRequests,
  messagesRef,
  setMessages,
  setIsLoadingMessages,
  socketRef,
  setGroups,
  groupMessagesRef,
  setGroupMessages,
  setIsLoadingGroupMessages,
  markGroupMessagesSeen,
  setCurrentUser,
  setUnreadCounts,
  setMessageReactions,
}: ChatDataOptions) {
  /** The chat whose history is on screen ("user:id" or "group:id") and where its older part starts. */
  const historyRef = useRef<{ key: string; cursor: string | null }>({ key: "", cursor: null });
  const loadingOlderRef = useRef<Promise<boolean> | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);

  const setCursor = (key: string, cursor: string | null) => {
    historyRef.current = { key, cursor };
    setHasOlder(cursor !== null);
  };

  /** Unread messages counted by the server, also those that came while the app was closed. */
  const noteUnread = useCallback((chats: { id: string; unreadCount?: number }[]) => {
    setUnreadCounts((prev) => {
      const next = { ...prev };
      for (const { id, unreadCount } of chats) {
        // The open chat is being read right now.
        if (id === selectedUserIdRef.current || id === selectedGroupIdRef.current) continue;
        if (unreadCount) next[id] = unreadCount;
        else if (unreadCount === 0) delete next[id];
      }
      return next;
    });
  }, []);

  const clearUnread = (chatId: string) =>
    setUnreadCounts((prev) => {
      if (!prev[chatId]) return prev;
      const { [chatId]: _, ...others } = prev;
      return others;
    });

  const fetchUsers = useCallback(async () => {
    const response = await api.get<{ users: PublicUser[] }>("/users");
    const fetchedUsers = response.data.users ?? [];
    // A bot that was found but not started yet is not in the list, though its chat may be open.
    setUsers((prev) => {
      const opened = prev.find(
        (u) => u.isBot && !u.botActive && u.id === selectedUserIdRef.current,
      );
      return opened && !fetchedUsers.some((u) => u.id === opened.id)
        ? [opened, ...fetchedUsers]
        : fetchedUsers;
    });
    fetchedUsers.forEach((u) => {
      noteLastMessage(u.id, u.lastMessage);
      if (u.lastMessageAt) {
        updateChatActivity(u.id, u.lastMessageAt);
      }
    });
    noteUnread(fetchedUsers);
  }, [updateChatActivity, noteLastMessage, noteUnread]);

  const fetchFriends = useCallback(async () => {
    try {
      const response = await api.get<{
        friends: PublicUser[];
        incomingRequests: FriendRequestItem[];
        outgoingRequests: FriendRequestItem[];
      }>("/friends");
      setIncomingFriendRequests(response.data.incomingRequests ?? []);
      setOutgoingFriendRequests(response.data.outgoingRequests ?? []);
    } catch { }
  }, []);

  const fetchMessages = useCallback(async (otherUserId: string) => {
    if (!otherUserId) {
      setMessages([]);
      return;
    }
    const key = `user:${otherUserId}`;
    const isOpen = () =>
      chatModeRef.current === "user" && selectedUserIdRef.current === otherUserId;
    // Reading the open chat again must not blink or lose the reader's place.
    if (historyRef.current.key !== key) {
      setCursor(key, null);
      setMessages([]);
      setIsLoadingMessages(true);
    }
    try {
      const { data } = await api.get<ChatPage<Message>>(`/messages/${otherUserId}?limit=${PAGE}`);
      // Another chat was opened while this one was loading.
      if (!isOpen()) return;
      setMessageReactions((prev) => withHistory(prev, data.messages));
      if (!joinNewest(messagesRef.current, data.messages).keptOlder) setCursor(key, data.nextCursor);
      setMessages((prev) => joinNewest(prev, data.messages).messages);
      const last = data.messages[data.messages.length - 1];
      if (last?.createdAt) {
        updateChatActivity(otherUserId, last.createdAt);
        noteLastMessage(otherUserId, last);
      }
      clearUnread(otherUserId);
      // Mark messages from the other user as read
      api.post(`/messages/read/${otherUserId}`).catch(() => { });
      if (socketRef.current) {
        socketRef.current.emit("message:read", { senderId: otherUserId });
      }
    } finally {
      if (isOpen()) setIsLoadingMessages(false);
    }
  }, [updateChatActivity, noteLastMessage]);

  const fetchGroups = useCallback(async () => {
    try {
      const response = await api.get<{ groups: Group[] }>("/groups");
      const fetchedGroups = response.data.groups ?? [];
      setGroups(fetchedGroups);
      fetchedGroups.forEach((g) => {
        noteLastMessage(g.id, g.lastMessage);
        updateChatActivity(g.id, g.lastMessage?.createdAt ?? g.createdAt);
      });
      noteUnread(fetchedGroups);
    } catch {
      // silent
    }
  }, [updateChatActivity, noteLastMessage, noteUnread]);

  const fetchGroupMessages = useCallback(
    async (groupId: string) => {
      if (!groupId) {
        setGroupMessages([]);
        return;
      }
      const key = `group:${groupId}`;
      const isOpen = () =>
        chatModeRef.current === "group" && selectedGroupIdRef.current === groupId;
      if (historyRef.current.key !== key) {
        setCursor(key, null);
        setGroupMessages([]);
        setIsLoadingGroupMessages(true);
      }
      try {
        const { data } = await api.get<ChatPage<GroupMessage>>(
          `/groups/${groupId}/messages?limit=${PAGE}`,
        );
        if (!isOpen()) return;
        setMessageReactions((prev) => withHistory(prev, data.messages));
        if (!joinNewest(groupMessagesRef.current, data.messages).keptOlder) {
          setCursor(key, data.nextCursor);
        }
        setGroupMessages((prev) => joinNewest(prev, data.messages).messages);
        const last = data.messages[data.messages.length - 1];
        if (last?.createdAt) {
          updateChatActivity(groupId, last.createdAt);
          noteLastMessage(groupId, last);
        }
        clearUnread(groupId);
        markGroupMessagesSeen(groupId, data.messages);
      } finally {
        if (isOpen()) setIsLoadingGroupMessages(false);
      }
    },
    [markGroupMessagesSeen, updateChatActivity, noteLastMessage],
  );

  /** Adds the messages before the ones on screen. False when there are none or they did not load. */
  const loadOlder = useCallback((limit = PAGE): Promise<boolean> => {
    if (loadingOlderRef.current) return loadingOlderRef.current;
    const { key, cursor } = historyRef.current;
    if (!cursor) return Promise.resolve(false);
    const isGroup = key.startsWith("group:");
    const id = key.slice(key.indexOf(":") + 1);
    const url = isGroup ? `/groups/${id}/messages` : `/messages/${id}`;

    const load = async () => {
      setIsLoadingOlder(true);
      try {
        const { data } = await api.get<ChatPage<Message & GroupMessage>>(url, {
          params: { limit, cursor },
        });
        if (historyRef.current.key !== key) return false;
        const before = <T extends { id: string }>(prev: T[]) => {
          const shown = new Set(prev.map((m) => m.id));
          return [...(data.messages as unknown as T[]).filter((m) => !shown.has(m.id)), ...prev];
        };
        setMessageReactions((prev) => withHistory(prev, data.messages));
        if (isGroup) setGroupMessages(before);
        else setMessages(before);
        setCursor(key, data.nextCursor);
        return data.messages.length > 0;
      } catch {
        return false;
      } finally {
        loadingOlderRef.current = null;
        setIsLoadingOlder(false);
      }
    };
    loadingOlderRef.current = load();
    return loadingOlderRef.current;
  }, []);

  const fetchMe = useCallback(async () => {
    const response = await api.get<{ user: PublicUser }>("/auth/me");
    setCurrentUser(response.data.user);
  }, []);

  return {
    fetchUsers,
    fetchFriends,
    fetchMessages,
    fetchGroups,
    fetchGroupMessages,
    fetchMe,
    loadOlder,
    hasOlder,
    isLoadingOlder,
  };
}
