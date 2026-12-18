import { Dispatch, SetStateAction, useCallback } from "react";
import toast from "react-hot-toast";
import { playMessageSentSound } from "../lib/callSounds";
import { UploadResponse, ChatMode, MessageType, GroupMessage, Message } from "../types";
import { readAxiosMessage } from "../utils/formatters";

type VoiceMessageSenderOptions = {
  networkOnline: boolean;
  setIsSending: Dispatch<SetStateAction<boolean>>;
  uploadFile: (file: File) => Promise<UploadResponse>;
  chatMode: ChatMode;
  selectedGroupId: string;
  withSocketAck: <T>(event: string, payload: unknown) => Promise<T>;
  updateChatActivity: (chatId: string, timestamp?: string | number | undefined) => void;
  selectedUserId: string;
  sendSound: boolean;
  setUploadProgress: Dispatch<SetStateAction<number>>;
  setVoiceBlob: Dispatch<SetStateAction<Blob | null>>;
  setVoiceDurationSec: Dispatch<SetStateAction<number | null>>;
  setMessageType: Dispatch<SetStateAction<MessageType>>;
};

/** Uploads and sends a recorded voice message. */
export function useVoiceMessageSender({
  networkOnline,
  setIsSending,
  uploadFile,
  chatMode,
  selectedGroupId,
  withSocketAck,
  updateChatActivity,
  selectedUserId,
  sendSound,
  setUploadProgress,
  setVoiceBlob,
  setVoiceDurationSec,
  setMessageType,
}: VoiceMessageSenderOptions) {
  const sendVoiceBlob = useCallback(
    async (blob: Blob, durationSec: number) => {
      if (!networkOnline) {
        toast.error("Fayl yuklash uchun internet aloqasi kerak.");
        return;
      }
      setIsSending(true);
      try {
        const file = new File([blob], `voice-${Date.now()}.webm`, {
          type: "audio/webm",
        });
        const uploaded = await uploadFile(file);

        if (chatMode === "group") {
          const groupPayload = {
            groupId: selectedGroupId,
            type: "VOICE" as MessageType,
            fileUrl: uploaded.url,
            fileName: uploaded.fileName,
            fileMime: uploaded.fileMime,
            fileSize: uploaded.fileSize,
            durationSec,
          };
          await withSocketAck<GroupMessage>("group:message:send", groupPayload);
          updateChatActivity(selectedGroupId, Date.now());
        } else {
          const payload = {
            recipientId: selectedUserId,
            type: "VOICE" as MessageType,
            fileUrl: uploaded.url,
            fileName: uploaded.fileName,
            fileMime: uploaded.fileMime,
            fileSize: uploaded.fileSize,
            durationSec,
          };
          await withSocketAck<Message>("message:send", payload);
          updateChatActivity(selectedUserId, Date.now());
        }

        if (sendSound) playMessageSentSound();
      } catch (error) {
        toast.error(readAxiosMessage(error, "Ovozli xabar yuborilmadi."));
      } finally {
        setIsSending(false);
        setUploadProgress(0);
        setVoiceBlob(null);
        setVoiceDurationSec(null);
        setMessageType("TEXT");
      }
    },
    [
      chatMode,
      networkOnline,
      selectedGroupId,
      selectedUserId,
      sendSound,
      updateChatActivity,
      withSocketAck,
    ],
  );

  return {
    sendVoiceBlob,
  };
}
