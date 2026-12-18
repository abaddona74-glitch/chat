import { Dispatch, SetStateAction, useState, useRef, useEffect } from "react";
import toast from "react-hot-toast";
import { playMessageSentSound } from "../lib/callSounds";
import { ChatMode, MessageType, PendingAttachment, Group, PublicUser, UploadResponse, GroupMessage, Message } from "../types";

type ScheduledMessageOptions = {
  chatMode: ChatMode;
  selectedUserId: string;
  selectedGroupId: string;
  messageType: MessageType;
  messageText: string;
  selectedFile: File | null;
  pendingAttachments: PendingAttachment[];
  groups: Group[];
  users: PublicUser[];
  uploadFile: (file: File) => Promise<UploadResponse>;
  voiceBlob: Blob | null;
  locationLat: string;
  locationLng: string;
  voiceDurationSec: number | null;
  withSocketAck: <T>(event: string, payload: unknown) => Promise<T>;
  locationAccuracy: number | null;
  setMessageText: Dispatch<SetStateAction<string>>;
  setSelectedFile: Dispatch<SetStateAction<File | null>>;
  clearPendingAttachments: () => void;
  setVoiceBlob: Dispatch<SetStateAction<Blob | null>>;
  setVoiceDurationSec: Dispatch<SetStateAction<number | null>>;
  setLocationLat: Dispatch<SetStateAction<string>>;
  setLocationLng: Dispatch<SetStateAction<string>>;
  setLocationAccuracy: Dispatch<SetStateAction<number | null>>;
  setMessageType: Dispatch<SetStateAction<MessageType>>;
  sendTypingSignal: (isTyping: boolean) => void;
  sendSound: boolean;
};

