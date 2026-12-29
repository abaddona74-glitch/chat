import { RefObject, useEffect, useState } from "react";
import { PublicUser, Message, GroupMessage } from "../types";
import { captionOf } from "../utils/messageUtils";

type ReplyAndEditOptions = {
  currentUser: PublicUser | null;
  users: PublicUser[];
  textareaRef: RefObject<HTMLTextAreaElement>;
  startEditText: (text: string) => void;
  endEditText: () => void;
};

/** The message being replied to or edited. */
export function useReplyAndEdit({
  currentUser,
  users,
  textareaRef,
  startEditText,
  endEditText,
}: ReplyAndEditOptions) {
  // ── REPLY & EDIT STATE ──
  const [replyingToMessage, setReplyingToMessage] = useState<{
    id: string;
    senderName: string;
    text: string;
    isGroup: boolean;
  } | null>(null);

  const [editingMessage, setEditingMessage] = useState<{
    id: string;
    text: string;
    isGroup: boolean;
  } | null>(null);

  const handleStartReply = (msg: Message | GroupMessage, isGroup: boolean) => {
    let senderName = "Suhbatdosh";
    if (msg.senderId === currentUser?.id) {
      senderName = "Siz";
    } else if (isGroup) {
      const gMsg = msg as GroupMessage;
      senderName =
        gMsg.sender?.displayName ||
        users.find((u) => u.id === msg.senderId)?.displayName ||
        "Foydalanuvchi";
    } else {
      senderName =
        users.find((u) => u.id === msg.senderId)?.displayName || "Suhbatdosh";
    }

    let previewText = msg.text || "";
    if (msg.type === "FILE")
      previewText = captionOf(msg) || (msg.fileName ? `Fayl: ${msg.fileName}` : "Fayl");
    else if (msg.type === "VOICE") previewText = "Ovozli xabar";
    else if (msg.type === "LOCATION") previewText = "Geolokatsiya";

    setEditingMessage(null);
    setReplyingToMessage({
      id: msg.id,
      senderName,
      text: previewText,
      isGroup,
    });
    textareaRef.current?.focus();
  };

  const handleStartEdit = (msg: Message | GroupMessage, isGroup: boolean) => {
    if (msg.senderId !== currentUser?.id || msg.type !== "TEXT") return;
    setReplyingToMessage(null);
    setEditingMessage({
      id: msg.id,
      text: msg.text || "",
      isGroup,
    });
    startEditText(msg.text || "");
    textareaRef.current?.focus();
  };

  const handleCancelEdit = () => setEditingMessage(null);

  // However editing ends (saved, cancelled, chat switched), the composer gets its draft back.
  useEffect(() => {
    if (!editingMessage) endEditText();
  }, [editingMessage, endEditText]);

  return {
    replyingToMessage,
    setReplyingToMessage,
    editingMessage,
    setEditingMessage,
    handleStartReply,
    handleStartEdit,
    handleCancelEdit,
  };
}
