import { useEffect, type FC } from "react";
import { ArrowRight, ReceiveSquare } from "iconsax-react";
import { FadeOut } from "./window/FadeOut";

export interface UpdateModalProps {
  updateAvailable: { newVersion: string; notes?: string } | null;
  currentVersion: string;
  onClose: () => void;
  onInstall: (version: string) => Promise<void> | void;
  isUpdating: boolean;
  updateActionLabel: string;
  updateProgress: number;
  updateSpeedLabel?: string;
}

export const UpdateModal: FC<UpdateModalProps> = ({
  updateAvailable,
  currentVersion,
  onClose,
  onInstall,
  isUpdating,
  updateActionLabel,
  updateProgress,
  updateSpeedLabel,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!updateAvailable) return null;

  const { newVersion } = updateAvailable;
  // Release notes list the changes separated by ";" or new lines.
  const notes = (updateAvailable.notes ?? "")
    .split(/;|\n/)
    .map((note) => note.trim())
    .filter(Boolean);
  const isDownloaded = updateProgress >= 100;

  return (
    <FadeOut className="lightbox-overlay" onClick={onClose}>
      <div
        className="update-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="update-dialog-header">
          <span className="update-dialog-icon">
            <ReceiveSquare size={24} color="currentColor" variant="Linear" />
          </span>
          <div>
            <h3 id="update-dialog-title">Yangi versiya chiqdi</h3>
            <p className="update-dialog-versions">
              {/^\d/.test(currentVersion) && currentVersion !== newVersion && (
                <>
                  {currentVersion}
                  <ArrowRight size={14} color="currentColor" variant="Linear" />
                </>
              )}
              <strong>{newVersion}</strong>
            </p>
          </div>
        </header>

        {notes.length > 1 ? (
          <ul className="update-dialog-notes">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : (
          notes[0] && <p className="update-dialog-notes">{notes[0]}</p>
        )}

        {isUpdating ? (
          <div className="update-progress">
            <div className="update-progress-head">
              <span>{isDownloaded ? "O'rnatilmoqda" : "Yuklab olinmoqda"}</span>
              <strong>{updateProgress}%</strong>
            </div>
            <div
              className="update-progress-track"
              role="progressbar"
              aria-label="Yangilanishni yuklab olish"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={updateProgress}
            >
              <div style={{ transform: `scaleX(${updateProgress / 100})` }} />
            </div>
            <div className="update-progress-foot">
              <span>
                {isDownloaded ? "Ilova o'zi qayta ochiladi" : updateSpeedLabel || "Ulanmoqda..."}
              </span>
              <button type="button" className="update-dialog-later" onClick={onClose}>
                Yashirish
              </button>
            </div>
          </div>
        ) : (
          <div className="update-dialog-actions">
            <button type="button" className="update-dialog-later" onClick={onClose}>
              Keyinroq
            </button>
            <button
              type="button"
              className="update-dialog-install"
              autoFocus
              onClick={() => void onInstall(newVersion)}
            >
              {updateActionLabel}
            </button>
          </div>
        )}
      </div>
    </FadeOut>
  );
};
