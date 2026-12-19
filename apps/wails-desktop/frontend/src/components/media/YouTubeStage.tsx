import { useEffect, useRef, useState } from "react";
import type { StageProps } from "./MediaViewer";
import type { ViewerMedia } from "./mediaViewerStore";

const YT_ORIGIN = "https://www.youtube.com";
const UNSTARTED = -1;
const PLAYING = 1;
const BUFFERING = 3;

/**
 * YouTube embed driven by the viewer's own controls. YouTube's built-in ones
 * are only a fallback for when the embed never answers our messages.
 */
export function YouTubeStage({
  media,
  engine,
  volume,
  onState,
}: StageProps<Extract<ViewerMedia, { kind: "youtube" }>>) {
  const { videoId, shorts } = media;
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const connected = useRef(false);
  const playerState = useRef(UNSTARTED);
  const [loaded, setLoaded] = useState(false);
  const [native, setNative] = useState(false);

  const post = (message: object) =>
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify(message), YT_ORIGIN);

  useEffect(() => {
    let unstartedTimer = 0;
    const command = (func: string, ...args: unknown[]) => post({ event: "command", func, args });
    const applyVolume = (v: number) => {
      command(v > 0 ? "unMute" : "mute");
      command("setVolume", Math.round(v * 100));
    };
    const isPlaying = () =>
      playerState.current === PLAYING || playerState.current === BUFFERING;
    engine.current = {
      toggle: () => command(isPlaying() ? "pauseVideo" : "playVideo"),
      seek: (s) => command("seekTo", s, true),
      volume: applyVolume,
      rate: (r) => command("setPlaybackRate", r),
    };

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT_ORIGIN || e.source !== iframeRef.current?.contentWindow) return;
      let data: any;
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      if (!connected.current) {
        connected.current = true;
        applyVolume(volume);
        // Autoplay was refused: offer the play button instead of spinning.
        unstartedTimer = window.setTimeout(() => {
          if (playerState.current === UNSTARTED) onState({ loading: false });
        }, 3000);
      }
      if (data?.event === "onError") {
        onState({ loading: false, error: "Bu videoni YouTube ilova ichida ko'rsatmayapti" });
        return;
      }
      const info = data?.info;
      if (!info || typeof info !== "object") return;
      if (typeof info.currentTime === "number") onState({ currentTime: info.currentTime });
      if (typeof info.duration === "number" && info.duration > 0) {
        onState({ duration: info.duration });
      }
      if (typeof info.playerState === "number") {
        playerState.current = info.playerState;
        onState({ playing: isPlaying() });
        if (info.playerState !== UNSTARTED) {
          onState({ loading: info.playerState === BUFFERING });
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.clearTimeout(unstartedTimer);
      window.removeEventListener("message", onMessage);
      engine.current = null;
    };
  }, []);

  // The embed only reports its state after it has been asked to.
  useEffect(() => {
    if (!loaded || native) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (connected.current) {
        window.clearInterval(timer);
      } else if (Date.now() - started > 6000) {
        window.clearInterval(timer);
        setNative(true);
        onState({ native: true });
      } else {
        post({ event: "listening", id: videoId, channel: "widget" });
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [loaded, native, videoId]);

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
    <iframe
      ref={iframeRef}
      src={`${YT_ORIGIN}/embed/${videoId}?${params}`}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowFullScreen
      title={media.title || "YouTube videosi"}
      onLoad={() => setLoaded(true)}
    />
  );
}
