import { useEffect, useRef } from "react";
import { Microphone2, MicrophoneSlash } from "iconsax-react";
import { isWindowAway } from "../../lib/windowAway";

const BARS = 5;
// Bars nearer the middle swing more, so the wave looks like a voice, not a meter.
const BAR_WEIGHT = [0.55, 0.8, 1, 0.8, 0.55];

/**
 * Shows which microphone the call audio comes from, plus a live wave that
 * moves only while the outgoing (post-filter) stream actually carries sound.
 */
export function MicSendIndicator({
  getStream,
  muted,
  deviceLabel,
  compact = false,
}: {
  getStream: () => MediaStream | null;
  muted: boolean;
  deviceLabel: string;
  compact?: boolean;
}) {
  const barsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const getStreamRef = useRef(getStream);
  getStreamRef.current = getStream;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    let ctx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let current: MediaStream | null = null;
    let data: Uint8Array<ArrayBuffer> | null = null;
    let timer = 0;
    let level = 0;
    let lastCheck = 0;
    let phase = 0;
    let resting = false;

    const detach = () => {
      try {
        source?.disconnect();
      } catch { }
      source = null;
      analyser = null;
      current = null;
    };

    const attach = (stream: MediaStream) => {
      detach();
      try {
        if (!ctx) ctx = new AudioContext();
        if (ctx.state === "suspended") void ctx.resume();
        source = ctx.createMediaStreamSource(stream);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.3;
        source.connect(analyser);
        data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
        current = stream;
      } catch {
        detach();
      }
    };

    const tick = () => {
      const t = performance.now();
      if (t - lastCheck > 400) {
        lastCheck = t;
        const s = getStreamRef.current();
        const live = s && s.getAudioTracks().some((tr) => tr.readyState === "live");
        if (live && s !== current) attach(s!);
        else if (!live && current) detach();
      }

      let norm = 0;
      if (analyser && data) {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const db = 20 * Math.log10(Math.sqrt(sum / data.length) + 1e-6);
        // ~ -55 dB (room tone after the noise gate) .. -10 dB (loud voice)
        norm = Math.min(1, Math.max(0, (db + 55) / 45));
      }
      level = norm > level ? level * 0.35 + norm * 0.65 : level * 0.75 + norm * 0.25;
      phase += 0.6;

      const speaking = !mutedRef.current && level > 0.12;
      wrapRef.current?.classList.toggle("speaking", speaking);
      // The colour still tells whether the voice goes out; the wave rests until someone looks.
      const still = isWindowAway();
      if (still && resting) return;
      resting = still;
      const bars = barsRef.current;
      for (let i = 0; i < BARS; i++) {
        const el = bars[i];
        if (!el) continue;
        const wobble = 0.75 + 0.25 * Math.sin(phase + i * 1.3);
        const h = speaking && !still ? 0.18 + 0.82 * level * BAR_WEIGHT[i] * wobble : 0.18;
        el.style.transform = `scaleY(${Math.min(1, h).toFixed(3)})`;
      }
    };
    // A timer rather than rAF: the wave must keep its state honest even when
    // the window is throttled; 50 ms is smooth enough for a 5-bar wave.
    timer = window.setInterval(tick, 50);

    return () => {
      window.clearInterval(timer);
      detach();
      ctx?.close().catch(() => { });
    };
  }, []);

  const title = muted
    ? `Mikrofon o'chirilgan — ovozingiz ketmayapti (${deviceLabel})`
    : `Ovozingiz shu mikrofondan ketyapti: ${deviceLabel}`;

  return (
    <span
      ref={wrapRef}
      className={`mic-send${muted ? " muted" : ""}${compact ? " compact" : ""}`}
      title={title}
    >
      {muted ? (
        <MicrophoneSlash size={14} variant="Linear" color="currentColor" />
      ) : (
        <Microphone2 size={14} variant="Linear" color="currentColor" />
      )}
      <span className="mic-send-wave" aria-hidden="true">
        {Array.from({ length: BARS }, (_, i) => (
          <span
            key={i}
            ref={(el) => {
              barsRef.current[i] = el;
            }}
          />
        ))}
      </span>
      {!compact && <span className="mic-send-label">{deviceLabel}</span>}
    </span>
  );
}
