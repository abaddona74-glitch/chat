import { useEffect, useRef, useState } from "react";
import type { StageProps } from "./MediaViewer";
import type { ViewerMedia } from "./mediaViewerStore";

const YT_ORIGIN = "https://www.youtube.com";
const UNSTARTED = -1;
const PLAYING = 1;
const BUFFERING = 3;
/** YouTube's own title, logo and buttons stay this long after playing starts or a seek. */
const YT_OVERLAY_MS = 4500;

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
  const [captionsOn, setCaptionsOn] = useState(false);
  // YouTube's overlay is off the screen, so the frame needs no cropping.
  const [settled, setSettled] = useState(false);
  // Keeps the pointer away from the embed, whose overlay appears on hover. Off while the
  // clock stands still, as it does during an advert, so its "Skip" button can be pressed.
  const [shield, setShield] = useState(false);

  useEffect(() => onState({ pointer: shield }), [shield]);

  const post = (message: object) =>
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify(message), YT_ORIGIN);

  useEffect(() => {
    let unstartedTimer = 0;
    let captionsAsked = false;
    let captionsKey = "";
    let settleTimer = 0;
    let clockTimer = 0;
    let lastTime = -1;
    const overlayShown = () => {
      window.clearTimeout(settleTimer);
      setSettled(false);
      settleTimer = window.setTimeout(
        () => setSettled(playerState.current === PLAYING),
        YT_OVERLAY_MS,
      );
    };
    const command = (func: string, ...args: unknown[]) => post({ event: "command", func, args });
    const applyVolume = (v: number) => {
      command(v > 0 ? "unMute" : "mute");
      command("setVolume", Math.round(v * 100));
    };
    const isPlaying = () =>
      playerState.current === PLAYING || playerState.current === BUFFERING;
    engine.current = {
      toggle: () => command(isPlaying() ? "pauseVideo" : "playVideo"),
      seek: (s) => {
        overlayShown();
        command("seekTo", s, true);
      },
      volume: applyVolume,
      rate: (r) => command("setPlaybackRate", r),
      caption: (track) => {
        setCaptionsOn(track !== null);
        command("setOption", "captions", "track", track ? { languageCode: track.languageCode } : {});
      },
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
      if (data.event === "apiInfoDelivery") {
        const tracks: any[] = info.captions?.tracklist ?? [];
        // Reported again after every change, so only a different list counts.
        const key = tracks.map((t) => t.languageCode).join();
        if (key !== captionsKey) {
          captionsKey = key;
          onState({
            captions: tracks.map((t) => ({
              languageCode: t.languageCode,
              displayName: t.displayName || t.languageName || t.languageCode,
            })),
          });
        }
        return;
      }
      if (typeof info.currentTime === "number") {
        onState({ currentTime: info.currentTime });
        if (info.currentTime > 0 && info.currentTime !== lastTime) {
          lastTime = info.currentTime;
          setShield(true);
          window.clearTimeout(clockTimer);
          clockTimer = window.setTimeout(() => {
            if (playerState.current === PLAYING) setShield(false);
          }, 2500);
        }
      }
      if (typeof info.duration === "number" && info.duration > 0) {
        onState({ duration: info.duration });
      }
      if (typeof info.videoLoadedFraction === "number") {
        onState({ buffered: info.videoLoadedFraction });
      }
      if (typeof info.playerState === "number") {
        if (info.playerState !== playerState.current) overlayShown();
        playerState.current = info.playerState;
        onState({ playing: isPlaying() });
        // The subtitle list is only sent once its module is loaded.
        if (info.playerState === PLAYING && !captionsAsked) {
          captionsAsked = true;
          command("loadModule", "captions");
        }
        if (info.playerState !== UNSTARTED) {
          onState({ loading: info.playerState === BUFFERING });
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.clearTimeout(unstartedTimer);
      window.clearTimeout(settleTimer);
      window.clearTimeout(clockTimer);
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
    <>
      <iframe
        className={native || (captionsOn && settled) ? undefined : "mv-crop"}
        ref={iframeRef}
        src={`${YT_ORIGIN}/embed/${videoId}?${params}`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
        title={media.title || "YouTube videosi"}
        onLoad={() => setLoaded(true)}
      />
      {shield && !native && (
        <div className="mv-shield" onClick={() => engine.current?.toggle()} />
      )}
    </>
  );
}
