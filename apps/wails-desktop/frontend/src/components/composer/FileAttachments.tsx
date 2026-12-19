import { CloseCircle, DocumentUpload } from "iconsax-react";
import { Dispatch, SetStateAction } from "react";
import { PendingAttachment, MessageType } from "../../types";

type FileAttachmentsProps = {
  pendingAttachments: PendingAttachment[];
  setLightboxUrl: Dispatch<SetStateAction<string | null>>;
  removePendingAttachment: (attachmentId: string) => void;
  selectedFile: File | null;
  setMessageType: Dispatch<SetStateAction<MessageType>>;
  setSelectedFile: Dispatch<SetStateAction<File | null>>;
  clearPendingAttachments: () => void;
};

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
                  <DocumentUpload size="18" variant="Linear" color="currentColor" />
                  <span className="composer-attachment-name" title={item.file.name}>
                    {item.file.name}
                  </span>
                </>
              )}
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
