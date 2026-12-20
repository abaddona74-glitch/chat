import { CloseCircle, DocumentUpload, Refresh2 } from "iconsax-react";
import { Dispatch, SetStateAction } from "react";
import { startUpload, useUpload } from "../../lib/uploads";
import { PendingAttachment, MessageType } from "../../types";
import { ProgressRing } from "../media/ProgressRing";

type FileAttachmentsProps = {
  pendingAttachments: PendingAttachment[];
  setLightboxUrl: Dispatch<SetStateAction<string | null>>;
  removePendingAttachment: (attachmentId: string) => void;
  selectedFile: File | null;
  setMessageType: Dispatch<SetStateAction<MessageType>>;
  setSelectedFile: Dispatch<SetStateAction<File | null>>;
  clearPendingAttachments: () => void;
};

/** How far the upload of a queued file is; a failed one can be tried again. */
function UploadState({ item }: { item: PendingAttachment }) {
  const upload = useUpload(item.file);
  const photo = Boolean(item.previewUrl);
  if (upload?.state === "failed") {
    return (
      <button
        type="button"
        className={photo ? "upload-cover" : "upload-retry"}
        onClick={() => void startUpload(item.file)}
        aria-label={`Yuklanmadi, qayta urinish: ${item.file.name}`}
        title="Yuklanmadi. Qayta urinish"
      >
        <Refresh2 size={photo ? 26 : 18} variant="Linear" color="currentColor" />
      </button>
    );
  }
  const done = upload?.state === "done";
  const percent = upload?.percent ?? 0;
  if (photo) {
    return (
      <div className={`upload-cover${done ? " done" : ""}`}>
        <ProgressRing percent={percent} size={44} label />
      </div>
    );
  }
  return done ? (
    <DocumentUpload size="18" variant="Linear" color="currentColor" />
  ) : (
    <ProgressRing percent={percent} size={30} label />
  );
}

export function FileAttachments({
  pendingAttachments,
  setLightboxUrl,
  removePendingAttachment,
  selectedFile,
  setMessageType,
  setSelectedFile,
  clearPendingAttachments,
}: FileAttachmentsProps) {
  return (
    <div className="composer-attach-area">
      {pendingAttachments.length > 0 ? (
        <div className="composer-attachment-list">
          {pendingAttachments.map((item) => (
            <div
              key={item.id}
              className={`composer-attachment-item${item.previewUrl ? " photo" : ""}`}
            >
              {item.previewUrl ? (
                <button
                  className="composer-attachment-preview"
                  type="button"
                  onClick={() => setLightboxUrl(item.previewUrl)}
                  aria-label="Rasmni ko'rish"
                >
                  <img src={item.previewUrl} alt="" />
                </button>
              ) : (
                <>
                  <UploadState item={item} />
                  <span className="composer-attachment-name" title={item.file.name}>
                    {item.file.name}
                  </span>
                </>
              )}
              {item.previewUrl && <UploadState item={item} />}
              <button
                type="button"
                className="composer-attachment-remove"
                onClick={() => removePendingAttachment(item.id)}
                aria-label={`Olib tashlash: ${item.file.name}`}
              >
                <CloseCircle size="18" variant="Bold" color="currentColor" />
              </button>
            </div>
          ))}
        </div>
      ) : selectedFile ? (
        <span>{selectedFile.name}</span>
      ) : (
        <span>Fayl tanlang yoki Ctrl+V bilan rasm qo'ying</span>
      )}
      <button
        className="attach-cancel"
        onClick={() => {
          setMessageType("TEXT");
          setSelectedFile(null);
          clearPendingAttachments();
        }}
        title="Hammasini olib tashlash"
        aria-label="Hammasini olib tashlash"
      >
        <CloseCircle size="20" variant="Linear" color="currentColor" />
      </button>
    </div>
  );
}
