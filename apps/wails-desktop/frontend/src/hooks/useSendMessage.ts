import { Dispatch, SetStateAction, MutableRefObject } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { playSound } from "../lib/sounds";
import { MAX_LOCATION_ACCURACY_M } from "../lib/location";
import { GroupMessage, Message, ChatMode, MessageType, PendingAttachment, UploadResponse, PublicUser } from "../types";
import { readAxiosMessage } from "../utils/formatters";

/** The server takes no longer text. */
const MAX_TEXT = 4000;

type SendMessageOptions = {
  editingMessage: { id: string; text: string; isGroup: boolean; } | null;
  messageText: string;
  setIsSending: Dispatch<SetStateAction<boolean>>;
  withSocketAck: <T>(event: string, payload: unknown) => Promise<T>;
  setGroupMessages: Dispatch<SetStateAction<GroupMessage[]>>;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  setEditingMessage: Dispatch<SetStateAction<{ id: string; text: string; isGroup: boolean; } | null>>;
  setMessageText: Dispatch<SetStateAction<string>>;
  chatMode: ChatMode;
  selectedUserId: string;
  selectedGroupId: string;
  messageType: MessageType;
  selectedFile: File | null;
  pendingAttachments: PendingAttachment[];
  networkOnline: boolean;
  socketRef: MutableRefObject<Socket | null>;
  isSending: boolean;
  replyingToMessage: { id: string; senderName: string; text: string; isGroup: boolean; } | null;
  locationAccuracy: number | null;
  locationLat: string;
  locationLng: string;
  uploadFile: (file: File) => Promise<UploadResponse>;
  uploadFiles: (files: File[]) => Promise<UploadResponse[]>;
  voiceBlob: Blob | null;
  voiceDurationSec: number | null;
  currentUserIdRef: MutableRefObject<string>;
  currentUser: PublicUser | null;
  pendingOutboxQueueRef: MutableRefObject<{ id: string; chatMode: "user" | "group"; targetId: string; event: string; payload: any; }[]>;
  setSelectedFile: Dispatch<SetStateAction<File | null>>;
  clearPendingAttachments: () => void;
  setVoiceBlob: Dispatch<SetStateAction<Blob | null>>;
  setVoiceDurationSec: Dispatch<SetStateAction<number | null>>;
  setLocationLat: Dispatch<SetStateAction<string>>;
  setLocationLng: Dispatch<SetStateAction<string>>;
  setLocationAccuracy: Dispatch<SetStateAction<number | null>>;
  setMessageType: Dispatch<SetStateAction<MessageType>>;
  setReplyingToMessage: Dispatch<SetStateAction<{ id: string; senderName: string; text: string; isGroup: boolean; } | null>>;
  sendTypingSignal: (isTyping: boolean) => void;
  updateChatActivity: (chatId: string, timestamp?: string | number | undefined) => void;
};

