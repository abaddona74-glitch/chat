import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Microphone2, Play, Stop, Trash } from "iconsax-react";
import type { GreetingRecording } from "../../lib/greetingRecording";

const MAX_SECONDS = 120;
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

type GreetingRecorderProps = {
  recording: GreetingRecording | null;
  onChange: (recording: GreetingRecording | null) => void;
  onBusy: (busy: boolean) => void;
  micDeviceId?: string;
};

/** Records the greeting on the spot, plays it back, records it again or deletes it. */
export function GreetingRecorder({ recording, onChange, onBusy, micDeviceId }: GreetingRecorderProps) {
  const [seconds, setSeconds] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const stopRef = useRef<(keep: boolean) => void>(() => {});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const aliveRef = useRef(true);

  const stopPlaying = () => {
    const audio = audioRef.current;
    audioRef.current = null;
    if (audio) {
      audio.pause();
      URL.revokeObjectURL(audio.src);
    }
    if (aliveRef.current) setPlaying(false);
  };

  // Closing the window must not leave the microphone on.
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stopRef.current(false);
      stopPlaying();
    };
  }, []);

  const start = async () => {
    stopPlaying();
    onBusy(true);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(micDeviceId && micDeviceId !== "default" && { deviceId: { ideal: micDeviceId } }),
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      onBusy(false);
      toast.error("Mikrofonga ulanib bo'lmadi");
      return;
    }
    if (!aliveRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    const elapsed = () => (Date.now() - startedAt) / 1000;
    const timer = window.setInterval(() => {
      setSeconds(elapsed());
      if (elapsed() >= MAX_SECONDS) stopRef.current(true);
    }, 250);
    stopRef.current = (keep) => {
      stopRef.current = () => {};
      window.clearInterval(timer);
      const length = elapsed();
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (!aliveRef.current) return;
        setSeconds(null);
        onBusy(false);
        if (!keep) return;
        if (length < 1) toast.error("Yozuv juda qisqa");
        else onChange({ blob: new Blob(chunks, { type: recorder.mimeType }), seconds: length });
      };
      recorder.stop();
    };
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.start();
    setSeconds(0);
  };

  const togglePlay = () => {
    if (playing || !recording) return stopPlaying();
    const audio = new Audio(URL.createObjectURL(recording.blob));
    audioRef.current = audio;
    audio.onended = stopPlaying;
    setPlaying(true);
    audio.play().catch(() => {
      if (audioRef.current !== audio) return;
      stopPlaying();
      toast.error("Yozuvni ijro etib bo'lmadi");
    });
  };

  if (seconds !== null) {
    return (
      <div className="aa-rec">
        <span className="aa-rec-dot" />
        <span className="aa-voice-name">Yozilmoqda {time(seconds)}</span>
        <button type="button" className="aa-play playing" onClick={() => stopRef.current(true)}>
          <Stop size="14" variant="Linear" color="currentColor" />
          <span>Tugatish</span>
        </button>
      </div>
    );
  }
  if (!recording) {
    return (
      <button type="button" className="aa-rec empty" onClick={() => void start()}>
        <Microphone2 size="18" variant="Linear" color="currentColor" />
        <span>Gapirib yozib olish</span>
      </button>
    );
  }
  return (
    <div className="aa-rec">
      <button type="button" className={`aa-play${playing ? " playing" : ""}`} onClick={togglePlay}>
        {playing ? (
          <Stop size="14" variant="Linear" color="currentColor" />
        ) : (
          <Play size="14" variant="Linear" color="currentColor" />
        )}
        <span>{playing ? "To'xtatish" : "Eshitish"}</span>
      </button>
      <span className="aa-voice-name">{time(recording.seconds)}</span>
      <button type="button" className="aa-play" onClick={() => void start()}>
        <Microphone2 size="14" variant="Linear" color="currentColor" />
        <span>Qayta yozish</span>
      </button>
      <button
        type="button"
        className="aa-icon-btn small"
        title="Yozuvni o'chirish"
        aria-label="Yozuvni o'chirish"
        onClick={() => {
          stopPlaying();
          onChange(null);
        }}
      >
        <Trash size="16" variant="Linear" color="currentColor" />
      </button>
    </div>
  );
}
