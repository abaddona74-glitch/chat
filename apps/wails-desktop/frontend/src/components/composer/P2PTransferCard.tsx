import { Dispatch, SetStateAction } from "react";
import { P2PTransferItem, formatFileSize } from "../../lib/p2p";

type P2PTransferCardProps = {
  t: P2PTransferItem;
  handleAcceptP2P: (transfer: P2PTransferItem) => Promise<void>;
  handleDeclineP2P: (transferId: string, peerUserId: string) => void;
  handleCancelP2P: (transferId: string, peerUserId: string) => Promise<void>;
  handleOpenP2PFolder: (filePath?: string | undefined) => Promise<void>;
  setP2pTransfers: Dispatch<SetStateAction<Record<string, P2PTransferItem>>>;
};

export function P2PTransferCard({
  t,
  handleAcceptP2P,
  handleDeclineP2P,
  handleCancelP2P,
  handleOpenP2PFolder,
  setP2pTransfers,
}: P2PTransferCardProps) {
  return (
    <div key={t.id} className="p2p-transfer-card">
      <div className="p2p-transfer-header">
        <div className="p2p-transfer-icon">🌐</div>
        <div className="p2p-transfer-info">
          <div className="p2p-transfer-title">
            {t.status === "incoming" && (
              <span>
                <strong>{t.peerName}</strong> sizga fayl yubormoqchi:
              </span>
            )}
            {t.status === "offered" && (
              <span>ZeroTier P2P fayl taklifi (kutilmoqda...)</span>
            )}
            {t.status === "saving" && (
              <span>Fayl saqlash joyi tanlanmoqda...</span>
            )}
            {t.status === "transferring" && (
              <span>
                {t.isReceiver ? "⬇ Yuklab olinmoqda" : "⬆ Yuborilmoqda"}:{" "}
                <strong>{t.speed}</strong>
              </span>
            )}
            {t.status === "completed" && (
              <span style={{ color: "var(--success, #10b981)" }}>
                ✅ Fayl to'liq uzatildi!
              </span>
            )}
            {t.status === "declined" && (
              <span style={{ color: "var(--danger, #ef4444)" }}>
                ✕ Rad etildi
              </span>
            )}
            {t.status === "failed" && (
              <span style={{ color: "var(--danger, #ef4444)" }}>
                ✕ Xatolik: {t.error || "Uzildi"}
              </span>
            )}
          </div>
          <div className="p2p-transfer-filename">
            📄 {t.fileName} <small>({formatFileSize(t.fileSize)})</small>
          </div>
        </div>
      </div>

      {/* Progress bar */}
      {(t.status === "transferring" || t.status === "completed") && (
        <div className="p2p-transfer-progress-box">
          <div className="p2p-progress-track">
            <div
              className="p2p-progress-fill"
              style={{ width: `${t.percent}%` }}
            />
          </div>
          <div className="p2p-progress-meta">
            <span>
              {formatFileSize(t.bytes)} / {formatFileSize(t.fileSize)}
            </span>
            <span>{t.percent}%</span>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="p2p-transfer-actions">
        {t.status === "incoming" && (
          <>
            <button
              type="button"
              className="p2p-btn-accept"
              onClick={() => handleAcceptP2P(t)}
            >
              ✓ Qabul qilish
            </button>
            <button
              type="button"
              className="p2p-btn-decline"
              onClick={() => handleDeclineP2P(t.id, t.peerUserId)}
            >
              ✕ Rad etish
            </button>
          </>
        )}
        {t.status === "offered" && (
          <button
            type="button"
            className="p2p-btn-cancel"
            onClick={() => handleCancelP2P(t.id, t.peerUserId)}
          >
            Bekor qilish
          </button>
        )}
        {t.status === "transferring" && (
          <button
            type="button"
            className="p2p-btn-cancel"
            onClick={() => handleCancelP2P(t.id, t.peerUserId)}
          >
            Bekor qilish
          </button>
        )}
        {t.status === "completed" && (
          <>
            {t.isReceiver && t.filePath && (
              <button
                type="button"
                className="p2p-btn-open-folder"
                onClick={() => handleOpenP2PFolder(t.filePath)}
              >
                📁 Papkani ochish
              </button>
            )}
            <button
              type="button"
              className="p2p-btn-dismiss"
              onClick={() => {
                setP2pTransfers((prev) => {
                  const copy = { ...prev };
                  delete copy[t.id];
                  return copy;
                });
              }}
            >
              Yopish
            </button>
          </>
        )}
        {(t.status === "declined" || t.status === "failed") && (
          <button
            type="button"
            className="p2p-btn-dismiss"
            onClick={() => {
              setP2pTransfers((prev) => {
                const copy = { ...prev };
                delete copy[t.id];
                return copy;
              });
            }}
          >
            Yopish
          </button>
        )}
      </div>
    </div>
  );
}
