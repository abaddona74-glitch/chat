import { Dispatch, SetStateAction, useState, useCallback } from "react";
import { cancelUpload, startUpload, uploadFile, uploadFiles } from "../lib/uploads";
import { MessageType, PendingAttachment } from "../types";

type AttachmentsOptions = {
  setSelectedFile: Dispatch<SetStateAction<File | null>>;
  setVoiceBlob: Dispatch<SetStateAction<Blob | null>>;
  setVoiceDurationSec: Dispatch<SetStateAction<number | null>>;
  setLocationLat: Dispatch<SetStateAction<string>>;
  setLocationLng: Dispatch<SetStateAction<string>>;
  setLocationAccuracy: Dispatch<SetStateAction<number | null>>;
  setMessageType: Dispatch<SetStateAction<MessageType>>;
  messageType: MessageType;
};

/** Files queued in the composer. */
export function useAttachments({
  setSelectedFile,
  setVoiceBlob,
  setVoiceDurationSec,
  setLocationLat,
  setLocationLng,
  setLocationAccuracy,
  setMessageType,
  messageType,
}: AttachmentsOptions) {
  const [pendingAttachments, setPendingAttachments] = useState<
    PendingAttachment[]
  >([]);

  const queueComposerFiles = useCallback((files: File[]) => {
    const validFiles = files.filter((file) => file.size > 0);
    if (validFiles.length === 0) {
      return;
    }

    // Uploaded right away, so that sending does not have to wait.
    validFiles.forEach((file) => void startUpload(file));
    setPendingAttachments((prev) => {
      const next = [...prev];
      validFiles.forEach((file, index) => {
        next.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${index}`,
          file,
          previewUrl: file.type.startsWith("image/")
            ? URL.createObjectURL(file)
            : null,
        });
      });
      return next;
    });

    setSelectedFile(null);
    setVoiceBlob(null);
    setVoiceDurationSec(null);
    setLocationLat("");
    setLocationLng("");
    setLocationAccuracy(null);
    setMessageType("FILE");
  }, []);

  const removePendingAttachment = (attachmentId: string) => {
    setPendingAttachments((prev) => {
      const target = prev.find((item) => item.id === attachmentId);
      if (target) cancelUpload(target.file);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      const next = prev.filter((item) => item.id !== attachmentId);
      if (next.length === 0 && messageType === "FILE") {
        setMessageType("TEXT");
      }
      return next;
    });
  };

  const clearPendingAttachments = () => {
    setPendingAttachments((prev) => {
      prev.forEach((item) => {
        cancelUpload(item.file);
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      return [];
    });
  };

  return {
    pendingAttachments,
    queueComposerFiles,
    removePendingAttachment,
    clearPendingAttachments,
    uploadFile,
    uploadFiles,
  };
}