/** A message sent later. */
export function useScheduledMessage({
  chatMode,
  selectedUserId,
  selectedGroupId,
  messageType,
  messageText,
  selectedFile,
  pendingAttachments,
  groups,
  users,
  uploadFile,
  voiceBlob,
  locationLat,
  locationLng,
  voiceDurationSec,
  withSocketAck,
  locationAccuracy,
  setMessageText,
  setSelectedFile,
  clearPendingAttachments,
  setVoiceBlob,
  setVoiceDurationSec,
  setLocationLat,
  setLocationLng,
  setLocationAccuracy,
  setMessageType,
  sendTypingSignal,
  sendSound,
}: ScheduledMessageOptions) {
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduledMessage, setScheduledMessage] = useState<{
    id: string;
    chatMode: ChatMode;
    targetId: string;
    targetName: string;
    messageText: string;
    messageType: MessageType;
    selectedFile: File | null;
    pendingAttachments: Array<{ id: string; file: File; previewUrl: string | null }>;
    voiceBlob: Blob | null;
    voiceDurationSec: number | null;
    locationLat: string;
    locationLng: string;
    locationAccuracy: number | null;
    totalSec: number;
    remainingSec: number;
    silent?: boolean;
  } | null>(null);
  const scheduledTimerRef = useRef<any>(null);

  const executeScheduledSend = async (
    item: NonNullable<typeof scheduledMessage>,
    now = false,
  ) => {
    if (scheduledTimerRef.current) {
      clearInterval(scheduledTimerRef.current);
      scheduledTimerRef.current = null;
    }
    setScheduledMessage(null);

    if (now) {
      try {
        await withSocketAck("scheduled:cancel", { id: item.id });
      } catch { }

      try {
        if (item.chatMode === "group") {
          await withSocketAck<GroupMessage>("group:message:send", {
            groupId: item.targetId,
            type: item.messageType,
            text: item.messageText,
          });
        } else {
          await withSocketAck<Message>("message:send", {
            recipientId: item.targetId,
            type: item.messageType,
            text: item.messageText,
          });
        }
        if (sendSound) {
          playMessageSentSound();
        }
        toast.success("Xabar darhol yuborildi! 🚀");
      } catch (err: any) {
        toast.error("Xabarni yuborishda xatolik: " + (err?.message || "Noma'lum xatolik"));
      }
    }
  };

  const handleStartSchedule = async (seconds: number) => {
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
      toast.error("Xabar bo'sh bo'lishi mumkin emas.");
      return;
    }

    const targetId = chatMode === "group" ? selectedGroupId : selectedUserId;
    const targetName =
      chatMode === "group"
        ? (groups.find((g) => g.id === selectedGroupId)?.name || "Guruh")
        : (users.find((u) => u.id === selectedUserId)?.displayName || "Foydalanuvchi");

    const textToSend = messageText.trim();
    let uploadedFileUrl: string | undefined = undefined;
    let uploadedFileName: string | undefined = undefined;
    let uploadedFileMime: string | undefined = undefined;
    let uploadedFileSize: number | undefined = undefined;

    try {
      if (messageType === "FILE") {
        const fileToUpload = pendingAttachments[0]?.file || selectedFile;
        if (fileToUpload) {
          toast("Fayl serverga yuklanmoqda...", { icon: "⏳" });
          const uploaded = await uploadFile(fileToUpload);
          uploadedFileUrl = uploaded.url;
          uploadedFileName = uploaded.fileName;
          uploadedFileMime = uploaded.fileMime;
          uploadedFileSize = uploaded.fileSize;
        }
      } else if (messageType === "VOICE" && voiceBlob) {
        const file = new File([voiceBlob], `voice-${Date.now()}.webm`, {
          type: "audio/webm",
        });
        const uploaded = await uploadFile(file);
        uploadedFileUrl = uploaded.url;
        uploadedFileName = uploaded.fileName;
        uploadedFileMime = uploaded.fileMime;
        uploadedFileSize = uploaded.fileSize;
      }

      const sendAtDate = new Date(Date.now() + seconds * 1000).toISOString();
      const schedulePayload: Record<string, unknown> = {
        chatMode,
        recipientId: chatMode === "user" ? targetId : undefined,
        groupId: chatMode === "group" ? targetId : undefined,
        type: messageType,
        text: textToSend || undefined,
        fileUrl: uploadedFileUrl,
        fileName: uploadedFileName,
        fileMime: uploadedFileMime,
        fileSize: uploadedFileSize,
        latitude: locationLat ? Number(locationLat) : undefined,
        longitude: locationLng ? Number(locationLng) : undefined,
        durationSec: voiceDurationSec ?? undefined,
        delaySeconds: seconds,
        sendAt: sendAtDate,
      };

      const ackRes = await withSocketAck<any>("message:schedule", schedulePayload);
      const serverId = ackRes?.message?.id || ackRes?.id || ("sched-" + Date.now());

      const item = {
        id: serverId,
        chatMode,
        targetId,
        targetName,
        messageText: textToSend,
        messageType,
        selectedFile: null,
        pendingAttachments: [],
        voiceBlob: null,
        voiceDurationSec,
        locationLat,
        locationLng,
        locationAccuracy,
        totalSec: seconds,
        remainingSec: seconds,
      };

      setScheduledMessage(item);
      setMessageText("");
      setSelectedFile(null);
      clearPendingAttachments();
      setVoiceBlob(null);
      setVoiceDurationSec(null);
      setLocationLat("");
      setLocationLng("");
      setLocationAccuracy(null);
      setMessageType("TEXT");
      sendTypingSignal(false);
      toast.success(
        `Serverda rejalashtirildi (${seconds}s)! Kompyuterni o'chirsangiz ham avtomatik yuboriladi ⏱️`,
        { duration: 4500 }
      );
    } catch (err: any) {
      toast.error("Rejalashtirishda xatolik: " + (err?.message || "Noma'lum xatolik"));
    }
  };

  const cancelScheduledMessage = async () => {
    if (scheduledTimerRef.current) {
      clearInterval(scheduledTimerRef.current);
      scheduledTimerRef.current = null;
    }
    if (scheduledMessage) {
      try {
        await withSocketAck("scheduled:cancel", { id: scheduledMessage.id });
      } catch (e) {
        console.warn("Cancel scheduled on server failed:", e);
      }
      if (
        (scheduledMessage.chatMode === "user" &&
          selectedUserId === scheduledMessage.targetId) ||
        (scheduledMessage.chatMode === "group" &&
          selectedGroupId === scheduledMessage.targetId)
      ) {
        if (scheduledMessage.messageText) {
          setMessageText(scheduledMessage.messageText);
        }
      }
      toast("Rejalashtirish bekor qilindi.", { icon: "🛑" });
      setScheduledMessage(null);
    }
  };

  useEffect(() => {
    if (!scheduledMessage) {
      if (scheduledTimerRef.current) {
        clearInterval(scheduledTimerRef.current);
        scheduledTimerRef.current = null;
      }
      return;
    }

    scheduledTimerRef.current = setInterval(() => {
      setScheduledMessage((prev) => {
        if (!prev) return null;
        if (prev.remainingSec <= 1) {
          return null;
        }
        return {
          ...prev,
          remainingSec: prev.remainingSec - 1,
        };
      });
    }, 1000);

    return () => {
      if (scheduledTimerRef.current) {
        clearInterval(scheduledTimerRef.current);
        scheduledTimerRef.current = null;
      }
    };
  }, [scheduledMessage?.id]);

  return {
    scheduledMessage,
    setScheduledMessage,
    showScheduleModal,
    setShowScheduleModal,
    handleStartSchedule,
    cancelScheduledMessage,
    executeScheduledSend,
  };
}
