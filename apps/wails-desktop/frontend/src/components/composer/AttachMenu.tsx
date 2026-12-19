import { Location, Paperclip2, DocumentUpload, DirectInbox } from "iconsax-react";
import { Dispatch, SetStateAction, RefObject } from "react";
import { ChatMode } from "../../types";

type AttachMenuProps = {
  setShowAttachMenu: Dispatch<SetStateAction<boolean>>;
  showAttachMenu: boolean;
  composerFileInputRef: RefObject<HTMLInputElement>;
  queueComposerFiles: (files: File[]) => void;
  chatMode: ChatMode;
  isWails: boolean;
  handleStartP2PTransfer: () => Promise<void>;
  handleGetLocation: () => void;
};

export function AttachMenu({
  setShowAttachMenu,
  showAttachMenu,
  composerFileInputRef,
  queueComposerFiles,
  chatMode,
  isWails,
  handleStartP2PTransfer,
  handleGetLocation,
}: AttachMenuProps) {
  return (
    <div className="attach-wrapper">
      <button
        className="attach-btn"
        onClick={() => setShowAttachMenu(!showAttachMenu)}
        title="Fayl biriktirish"
      >
        <Paperclip2 size="20" variant="Linear" />
      </button>
      <input
        ref={composerFileInputRef}
        type="file"
        multiple
        style={{ display: "none" }}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) {
            queueComposerFiles(files);
          }
          event.currentTarget.value = "";
        }}
      />
      {showAttachMenu && (
        <>
          <div
            className="attach-menu-backdrop"
            onClick={() => setShowAttachMenu(false)}
          />
          <div className="attach-menu">
            <button
              onClick={() => {
                composerFileInputRef.current?.click();
                setShowAttachMenu(false);
              }}
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <DocumentUpload size="18" variant="Linear" />
              <span>Fayl yuborish (server orqali)</span>
            </button>
            {chatMode === "user" && isWails && (
              <button
                onClick={() => {
                  void handleStartP2PTransfer();
                  setShowAttachMenu(false);
                }}
                style={{ display: "flex", alignItems: "center", gap: 8 }}
              >
                <DirectInbox size="18" variant="Linear" />
                <span>To'g'ridan-to'g'ri (ZeroTier P2P)</span>
              </button>
            )}
            <button
              onClick={() => {
                handleGetLocation();
                setShowAttachMenu(false);
              }}
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <Location size="18" variant="Linear" />
              <span>Joylashuv</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
