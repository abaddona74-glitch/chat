import { useCallback, useEffect, useState } from "react";
import type { CSSProperties, ReactNode, RefObject } from "react";
import { Maximize4, VolumeCross, VolumeHigh } from "iconsax-react";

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

export function useFullscreen(ref: RefObject<HTMLElement>) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const sync = () =>
      setIsFullscreen(!!ref.current && document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [ref]);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else ref.current?.requestFullscreen().catch(() => {});
  }, [ref]);
  return [isFullscreen, toggle] as const;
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
  onChange,
  label,
  className = "",
  disabled,
}: {
  value: number;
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
      style={{ "--p": `${v * 100}%` } as CSSProperties}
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

/** Control strip shared by the YouTube and video-file players. */
export function MediaControls({
  playing,
  currentTime,
  duration,
  volume,
  onToggle,
  onSeek,
  onVolume,
  onFullscreen,
}: {
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
  onVolume: (volume: number) => void;
  onFullscreen: () => void;
}) {
  const [lastVolume, setLastVolume] = useState(volume || 1);
  const known = Number.isFinite(duration) && duration > 0;
  return (
    <div className="mp-controls">
      <button
        type="button"
        className="mp-btn"
        onClick={onToggle}
        aria-label={playing ? "Pause" : "Play"}
      >
        <PlayIcon playing={playing} size={18} />
      </button>
      <span className="mp-time">
        {formatClock(currentTime)}
        {known && ` / ${formatClock(duration)}`}
      </span>
      <RangeBar
        className="mp-seek"
        label="Seek"
        value={known ? currentTime / duration : 0}
        disabled={!known}
        onChange={(r) => onSeek(r * duration)}
      />
      <button
        type="button"
        className="mp-btn"
        onClick={() => {
          if (volume > 0) setLastVolume(volume);
          onVolume(volume > 0 ? 0 : lastVolume);
        }}
        aria-label={volume > 0 ? "Mute" : "Unmute"}
      >
        {volume > 0 ? (
          <VolumeHigh size={17} variant="Linear" color="currentColor" />
        ) : (
          <VolumeCross size={17} variant="Linear" color="currentColor" />
        )}
      </button>
      <RangeBar className="mp-volume" label="Volume" value={volume} onChange={onVolume} />
      <button
        type="button"
        className="mp-btn"
        onClick={onFullscreen}
        aria-label="Fullscreen"
      >
        <Maximize4 size={16} variant="Linear" color="currentColor" />
      </button>
    </div>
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
