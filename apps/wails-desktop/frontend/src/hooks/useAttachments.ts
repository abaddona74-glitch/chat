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
  const [composerDragActive, setComposerDragActive] = useState(false);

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

  const handleComposerDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (event.dataTransfer?.types?.includes("Files")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      setComposerDragActive(true);
    }
  };

  const handleComposerDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setComposerDragActive(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) {
      queueComposerFiles(files);
    }
  };

  return {
    pendingAttachments,
    queueComposerFiles,
    removePendingAttachment,
    clearPendingAttachments,
    handleComposerDragOver,
    handleComposerDrop,
    composerDragActive,
    setComposerDragActive,
    uploadFile,
    uploadFiles,
  };
}
