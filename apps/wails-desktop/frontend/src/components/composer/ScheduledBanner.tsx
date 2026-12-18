import { ChatMode, MessageType } from "../../types";

type ScheduledBannerProps = {
  scheduledMessage: { id: string; chatMode: ChatMode; targetId: string; targetName: string; messageText: string; messageType: MessageType; selectedFile: File | null; pendingAttachments: { id: string; file: File; previewUrl: string | null; }[]; voiceBlob: Blob | null; voiceDurationSec: number | null; locationLat: string; locationLng: string; locationAccuracy: number | null; totalSec: number; remainingSec: number; silent?: boolean | undefined; };
  executeScheduledSend: (item: { id: string; chatMode: ChatMode; targetId: string; targetName: string; messageText: string; messageType: MessageType; selectedFile: File | null; pendingAttachments: { id: string; file: File; previewUrl: string | null; }[]; voiceBlob: Blob | null; voiceDurationSec: number | null; locationLat: string; locationLng: string; locationAccuracy: number | null; totalSec: number; remainingSec: number; silent?: boolean | undefined; }, now?: boolean) => Promise<void>;
  cancelScheduledMessage: () => Promise<void>;
};

export function ScheduledBanner({
  scheduledMessage,
  executeScheduledSend,
  cancelScheduledMessage,
}: ScheduledBannerProps) {
  return (
    <div className="composer-scheduled-banner">
      <div className="scheduled-banner-info">
        <span style={{ fontSize: 18 }}>⏱️</span>
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <strong style={{ color: "var(--accent, #0088cc)" }}>
              Kutilmoqda ({scheduledMessage.remainingSec}s):
            </strong>
            <span style={{ fontSize: 11, opacity: 0.75 }}>
              {scheduledMessage.targetName}ga
            </span>
          </div>
          <span
            style={{
              fontSize: 12,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              maxWidth: "280px",
            }}
            title={scheduledMessage.messageText}
          >
            {scheduledMessage.messageText ||
              (scheduledMessage.messageType === "VOICE"
                ? "🎤 Ovozli xabar"
                : "📁 Fayl / media")}
          </span>
        </div>
      </div>
      <div className="scheduled-banner-actions">
        <button
          type="button"
          className="scheduled-btn-send-now"
          onClick={() => executeScheduledSend(scheduledMessage, true)}
          title="Darhol hozir yuborish"
        >
          🚀 Hozir yuborish
        </button>
        <button
          type="button"
          className="scheduled-btn-cancel"
          onClick={cancelScheduledMessage}
          title="Bekor qilish va matnni qaytarish"
        >
          ✕ Bekor qilish
        </button>
      </div>
    </div>
  );
}
