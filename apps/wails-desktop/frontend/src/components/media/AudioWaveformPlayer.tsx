import { useRef, useState, useEffect } from "react";
import { PlayIcon, formatClock } from "./MediaControls";
import {
  useMusicPlaybackState,
  useVoiceSpeed,
  sendMusicCommand,
} from "./MusicMessagePlayer";

/** Voice message player with waveform visualisation — uses global audio engine */
export function AudioWaveformPlayer({
  src,
  durationSec,
  isMine,
  messageId,
  voiceQueue,
}: {
  src: string;
  durationSec?: number | null;
  isMine?: boolean;
  messageId: string;
  voiceQueue?: { id: string; src: string; durationSec?: number | null }[];
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [waveformData, setWaveformData] = useState<number[]>([]);
  const playback = useMusicPlaybackState();

  const isActiveTrack = playback.track?.src === src;
  const isPlaying = isActiveTrack && playback.isPlaying;
  const progress = isActiveTrack ? playback.progress : 0;
  const currentTime = isActiveTrack ? playback.currentTime : 0;

  // Decode audio and generate waveform data once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await fetch(src);
        const buffer = await resp.arrayBuffer();
        const ctx = new AudioContext();
        const decoded = await ctx.decodeAudioData(buffer);
        const raw = decoded.getChannelData(0);
        const bars = 48;
        const step = Math.floor(raw.length / bars);
        const peaks: number[] = [];
        for (let i = 0; i < bars; i++) {
          let max = 0;
          for (let j = 0; j < step; j++) {
            const abs = Math.abs(raw[i * step + j]);
            if (abs > max) max = abs;
          }
          peaks.push(max);
        }
        const peakMax = Math.max(...peaks, 0.01);
        if (!cancelled) setWaveformData(peaks.map((p) => p / peakMax));
        ctx.close();
      } catch {
        if (!cancelled)
          setWaveformData(
            Array.from({ length: 48 }, () => 0.2 + Math.random() * 0.6),
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  // The canvas has no size while its chat is hidden (phones), so redraw when it gets one
  const [canvasWidth, setCanvasWidth] = useState(0);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => setCanvasWidth(canvas.clientWidth));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Draw waveform on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || waveformData.length === 0 || canvasWidth === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvasWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const barW = Math.max(2, w / waveformData.length - 1.5);
    const gap =
      (w - barW * waveformData.length) / (waveformData.length - 1 || 1);
    const progressBars = Math.floor(progress * waveformData.length);

    const style = getComputedStyle(canvas);
    const accent = style.getPropertyValue("--accent").trim();
    const playedColor = isMine || !accent ? style.color : accent;

    for (let i = 0; i < waveformData.length; i++) {
      const barH = Math.max(3, waveformData[i] * (h - 4));
      const x = i * (barW + gap);
      const y = (h - barH) / 2;
      const played = i < progressBars;
      ctx.fillStyle = played ? playedColor : style.color;
      ctx.globalAlpha = played ? 1 : 0.38;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, 1.5);
      ctx.fill();
    }
  }, [waveformData, progress, isMine, canvasWidth]);

  const playbackSpeed = useVoiceSpeed();

  const togglePlay = () => {
    const queueIndex =
      voiceQueue?.findIndex((item) => item.id === messageId) ?? -1;
    sendMusicCommand({
      type: "toggle",
      track: {
        src,
        fileName: "voice",
        artist: "",
        title: "Ovozli xabar",
        isVoice: true,
        durationHintSec: durationSec ?? undefined,
        voiceQueue:
          queueIndex >= 0 && voiceQueue
            ? { items: voiceQueue, index: queueIndex }
            : undefined,
      },
    });
  };

  const toggleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextSpeed = playbackSpeed === 1 ? 1.5 : playbackSpeed === 1.5 ? 2 : 1;
    sendMusicCommand({ type: "setSpeed", speed: nextSpeed });
  };

  const dur = durationSec ?? 0;

  return (
    <div className={`voice-waveform-player${isMine ? " mine" : ""}`}>
      <button
        type="button"
        className="mp-round"
        onClick={togglePlay}
        aria-label={isPlaying ? "To'xtatish" : "Ijro etish"}
      >
        <PlayIcon playing={isPlaying} />
      </button>
      <canvas
        ref={canvasRef}
        className={`wave-canvas${isActiveTrack ? " seekable" : ""}`}
        onClick={(e) => {
          if (!isActiveTrack) return;
          const rect = e.currentTarget.getBoundingClientRect();
          sendMusicCommand({
            type: "seek",
            ratio: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
          });
        }}
      />
      <span className="wave-time">
        {formatClock(isActiveTrack ? currentTime : dur)}
      </span>
      <button
        type="button"
        className="wave-speed-btn"
        onClick={toggleSpeed}
        title="Ovoz tezligi (1x / 1.5x / 2x)"
      >
        {playbackSpeed}x
      </button>
    </div>
  );
}
