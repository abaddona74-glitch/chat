import { Dispatch, SetStateAction, useState } from "react";
import toast from "react-hot-toast";
import { api } from "../lib/api";
import { GroupMessage, Message } from "../types";
import { readAxiosMessage } from "../utils/formatters";

type MessageDeletionOptions = {
  selectedGroupId: string;
  setGroupMessages: Dispatch<SetStateAction<GroupMessage[]>>;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  setSelectedMessageIds: Dispatch<SetStateAction<Set<string>>>;
  setIsSelectionMode: Dispatch<SetStateAction<boolean>>;
};

/** Deleting one or several messages. */
export function useMessageDeletion({
  selectedGroupId,
  setGroupMessages,
  setMessages,
  setSelectedMessageIds,
  setIsSelectionMode,
}: MessageDeletionOptions) {
  const [deleteModalState, setDeleteModalState] = useState<{
    isOpen: boolean;
    messageIds: string[];
    canDeleteForEveryone: boolean;
    recipientName: string;
    isGroup: boolean;
  } | null>(null);

  const handleConfirmDelete = async (forEveryone: boolean) => {
    if (!deleteModalState || deleteModalState.messageIds.length === 0) return;
    const { messageIds, isGroup } = deleteModalState;
    try {
      if (isGroup) {
        for (const id of messageIds) {
          await api
            .delete(`/groups/${selectedGroupId}/messages/${id}`)
            .catch(() => { });
        }
        setGroupMessages((prev) =>
          prev.filter((m) => !messageIds.includes(m.id)),
        );
        toast.success("O'chirildi");
      } else {
        await api.delete("/messages", {
          data: { messageIds, forEveryone },
        });
        setMessages((prev) => prev.filter((m) => !messageIds.includes(m.id)));
        toast.success(
          forEveryone
            ? "Xabar barchadan o'chirildi"
            : "Xabar faqat sizdan o'chirildi",
        );
      }
    } catch (err) {
      toast.error(readAxiosMessage(err, "O'chirishda xatolik"));
    } finally {
      setSelectedMessageIds(new Set());
      setIsSelectionMode(false);
      setDeleteModalState(null);
    }
  };

  return {
    deleteModalState,
    setDeleteModalState,
    handleConfirmDelete,
  };
}
