import { Dispatch, SetStateAction, useState, useCallback } from "react";
import { api } from "../lib/api";
import { MessageType, PendingAttachment, UploadResponse } from "../types";

type AttachmentsOptions = {
  setSelectedFile: Dispatch<SetStateAction<File | null>>;
  setVoiceBlob: Dispatch<SetStateAction<Blob | null>>;
  setVoiceDurationSec: Dispatch<SetStateAction<number | null>>;
  setLocationLat: Dispatch<SetStateAction<string>>;
  setLocationLng: Dispatch<SetStateAction<string>>;
  setLocationAccuracy: Dispatch<SetStateAction<number | null>>;
  setMessageType: Dispatch<SetStateAction<MessageType>>;
  messageType: MessageType;
  setUploadProgress: Dispatch<SetStateAction<number>>;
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
  setUploadProgress,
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

  /** Uploads a few at a time, showing one progress for all. Results keep the order of `files`. */
  const uploadFiles = async (files: File[]): Promise<UploadResponse[]> => {
    const results: UploadResponse[] = [];
    const fractions = files.map(() => 0);
    const totalSize = files.reduce((sum, file) => sum + file.size, 0) || 1;
    let nextIndex = 0;
    let failed = false;
    const worker = async () => {
      while (nextIndex < files.length && !failed) {
        const index = nextIndex++;
        const formData = new FormData();
        formData.append("file", files[index]);
        try {
          const response = await api.post<UploadResponse>("/upload", formData, {
            onUploadProgress: ({ loaded, total }) => {
              if (!total) return;
              fractions[index] = loaded / total;
              const done = files.reduce((sum, file, i) => sum + file.size * fractions[i], 0);
              setUploadProgress(Math.round((done * 100) / totalSize));
            },
          });
          results[index] = response.data;
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    };
    setUploadProgress(0);
    await Promise.all(Array.from({ length: Math.min(3, files.length) }, worker));
    setUploadProgress(0);
    return results;
  };

  const uploadFile = async (file: File) => (await uploadFiles([file]))[0];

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