/** Sends or edits the message in the composer. */
export function useSendMessage({
  editingMessage,
  messageText,
  setIsSending,
  withSocketAck,
  setGroupMessages,
  setMessages,
  setEditingMessage,
  setMessageText,
  chatMode,
  selectedUserId,
  selectedGroupId,
  messageType,
  selectedFile,
  pendingAttachments,
  networkOnline,
  socketRef,
  isSending,
  replyingToMessage,
  locationAccuracy,
  locationLat,
  locationLng,
  uploadFile,
  uploadFiles,
  voiceBlob,
  voiceDurationSec,
  currentUserIdRef,
  currentUser,
  pendingOutboxQueueRef,
  setSelectedFile,
  clearPendingAttachments,
  setVoiceBlob,
  setVoiceDurationSec,
  setLocationLat,
  setLocationLng,
  setLocationAccuracy,
  setMessageType,
  setReplyingToMessage,
  sendTypingSignal,
  updateChatActivity,
}: SendMessageOptions) {
  const sendMessage = async (options?: { silent?: boolean }) => {
    if (editingMessage) {
      const trimmed = messageText.trim();
      if (!trimmed) {
        toast.error("Xabar matni bo'sh bo'lishi mumkin emas.");
        return;
      }
      setIsSending(true);
      try {
        if (editingMessage.isGroup) {
          await withSocketAck<GroupMessage>("group:message:edit", {
            messageId: editingMessage.id,
            text: trimmed,
          });
          setGroupMessages((prev) =>
            prev.map((m) =>
              m.id === editingMessage.id
                ? { ...m, text: trimmed, editedAt: new Date().toISOString() }
                : m,
            ),
          );
        } else {
          await withSocketAck<Message>("message:edit", {
            messageId: editingMessage.id,
            text: trimmed,
          });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === editingMessage.id
                ? { ...m, text: trimmed, editedAt: new Date().toISOString() }
                : m,
            ),
          );
        }
        setEditingMessage(null);
        toast.success("Xabar tahrirlandi");
      } catch (err) {
        toast.error(readAxiosMessage(err, "Xabarni tahrirlab bo'lmadi."));
      } finally {
        setIsSending(false);
      }
      return;
    }

    if (chatMode === "user" && !selectedUserId) {
      toast("Avval suhbatdoshni tanlang.");
      return;
    }
    if (chatMode === "group" && !selectedGroupId) {
      toast("Avval guruhni tanlang.");
      return;
    }
    if (
      messageType === "TEXT" &&
      !messageText.trim() &&
      !selectedFile &&
      pendingAttachments.length === 0
    ) {
      return;
    }
    const isOffline = !networkOnline || !socketRef.current?.connected;
    if (isSending) return;
    // What is written next to a file, voice message or place goes with it.
    const caption = messageType === "TEXT" ? undefined : messageText.trim() || undefined;
    if (caption && caption.length > MAX_TEXT) {
      toast.error(`Matn ${MAX_TEXT} belgidan oshmasin.`);
      return;
    }

    setIsSending(true);
    try {
      if (chatMode === "group") {
        // ── GROUP MESSAGE ──
        const groupReplyToId =
          replyingToMessage && replyingToMessage.isGroup
            ? replyingToMessage.id
            : undefined;
        let groupPayload: Record<string, unknown> = {
          groupId: selectedGroupId,
          type: messageType,
          replyToId: groupReplyToId,
        };

        if (messageType === "TEXT") {
          const text = messageText.trim();
          if (!text) {
            return;
          }
          groupPayload.text = text;
        } else if (messageType === "LOCATION") {
          if (
            locationAccuracy !== null &&
            locationAccuracy > MAX_LOCATION_ACCURACY_M
          ) {
            toast.error(
              `Joylashuv juda taxminiy (~${Math.round(locationAccuracy)} m). Qayta urinib ko'ring.`,
            );
            return;
          }
          const latitude = Number(locationLat);
          const longitude = Number(locationLng);
          if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
            toast.error("Joylashuv qiymatlari noto'g'ri.");
            return;
          }
          groupPayload.text = caption;
          groupPayload.latitude = latitude;
          groupPayload.longitude = longitude;
        } else {
          if (isOffline) {
            toast.error("Fayl yuklash uchun internet aloqasi kerak.");
            return;
          }
          if (messageType === "FILE") {
            const files =
              pendingAttachments.length > 0
                ? pendingAttachments.map((item) => item.file)
                : selectedFile
                  ? [selectedFile]
                  : [];
            if (files.length === 0) {
              toast.error("Fayl tanlanmagan.");
              return;
            }

            // All are uploaded first, so the messages go out together and show as an album.
            // The text goes with the last one, so it stands under all of them.
            for (const [index, uploaded] of (await uploadFiles(files)).entries()) {
              await withSocketAck<GroupMessage>("group:message:send", {
                groupId: selectedGroupId,
                type: "FILE",
                text: index === files.length - 1 ? caption : undefined,
                fileUrl: uploaded.url,
                fileName: uploaded.fileName,
                fileMime: uploaded.fileMime,
                fileSize: uploaded.fileSize,
                replyToId: groupReplyToId,
              });
            }
            groupPayload = null as any;
          } else {
            let file = selectedFile;
            if (!file && messageType === "VOICE" && voiceBlob) {
              file = new File([voiceBlob], `voice-${Date.now()}.webm`, {
                type: "audio/webm",
              });
            }
            if (!file) {
              toast.error("Fayl tanlanmagan.");
              return;
            }
            const uploaded = await uploadFile(file);
            groupPayload = {
              ...groupPayload,
              text: caption,
              fileUrl: uploaded.url,
              fileName: uploaded.fileName,
              fileMime: uploaded.fileMime,
              fileSize: uploaded.fileSize,
              durationSec:
                messageType === "VOICE"
                  ? (voiceDurationSec ?? undefined)
                  : undefined,
            };
          }
        }

        if (groupPayload) {
          if (isOffline) {
            const pendingId = "pending-" + Date.now();
            const localGroupMsg: GroupMessage = {
              id: pendingId,
              groupId: selectedGroupId,
              senderId: currentUserIdRef.current,
              type: messageType,
              text: (groupPayload.text as string) || null,
              createdAt: new Date().toISOString(),
              sender: currentUser ?? undefined,
              isPending: true,
            };
            setGroupMessages((prev) => [...prev, localGroupMsg]);
            pendingOutboxQueueRef.current.push({
              id: pendingId,
              chatMode: "group",
              targetId: selectedGroupId,
              event: "group:message:send",
              payload: groupPayload,
            });
            toast("Xabar saqlandi. Internet tiklanishi bilan ketadi.", {
              id: "outbox",
              icon: "🕒",
            });
          } else {
            await withSocketAck<GroupMessage>("group:message:send", groupPayload);
          }
        }
      } else {
        // ── USER MESSAGE ──
        const userReplyToId =
          replyingToMessage && !replyingToMessage.isGroup
            ? replyingToMessage.id
            : undefined;

        let payload:
          | {
            recipientId: string;
            type: MessageType;
            text: string;
            replyToId?: string;
          }
          | {
            recipientId: string;
            type: MessageType;
            text?: string;
            fileUrl: string;
            fileName: string;
            fileMime: string;
            fileSize: number;
            durationSec?: number;
            replyToId?: string;
          }
          | {
            recipientId: string;
            type: MessageType;
            text?: string;
            latitude: number;
            longitude: number;
            replyToId?: string;
          };

        if (messageType === "TEXT") {
          const text = messageText.trim();
          if (!text) {
            return;
          }
          payload = {
            recipientId: selectedUserId,
            type: "TEXT",
            text,
            replyToId: userReplyToId,
          };
        } else if (messageType === "LOCATION") {
          if (
            locationAccuracy !== null &&
            locationAccuracy > MAX_LOCATION_ACCURACY_M
          ) {
            toast.error(
              `Joylashuv juda taxminiy (~${Math.round(locationAccuracy)} m). Qayta urinib ko'ring.`,
            );
            return;
          }
          const latitude = Number(locationLat);
          const longitude = Number(locationLng);
          if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
            toast.error("Joylashuv qiymatlari noto'g'ri.");
            return;
          }
          payload = {
            recipientId: selectedUserId,
            type: "LOCATION",
            text: caption,
            latitude,
            longitude,
            replyToId: userReplyToId,
          };
        } else {
          if (messageType === "FILE") {
            const files =
              pendingAttachments.length > 0
                ? pendingAttachments.map((item) => item.file)
                : selectedFile
                  ? [selectedFile]
                  : [];
            if (files.length === 0) {
              toast.error("Fayl tanlanmagan.");
              return;
            }

            // All are uploaded first, so the messages go out together and show as an album.
            // The text goes with the last one, so it stands under all of them.
            for (const [index, uploaded] of (await uploadFiles(files)).entries()) {
              await withSocketAck<Message>("message:send", {
                recipientId: selectedUserId,
                type: "FILE",
                text: index === files.length - 1 ? caption : undefined,
                fileUrl: uploaded.url,
                fileName: uploaded.fileName,
                fileMime: uploaded.fileMime,
                fileSize: uploaded.fileSize,
                replyToId: userReplyToId,
              });
            }
            payload = null as any;
          } else {
            let file = selectedFile;
            if (!file && messageType === "VOICE" && voiceBlob) {
              file = new File([voiceBlob], `voice-${Date.now()}.webm`, {
                type: "audio/webm",
              });
            }
            if (!file) {
              toast.error("Fayl tanlanmagan.");
              return;
            }
            const uploaded = await uploadFile(file);
            payload = {
              recipientId: selectedUserId,
              type: messageType,
              text: caption,
              fileUrl: uploaded.url,
              fileName: uploaded.fileName,
              fileMime: uploaded.fileMime,
              fileSize: uploaded.fileSize,
              durationSec:
                messageType === "VOICE"
                  ? (voiceDurationSec ?? undefined)
                  : undefined,
              replyToId: userReplyToId,
            };
          }
        }

        if (payload) {
          if (isOffline) {
            const pendingId = "pending-" + Date.now();
            const localMsg: Message = {
              id: pendingId,
              senderId: currentUserIdRef.current,
              recipientId: selectedUserId,
              type: messageType,
              text: (payload as any).text || null,
              createdAt: new Date().toISOString(),
              isPending: true,
            };
            setMessages((prev) => [...prev, localMsg]);
            pendingOutboxQueueRef.current.push({
              id: pendingId,
              chatMode: "user",
              targetId: selectedUserId,
              event: "message:send",
              payload,
            });
            toast("Xabar saqlandi. Internet tiklanishi bilan ketadi.", {
              id: "outbox",
              icon: "🕒",
            });
          } else {
            await withSocketAck<Message>("message:send", payload);
          }
        }
      }
      // A large file takes a while: what was typed meanwhile stays.
      setMessageText((now) => (now === messageText ? "" : now));
      setSelectedFile(null);
      clearPendingAttachments();
      setVoiceBlob(null);
      setVoiceDurationSec(null);
      setLocationLat("");
      setLocationLng("");
      setLocationAccuracy(null);
      setMessageType("TEXT");
      setReplyingToMessage(null);
      sendTypingSignal(false);
      if (chatMode === "group") {
        updateChatActivity(selectedGroupId, Date.now());
      } else {
        updateChatActivity(selectedUserId, Date.now());
      }
      if (!options?.silent) playSound("send");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Xabar yuborilmadi."));
    } finally {
      setIsSending(false);
    }
  };

  return {
    sendMessage,
  };
}
