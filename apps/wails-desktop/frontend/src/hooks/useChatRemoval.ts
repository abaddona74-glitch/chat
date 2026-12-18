import { Dispatch, SetStateAction } from "react";
import toast from "react-hot-toast";
import { api } from "../lib/api";
import { PublicUser, Group } from "../types";
import { getAxiosStatus, readAxiosMessage } from "../utils/formatters";

type ChatRemovalOptions = {
  setPinnedChats: Dispatch<SetStateAction<Set<string>>>;
  setArchivedChats: Dispatch<SetStateAction<Set<string>>>;
  setChatOrder: Dispatch<SetStateAction<string[]>>;
  currentUser: PublicUser | null;
  setGroups: Dispatch<SetStateAction<Group[]>>;
  selectedGroupId: string;
  setSelectedGroupId: Dispatch<SetStateAction<string>>;
};

/** Removing a group chat from the list. */
export function useChatRemoval({
  setPinnedChats,
  setArchivedChats,
  setChatOrder,
  currentUser,
  setGroups,
  selectedGroupId,
  setSelectedGroupId,
}: ChatRemovalOptions) {
  const clearChatLocalState = (chatId: string) => {
    setPinnedChats((prev) => {
      if (!prev.has(chatId)) return prev;
      const next = new Set(prev);
      next.delete(chatId);
      localStorage.setItem("pinned_chats", JSON.stringify([...next]));
      return next;
    });
    setArchivedChats((prev) => {
      if (!prev.has(chatId)) return prev;
      const next = new Set(prev);
      next.delete(chatId);
      localStorage.setItem("archived_chats", JSON.stringify([...next]));
      return next;
    });
    setChatOrder((prev) => {
      if (!prev.includes(chatId)) return prev;
      const next = prev.filter((id) => id !== chatId);
      localStorage.setItem("chat_order", JSON.stringify(next));
      return next;
    });
  };
  const removeGroupChat = async (groupId: string) => {
    if (!currentUser) {
      return;
    }
    try {
      await api.delete(`/groups/${groupId}`);
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
      clearChatLocalState(groupId);
      if (selectedGroupId === groupId) {
        setSelectedGroupId("");
      }
      toast.success("Group deleted.");
      return;
    } catch (error) {
      const status = getAxiosStatus(error);
      if (status !== 403 && status !== 404) {
        toast.error(readAxiosMessage(error, "Failed to remove group."));
        return;
      }
    }

    try {
      await api.delete(`/groups/${groupId}/members/${currentUser.id}`);
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
      clearChatLocalState(groupId);
      if (selectedGroupId === groupId) {
        setSelectedGroupId("");
      }
      toast.success("You left the group.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to remove group."));
    }
  };

  return {
    removeGroupChat,
  };
}
