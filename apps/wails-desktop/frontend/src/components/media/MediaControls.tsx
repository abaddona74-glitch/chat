import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

const VOLUME_KEY = "inline_media_volume";

/** Video volume, remembered between players and app restarts. */
export function useMediaVolume() {
  const [volume, setVolume] = useState(() => {
    const v = Number(localStorage.getItem(VOLUME_KEY) ?? "1");
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
  });
  useEffect(() => localStorage.setItem(VOLUME_KEY, String(volume)), [volume]);
  return [volume, setVolume] as const;
}

export function formatClock(seconds: number) {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Thin 0–1 slider used for both seeking and volume. */
export function RangeBar({
  value,
  buffered,
  onChange,
  label,
  className = "",
  disabled,
}: {
  value: number;
  /** 0–1, how far the media has loaded; drawn in a second colour. */
  buffered?: number;
  onChange: (value: number) => void;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  const v = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  return (
    <input
      type="range"
      className={`mp-range ${className}`}
      min="0"
      max="1"
      step="0.001"
      value={v}
      disabled={disabled}
      aria-label={label}
      style={{ "--p": `${v * 100}%`, "--b": `${(buffered || 0) * 100}%` } as CSSProperties}
      onChange={(e) => onChange(parseFloat(e.target.value))}
    />
  );
}

export function PlayIcon({ playing, size = 16 }: { playing: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {playing ? (
        <path d="M7 4.5h2.5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Zm7.5 0H17a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-2.5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z" />
      ) : (
        <path d="M7 5.2v13.6a1 1 0 0 0 1.53.85l10.9-6.8a1 1 0 0 0 0-1.7L8.53 4.35A1 1 0 0 0 7 5.2Z" />
      )}
    </svg>
  );
}

export function MediaTitleRow({
  title,
  children,
}: {
  title?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="mp-title-row">
      <span className="mp-title" title={title ?? undefined}>
        {title}
      </span>
      {children}
    </div>
  );
}
