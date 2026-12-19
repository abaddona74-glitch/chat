import { DocumentUpload } from "iconsax-react";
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
            <div key={item.id} className="composer-attachment-item">
              {item.previewUrl ? (
                <button
                  className="composer-attachment-preview"
                  type="button"
                  onClick={() => setLightboxUrl(item.previewUrl)}
                  title="Ko'rish"
                >
                  <img src={item.previewUrl} alt={item.file.name} />
                </button>
              ) : (
                <div className="composer-attachment-preview composer-attachment-file">
                  <DocumentUpload size="18" variant="Linear" />
                </div>
              )}
              <button
                className="composer-attachment-name"
                type="button"
                onClick={() =>
                  item.previewUrl && setLightboxUrl(item.previewUrl)
                }
                title={item.file.name}
              >
                {item.file.name}
              </button>
              <button
                className="attach-cancel"
                onClick={() => removePendingAttachment(item.id)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : selectedFile ? (
        <span>📎 {selectedFile.name}</span>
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
      >
        ✕
      </button>
    </div>
  );
}
