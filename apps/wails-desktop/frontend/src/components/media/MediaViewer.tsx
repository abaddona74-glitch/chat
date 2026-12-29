import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, MutableRefObject } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import toast from "react-hot-toast";
import {
  CloseCircle,
  ExportSquare,
  Maximize4,
  ReceiveSquare,
  Share,
  Subtitle,
  TickCircle,
  VolumeCross,
  VolumeHigh,
} from "iconsax-react";
import {
  LocalMediaURL,
  OpenMiniBrowser,
  SaveFileFromURL,
  SetWindowFullscreen,
  isNativeMobileRuntime,
  isWailsRuntime,
} from "../../platform/bridge";
import { PlayIcon, RangeBar, formatClock, useMediaVolume } from "./MediaControls";
import { closeMediaViewer, useViewerMedia } from "./mediaViewerStore";
import type { ViewerMedia } from "./mediaViewerStore";
import { YouTubeDownloadButton } from "./YouTubeDownloadButton";
import { YouTubeStage } from "./YouTubeStage";
import { FadeOut } from "../window/FadeOut";

const RATES = [1, 1.25, 1.5, 2, 0.5];

const CAPTION_KEY = "media_captions";

export type CaptionTrack = { languageCode: string; displayName: string };

export type StageState = {
  playing: boolean;
  /** Waiting for data: show the spinner. */
  loading: boolean;
  currentTime: number;
  duration: number;
  /** 0–1, how far the video has loaded without a gap from the current position. */
  buffered: number;
  ratio: number;
  error: string | null;
  /** The embed shows its own controls, so ours are hidden. */
  native: boolean;
  /** Subtitles the video offers; empty when it has none. */
  captions: CaptionTrack[];
  /** We see the pointer move over the picture, so the controls can hide and come back. */
  pointer: boolean;
};

export type StageEngine = {
  toggle: () => void;
  seek: (seconds: number) => void;
  volume: (volume: number) => void;
  rate: (rate: number) => void;
  pip?: () => void;
  caption?: (track: CaptionTrack | null) => void;
};

export type StageProps<M> = {
  media: M;
  engine: MutableRefObject<StageEngine | null>;
  volume: number;
  onState: (patch: Partial<StageState>) => void;
};

/** After a seek there are several loaded pieces; the one being played is what counts. */
function bufferedFraction(v: HTMLVideoElement) {
  const { buffered, currentTime, duration } = v;
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  for (let i = 0; i < buffered.length; i++) {
    // Loaded pieces can start a little after the exact position asked for.
    if (buffered.start(i) <= currentTime + 0.1 && currentTime <= buffered.end(i)) {
      return buffered.end(i) / duration;
    }
  }
  return 0;
}

function VideoStage({
  media,
  engine,
  volume,
  onState,
  onPip,
}: StageProps<Extract<ViewerMedia, { kind: "video" }>> & { onPip: (active: boolean) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const onPipRef = useRef(onPip);
  onPipRef.current = onPip;
  // On the desktop the disk is asked first; until it answers there is nothing to load.
  const [src, setSrc] = useState(isWailsRuntime ? undefined : media.src);
  const resumeAt = useRef(0);

  useEffect(() => {
    if (!isWailsRuntime) return;
    let current = true;
    LocalMediaURL(media.src, media.fileName ?? "")
      .catch(() => "")
      .then((local) => current && setSrc(local || media.src));
    return () => {
      current = false;
    };
  }, [media.src, media.fileName]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    engine.current = {
      toggle: () => {
        if (v.paused) v.play().catch(() => {});
        else v.pause();
      },
      seek: (s) => {
        v.currentTime = s;
      },
      volume: (value) => {
        v.volume = value;
      },
      rate: (value) => {
        v.playbackRate = value;
        // Kept when the source changes.
        v.defaultPlaybackRate = value;
      },
      pip: () => void v.requestPictureInPicture().catch(() => {}),
    };
    v.volume = volume;
    const enter = () => onPipRef.current(true);
    const leave = () => onPipRef.current(false);
    v.addEventListener("enterpictureinpicture", enter);
    v.addEventListener("leavepictureinpicture", leave);
    return () => {
      v.removeEventListener("enterpictureinpicture", enter);
      v.removeEventListener("leavepictureinpicture", leave);
      engine.current = null;
    };
  }, []);

  return (
    <video
      ref={ref}
      src={src}
      poster={media.poster}
      autoPlay
      playsInline
      onClick={() => engine.current?.toggle()}
      onLoadedMetadata={(e) => {
        const v = e.currentTarget;
        // These already include the rotation stored by the phone.
        if (v.videoWidth && v.videoHeight) onState({ ratio: v.videoWidth / v.videoHeight });
        if (resumeAt.current) v.currentTime = resumeAt.current;
        resumeAt.current = 0;
      }}
      onDurationChange={(e) => onState({ duration: e.currentTarget.duration })}
      onTimeUpdate={(e) => {
        const v = e.currentTarget;
        onState({ currentTime: v.currentTime, buffered: bufferedFraction(v) });
      }}
      onProgress={(e) => onState({ buffered: bufferedFraction(e.currentTarget) })}
      onPlay={() => onState({ playing: true })}
      onPause={() => onState({ playing: false })}
      onWaiting={() => onState({ loading: true })}
      onCanPlay={() => onState({ loading: false })}
      onPlaying={() => onState({ loading: false })}
      onError={(e) => {
        if (src !== media.src) {
          // The file was deleted or moved meanwhile: go on from the server.
          resumeAt.current = e.currentTarget.currentTime;
          onState({ loading: true });
          setSrc(media.src);
          return;
        }
        onState({ loading: false, error: "Bu videoni ilova ichida ochib bo'lmadi" });
      }}
    />
  );
}

