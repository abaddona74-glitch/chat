import { useState } from "react";

type IncomingCallBannerProps = {
  callerName: string;
  avatarUrl?: string | null;
  subtitle?: string;
  onAccept: () => void;
  onDecline: () => void;
};

/** Filled handset icon (Telegram-like). Rotated 135° it becomes the "hang up" icon. */
function PhoneIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2Z"
      />
    </svg>
  );
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "");
  return letters.join("") || "?";
}

/**
 * Telegram-style incoming call banner for mobile: slides down from the top of the screen,
 * shows the caller and round red (decline) / green (answer) handset buttons.
 */
export function IncomingCallBanner({
  callerName,
  avatarUrl,
  subtitle = "Kiruvchi qo'ng'iroq",
  onAccept,
  onDecline,
}: IncomingCallBannerProps) {
  const [avatarBroken, setAvatarBroken] = useState(false);
  const showAvatar = Boolean(avatarUrl) && !avatarBroken;

  return (
    <div className="tg-call-banner-wrap" role="alertdialog" aria-label={`${subtitle}: ${callerName}`}>
      <div className="tg-call-banner">
        <div className="tg-call-banner-avatar">
          {showAvatar ? (
            <img src={avatarUrl ?? ""} alt="" onError={() => setAvatarBroken(true)} />
          ) : (
            <span>{initialsOf(callerName)}</span>
          )}
        </div>
        <div className="tg-call-banner-info">
          <div className="tg-call-banner-name">{callerName}</div>
          <div className="tg-call-banner-subtitle">
            <span className="tg-call-banner-dot" />
            {subtitle}
          </div>
        </div>
        <div className="tg-call-banner-actions">
          <button
            type="button"
            className="tg-call-btn tg-call-btn-decline"
            onClick={onDecline}
            aria-label="Rad etish"
            title="Rad etish"
          >
            <span className="tg-call-icon-hangup">
              <PhoneIcon />
            </span>
          </button>
          <button
            type="button"
            className="tg-call-btn tg-call-btn-accept"
            onClick={onAccept}
            aria-label="Javob berish"
            title="Javob berish"
          >
            <span className="tg-call-icon-ring">
              <PhoneIcon />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
