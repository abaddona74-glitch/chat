import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { MediaControls, MediaTitleRow, useFullscreen, useMediaVolume } from "./MediaControls";

const YT_ORIGIN = "https://www.youtube.com";
const PLAYING = 1;
const BUFFERING = 3;

/**
 * YouTube embed driven by our own control strip. YouTube's built-in controls
 * are sized for touch and cover most of a chat-width video, so they are only
 * used as a fallback when the embed never answers our messages.
 */
export function YouTubePlayer({
  videoId,
  shorts,
  title,
  actions,
}: {
  videoId: string;
  shorts: boolean;
  title?: string | null;
  actions?: ReactNode;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const connectedRef = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const [native, setNative] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useMediaVolume();
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const [isFullscreen, toggleFullscreen] = useFullscreen(containerRef);

  const post = useCallback((message: object) => {
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify(message), YT_ORIGIN);
  }, []);
  const command = useCallback(
    (func: string, ...args: unknown[]) => post({ event: "command", func, args }),
    [post],
  );
  const applyVolume = useCallback(
    (v: number) => {
      command(v > 0 ? "unMute" : "mute");
      command("setVolume", Math.round(v * 100));
    },
    [command],
  );

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT_ORIGIN || e.source !== iframeRef.current?.contentWindow) return;
      let data: any;
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      if (!connectedRef.current) {
        connectedRef.current = true;
        applyVolume(volumeRef.current);
      }
      const info = data?.info;
      if (!info || typeof info !== "object") return;
      if (typeof info.currentTime === "number") setCurrentTime(info.currentTime);
      if (typeof info.duration === "number" && info.duration > 0) setDuration(info.duration);
      if (typeof info.playerState === "number")
        setPlaying(info.playerState === PLAYING || info.playerState === BUFFERING);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [applyVolume]);

  // The embed only reports its state after it has been asked to.
  useEffect(() => {
    if (!loaded || native) return;
    const started = Date.now();
    const hello = () => {
      if (connectedRef.current) {
        window.clearInterval(timer);
      } else if (Date.now() - started > 6000) {
        window.clearInterval(timer);
        setNative(true);
      } else {
        post({ event: "listening", id: videoId, channel: "widget" });
      }
    };
    const timer = window.setInterval(hello, 250);
    return () => window.clearInterval(timer);
  }, [loaded, native, post, videoId]);

  const params = new URLSearchParams({
    autoplay: "1",
    rel: "0",
    playsinline: "1",
    enablejsapi: "1",
    controls: native ? "1" : "0",
    iv_load_policy: "3",
  });
  if (shorts) {
    params.set("loop", "1");
    params.set("playlist", videoId);
  }

  return (
    <div
      ref={containerRef}
      className={`yt-player${shorts ? " shorts" : ""}${isFullscreen ? " fullscreen" : ""}`}
    >
      <div className="yt-frame">
        <iframe
          ref={iframeRef}
          src={`${YT_ORIGIN}/embed/${videoId}?${params}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          title={title || "YouTube video"}
          onLoad={() => setLoaded(true)}
        />
      </div>
      <div className="mp-bar">
        <MediaTitleRow title={title}>{actions}</MediaTitleRow>
        {!native && (
          <MediaControls
            playing={playing}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            onToggle={() => command(playing ? "pauseVideo" : "playVideo")}
            onSeek={(s) => {
              command("seekTo", s, true);
              setCurrentTime(s);
            }}
            onVolume={(v) => {
              setVolume(v);
              applyVolume(v);
            }}
            onFullscreen={toggleFullscreen}
          />
        )}
      </div>
    </div>
  );
}