/** Full-window player in the style of Telegram Desktop's media viewer. */
function Viewer({ media }: { media: ViewerMedia }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const engine = useRef<StageEngine | null>(null);
  const hideTimer = useRef(0);
  const [state, setState] = useState<StageState>({
    playing: false,
    loading: true,
    currentTime: 0,
    duration: 0,
    buffered: 0,
    ratio: media.ratio ?? 16 / 9,
    error: null,
    native: false,
    captions: [],
    pointer: media.kind === "video",
  });
  const [volume, setVolume] = useMediaVolume();
  const [lastVolume, setLastVolume] = useState(volume || 1);
  const [rate, setRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [pip, setPip] = useState(false);
  const [idle, setIdle] = useState(false);
  // "" = off, otherwise the language last chosen; kept for the next video.
  const [captionLang, setCaptionLang] = useState(() => localStorage.getItem(CAPTION_KEY) ?? "");
  const [captionMenu, setCaptionMenu] = useState(false);
  const captionRef = useRef<HTMLDivElement>(null);
  const captionOn =
    captionLang === ""
      ? null
      : (state.captions.find((t) => t.languageCode === captionLang) ??
        state.captions.find((t) => t.languageCode.startsWith("en")) ??
        state.captions[0] ??
        null);
  const chooseCaption = (track: CaptionTrack | null) => {
    const lang = track?.languageCode ?? "";
    setCaptionLang(lang);
    localStorage.setItem(CAPTION_KEY, lang);
    setCaptionMenu(false);
    // Space should pause again, not press the subtitle button.
    rootRef.current?.focus();
  };
  const toggleCaption = () => {
    if (!state.captions.length) return;
    chooseCaption(
      captionOn
        ? null
        : (state.captions.find((t) => t.languageCode.startsWith("uz")) ??
            state.captions.find((t) => t.languageCode.startsWith("en")) ??
            state.captions[0]),
    );
  };
  const captionCode = captionOn?.languageCode;
  useEffect(() => {
    if (state.captions.length) engine.current?.caption?.(captionOn);
  }, [state.captions, captionCode]);
  useEffect(() => {
    if (!captionMenu) return;
    const close = (e: PointerEvent) => {
      if (!captionRef.current?.contains(e.target as Node)) setCaptionMenu(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [captionMenu]);

  const onState = useCallback(
    (patch: Partial<StageState>) => setState((prev) => ({ ...prev, ...patch })),
    [],
  );

  const changeVolume = (v: number) => {
    setVolume(v);
    engine.current?.volume(v);
  };
  const toggleMute = () => {
    if (volume > 0) setLastVolume(volume);
    changeVolume(volume > 0 ? 0 : lastVolume);
  };
  const seek = (s: number) => {
    const t = Math.max(0, Math.min(state.duration || 0, s));
    engine.current?.seek(t);
    onState({ currentTime: t });
  };
  const changeFullscreen = (on: boolean) => {
    setFullscreen(on);
    SetWindowFullscreen(on, rootRef.current);
  };
  const fullscreenRef = useRef(false);
  fullscreenRef.current = fullscreen;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    rootRef.current?.focus();
    return () => {
      if (fullscreenRef.current) SetWindowFullscreen(false, null);
      previous?.focus?.();
    };
  }, []);

  // The browser can leave fullscreen by itself (Esc, system gesture).
  useEffect(() => {
    const sync = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  // Android's back button closes the viewer, not the app.
  useEffect(() => {
    if (!isNativeMobileRuntime) return;
    const handle = CapacitorApp.addListener("backButton", closeMediaViewer);
    return () => void handle.then((h) => h.remove());
  }, []);

  // Clicking inside an embed moves focus into it and would kill the shortcuts.
  useEffect(() => {
    const refocus = () =>
      window.setTimeout(() => {
        if (rootRef.current?.contains(document.activeElement)) rootRef.current.focus();
      }, 0);
    window.addEventListener("blur", refocus);
    return () => window.removeEventListener("blur", refocus);
  }, []);

  const onKey = (e: KeyboardEvent) => {
    if (pip || e.ctrlKey || e.metaKey || e.altKey) return;
    const actions: Record<string, () => void> = {
      Escape: () => (captionMenu ? setCaptionMenu(false) : fullscreen ? changeFullscreen(false) : closeMediaViewer()),
      " ": () => engine.current?.toggle(),
      f: () => changeFullscreen(!fullscreen),
      m: toggleMute,
      c: toggleCaption,
      ArrowLeft: () => seek(state.currentTime - 5),
      ArrowRight: () => seek(state.currentTime + 5),
      ArrowUp: () => changeVolume(Math.min(1, volume + 0.1)),
      ArrowDown: () => changeVolume(Math.max(0, volume - 0.1)),
    };
    const action = actions[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    // Space on a focused button presses that button.
    if (!action || (e.key === " " && e.target instanceof HTMLButtonElement)) return;
    e.preventDefault();
    e.stopPropagation();
    action();
  };
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKeyRef.current(e);
    window.addEventListener("keydown", handler, { capture: true });
    return () => window.removeEventListener("keydown", handler, { capture: true });
  }, []);

  const canIdle = state.playing && state.pointer && !captionMenu;
  const wake = () => {
    setIdle(false);
    window.clearTimeout(hideTimer.current);
    if (canIdle) hideTimer.current = window.setTimeout(() => setIdle(true), 2000);
  };
  useEffect(() => {
    wake();
    return () => window.clearTimeout(hideTimer.current);
  }, [canIdle]);

  const known = Number.isFinite(state.duration) && state.duration > 0;
  const started = state.currentTime > 0 || (state.playing && !state.loading);
  const stage = { engine, volume, onState };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(media.pageUrl!);
      toast.success("Havola nusxalandi");
    } catch {
      toast.error("Havolani nusxalab bo'lmadi");
    }
  };

  const save = async () => {
    if (media.kind !== "video") return;
    try {
      const path = await SaveFileFromURL(media.src, media.fileName || "video.mp4");
      if (!path) throw new Error("not saved");
      toast.success("Video yuklab olindi");
    } catch {
      toast.error("Videoni yuklab bo'lmadi");
    }
  };

  return (
    <div
      ref={rootRef}
      className={`mv${fullscreen ? " fullscreen" : ""}${idle ? " idle" : ""}${pip ? " pip" : ""}`}
      role="dialog"
      aria-label={media.title || "Video"}
      tabIndex={-1}
      onPointerMove={wake}
      onPointerDown={wake}
    >
      <div
        className="mv-stage"
        onClick={(e) => {
          if (e.target === e.currentTarget) closeMediaViewer();
        }}
      >
        <div className="mv-frame" style={{ "--ratio": state.ratio } as CSSProperties}>
          {media.kind === "video" ? (
            <VideoStage
              media={media}
              {...stage}
              onPip={(active) => {
                setPip(active);
                if (active && fullscreen) changeFullscreen(false);
              }}
            />
          ) : (
            <YouTubeStage media={media} {...stage} />
          )}
          {!started && media.poster && !state.native && (
            <img className="mv-poster" src={media.poster} alt="" />
          )}
          {state.error ? (
            <div className="mv-error">
              <span>{state.error}</span>
              <button
                type="button"
                className="mp-text-btn"
                onClick={media.pageUrl ? () => OpenMiniBrowser(media.pageUrl!) : save}
              >
                {media.pageUrl ? "Brauzerda ochish" : "Yuklab olish"}
              </button>
            </div>
          ) : state.native ? null : state.loading ? (
            <div className="mv-center">
              <span className="mv-spinner" role="status" aria-label="Yuklanmoqda" />
            </div>
          ) : !state.playing ? (
            <div className="mv-center">
              <span className="mp-play-circle">
                <PlayIcon playing={false} size={26} />
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        className="mp-btn mv-close"
        onClick={closeMediaViewer}
        aria-label="Yopish"
        title="Yopish (Esc)"
      >
        <CloseCircle size={24} variant="Linear" color="currentColor" />
      </button>

      <div className="mv-info">
        {media.title && <strong>{media.title}</strong>}
        {media.caption && <span>{media.caption}</span>}
      </div>

      {!state.native && !state.error && (
        <div className="mv-panel">
          <div className="mv-row">
            <div className="mv-side">
              <button
                type="button"
                className="mp-btn"
                onClick={toggleMute}
                aria-label={volume > 0 ? "Ovozni o'chirish" : "Ovozni yoqish"}
              >
                {volume > 0 ? (
                  <VolumeHigh size={19} variant="Linear" color="currentColor" />
                ) : (
                  <VolumeCross size={19} variant="Linear" color="currentColor" />
                )}
              </button>
              <RangeBar
                className="mp-volume"
                label="Ovoz balandligi"
                value={volume}
                onChange={changeVolume}
              />
            </div>
            <button
              type="button"
              className="mp-btn mv-play"
              onClick={() => engine.current?.toggle()}
              aria-label={state.playing ? "To'xtatish" : "Ijro etish"}
            >
              <PlayIcon playing={state.playing} size={26} />
            </button>
            <div className="mv-side end">
              {state.captions.length > 0 && (
                <div className="mv-cc" ref={captionRef}>
                  <button
                    type="button"
                    className={`mp-btn${captionOn ? " on" : ""}`}
                    onClick={() =>
                      state.captions.length > 1 ? setCaptionMenu(!captionMenu) : toggleCaption()
                    }
                    aria-label="Subtitr"
                    aria-pressed={captionOn !== null}
                    title="Subtitr (C)"
                  >
                    <Subtitle size={19} variant={captionOn ? "Bold" : "Linear"} color="currentColor" />
                  </button>
                  {captionMenu && (
                    <FadeOut className="mv-cc-menu" role="menu">
                      {[null, ...state.captions].map((track, i) => {
                        const on = (track?.languageCode ?? null) === (captionCode ?? null);
                        return (
                          <button
                            key={i}
                            type="button"
                            role="menuitemradio"
                            aria-checked={on}
                            onClick={() => chooseCaption(track)}
                          >
                            <span>{track ? track.displayName : "O'chirilgan"}</span>
                            {on && <TickCircle size={16} variant="Linear" color="currentColor" />}
                          </button>
                        );
                      })}
                    </FadeOut>
                  )}
                </div>
              )}
              <button
                type="button"
                className="mp-btn mv-rate"
                title="Ijro tezligi"
                aria-label={`Ijro tezligi ${rate}`}
                onClick={() => {
                  const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
                  setRate(next);
                  engine.current?.rate(next);
                }}
              >
                {rate}×
              </button>
              {media.kind === "video" && document.pictureInPictureEnabled && (
                <button
                  type="button"
                  className="mp-btn"
                  onClick={() => engine.current?.pip?.()}
                  aria-label="Alohida oynachada"
                  title="Alohida oynachada"
                >
                  <svg
                    width="19"
                    height="19"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <rect x="2.75" y="4.75" width="18.5" height="14.5" rx="3" />
                    <rect x="12" y="11.5" width="6.5" height="5" rx="1" fill="currentColor" stroke="none" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                className="mp-btn"
                onClick={() => changeFullscreen(!fullscreen)}
                aria-label="To'liq ekran"
                title="To'liq ekran (F)"
              >
                <Maximize4 size={18} variant="Linear" color="currentColor" />
              </button>
            </div>
          </div>
          <div className="mv-row">
            <span className="mv-time">{formatClock(state.currentTime)}</span>
            <RangeBar
              label="Vaqtni surish"
              value={known ? state.currentTime / state.duration : 0}
              buffered={state.buffered}
              disabled={!known}
              onChange={(r) => seek(r * state.duration)}
            />
            <span className="mv-time end">
              {known ? `−${formatClock(state.duration - state.currentTime)}` : "-:--"}
            </span>
          </div>
        </div>
      )}

      <div className="mv-actions">
        {media.pageUrl ? (
          <>
            {media.kind === "youtube" && isWailsRuntime && (
              <YouTubeDownloadButton videoId={media.videoId} />
            )}
            <button
              type="button"
              className="mp-btn"
              onClick={share}
              aria-label="Havolani nusxalash"
              title="Havolani nusxalash"
            >
              <Share size={20} variant="Linear" color="currentColor" />
            </button>
            <button
              type="button"
              className="mp-btn"
              onClick={() => {
                OpenMiniBrowser(media.pageUrl!);
                closeMediaViewer();
              }}
              aria-label="Brauzerda ochish"
              title="Brauzerda ochish"
            >
              <ExportSquare size={20} variant="Linear" color="currentColor" />
            </button>
          </>
        ) : (
          <button
            type="button"
            className="mp-btn"
            onClick={save}
            aria-label="Yuklab olish"
            title="Yuklab olish"
          >
            <ReceiveSquare size={20} variant="Linear" color="currentColor" />
          </button>
        )}
      </div>
    </div>
  );
}

/** Mounted once in the app; shows whatever `openMediaViewer` was last given. */
export function MediaViewerHost() {
  const media = useViewerMedia();
  if (!media) return null;
  return <Viewer key={media.kind === "video" ? media.src : media.videoId} media={media} />;
}
