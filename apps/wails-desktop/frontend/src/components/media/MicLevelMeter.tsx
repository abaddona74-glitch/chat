import { useEffect, useRef } from "react";

const BAR_COUNT = 16;

/**
 * Live mic level bars. Reads from whatever stream `getStream` returns
 * (mic test or active call) and shows idle bars when there is none,
 * so opening the panel never opens the microphone by itself.
 */
export function MicLevelMeter({ getStream }: { getStream: () => MediaStream | null }) {
  const barsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const getStreamRef = useRef(getStream);
  getStreamRef.current = getStream;

  useEffect(() => {
    let ctx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let current: MediaStream | null = null;
    let raf = 0;
    let data: Uint8Array<ArrayBuffer> | null = null;
    let level = 0;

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
        analyser.smoothingTimeConstant = 0.4;
        source.connect(analyser);
        data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
        current = stream;
      } catch {
        detach();
      }
    };

    const paint = (lit: number) => {
      const bars = barsRef.current;
      for (let i = 0; i < bars.length; i++) {
        const el = bars[i];
        if (!el) continue;
        const on = i < lit;
        el.className = on
          ? `mic-meter-bar on ${i >= BAR_COUNT - 2 ? "hot" : i >= BAR_COUNT - 5 ? "warm" : ""}`
          : "mic-meter-bar";
      }
    };

    let lastCheck = 0;
    const tick = (t: number) => {
      if (t - lastCheck > 300) {
        lastCheck = t;
        const s = getStreamRef.current();
        const live = s && s.getAudioTracks().some((tr) => tr.readyState === "live");
        if (live && s !== current) attach(s!);
        else if (!live && current) detach();
      }
      if (analyser && data) {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        // ~ -60 dB .. 0 dB mapped to 0..1
        const db = 20 * Math.log10(rms + 1e-6);
        const norm = Math.min(1, Math.max(0, (db + 60) / 60));
        level = norm > level ? norm : level * 0.85 + norm * 0.15;
        paint(Math.round(level * BAR_COUNT));
      } else if (level !== 0) {
        level = 0;
        paint(0);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      detach();
      ctx?.close().catch(() => { });
    };
  }, []);

  return (
    <div className="mic-meter" aria-hidden="true">
      {Array.from({ length: BAR_COUNT }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            barsRef.current[i] = el;
          }}
          className="mic-meter-bar"
        />
      ))}
    </div>
  );
}
