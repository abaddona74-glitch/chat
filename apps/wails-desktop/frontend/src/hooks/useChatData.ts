import { Dispatch, SetStateAction, MutableRefObject, useCallback } from "react";
import { Socket } from "socket.io-client";
import { api } from "../lib/api";
import { PublicUser, FriendRequestItem, Message, Group, GroupMessage, LastMessage } from "../types";

type ChatDataOptions = {
  setUsers: Dispatch<SetStateAction<PublicUser[]>>;
  updateChatActivity: (chatId: string, timestamp?: string | number | undefined) => void;
  noteLastMessage: (chatId: string, message?: LastMessage | null) => void;
  selectedUserIdRef: MutableRefObject<string>;
  setSelectedUserId: Dispatch<SetStateAction<string>>;
  currentUserIdRef: MutableRefObject<string>;
  setIncomingFriendRequests: Dispatch<SetStateAction<FriendRequestItem[]>>;
  setOutgoingFriendRequests: Dispatch<SetStateAction<FriendRequestItem[]>>;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  setIsLoadingMessages: Dispatch<SetStateAction<boolean>>;
  socketRef: MutableRefObject<Socket | null>;
  setGroups: Dispatch<SetStateAction<Group[]>>;
  setGroupMessages: Dispatch<SetStateAction<GroupMessage[]>>;
  setIsLoadingGroupMessages: Dispatch<SetStateAction<boolean>>;
  markGroupMessagesSeen: (groupId: string, messagesToCheck: GroupMessage[]) => void;
  setCurrentUser: Dispatch<SetStateAction<PublicUser | null>>;
};

/** Loads users, friends, groups and message history. */
export function useChatData({
  setUsers,
  updateChatActivity,
  noteLastMessage,
  selectedUserIdRef,
  setSelectedUserId,
  currentUserIdRef,
  setIncomingFriendRequests,
  setOutgoingFriendRequests,
  setMessages,
  setIsLoadingMessages,
  socketRef,
  setGroups,
  setGroupMessages,
  setIsLoadingGroupMessages,
  markGroupMessagesSeen,
  setCurrentUser,
}: ChatDataOptions) {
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
    if (!selectedUserIdRef.current) {
      if (fetchedUsers.length > 0) {
        setSelectedUserId(fetchedUsers[0].id);
      } else if (currentUserIdRef.current) {
        setSelectedUserId(currentUserIdRef.current);
      }
    }
  }, [updateChatActivity, noteLastMessage]);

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
    setIsLoadingMessages(true);
    try {
      const response = await api.get<{ messages: Message[] }>(
        `/messages/${otherUserId}?limit=50`,
      );
      setMessages(response.data.messages);
      if (response.data.messages && response.data.messages.length > 0) {
        const last = response.data.messages[response.data.messages.length - 1];
        if (last?.createdAt) {
          updateChatActivity(otherUserId, last.createdAt);
          noteLastMessage(otherUserId, last);
        }
      }
      // Mark messages from the other user as read
      api.post(`/messages/read/${otherUserId}`).catch(() => { });
      if (socketRef.current) {
        socketRef.current.emit("message:read", { senderId: otherUserId });
      }
    } finally {
      setIsLoadingMessages(false);
    }
  }, [updateChatActivity, noteLastMessage]);

  const fetchGroups = useCallback(async () => {
    try {
      const response = await api.get<{ groups: Group[] }>("/groups");
      const fetchedGroups = response.data.groups ?? [];
      setGroups(fetchedGroups);
      fetchedGroups.forEach((g) => {
        noteLastMessage(g.id, g.lastMessage);
        if (g.updatedAt || g.createdAt) {
          updateChatActivity(g.id, g.updatedAt || g.createdAt);
        }
      });
    } catch {
      // silent
    }
  }, [updateChatActivity, noteLastMessage]);

  const fetchGroupMessages = useCallback(
    async (groupId: string) => {
      if (!groupId) {
        setGroupMessages([]);
        return;
      }
      setIsLoadingGroupMessages(true);
      try {
        const response = await api.get<{ messages: GroupMessage[] }>(
          `/groups/${groupId}/messages?limit=50`,
        );
        const fetchedMessages = response.data.messages ?? [];
        setGroupMessages(fetchedMessages);
        if (fetchedMessages.length > 0) {
          const last = fetchedMessages[fetchedMessages.length - 1];
          if (last?.createdAt) {
            updateChatActivity(groupId, last.createdAt);
            noteLastMessage(groupId, last);
          }
        }
        markGroupMessagesSeen(groupId, fetchedMessages);
      } finally {
        setIsLoadingGroupMessages(false);
      }
    },
    [markGroupMessagesSeen, updateChatActivity, noteLastMessage],
  );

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
  };
}
