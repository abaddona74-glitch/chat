import { MutableRefObject, useState, useRef, useCallback } from "react";
import toast from "react-hot-toast";
import { CallStatus } from "../types";

type CallRecordingOptions = {
  callStatusRef: MutableRefObject<CallStatus>;
  localCallStreamRef: MutableRefObject<MediaStream | null>;
  remoteAudioRef: MutableRefObject<HTMLAudioElement | null>;
  groupParticipantAudiosRef: MutableRefObject<Map<string, HTMLAudioElement>>;
};

/** Records both sides of the current call into one file. */
export function useCallRecording({
  callStatusRef,
  localCallStreamRef,
  remoteAudioRef,
  groupParticipantAudiosRef,
}: CallRecordingOptions) {
  // ── CALL RECORDING STATE & REFS ──
  const [isRecordingCall, setIsRecordingCall] = useState(false);
  const [callRecordDurationSec, setCallRecordDurationSec] = useState(0);
  const callRecorderRef = useRef<MediaRecorder | null>(null);
  const callRecordAudioCtxRef = useRef<AudioContext | null>(null);
  const callRecordStartedAtRef = useRef<number>(0);
  const callRecordTimerRef = useRef<number | null>(null);
  const isRecordingCallRef = useRef<boolean>(false);
  isRecordingCallRef.current = isRecordingCall;

  const stopCallRecording = useCallback(() => {
    if (callRecordTimerRef.current) {
      clearInterval(callRecordTimerRef.current);
      callRecordTimerRef.current = null;
    }
    if (callRecorderRef.current && callRecorderRef.current.state !== "inactive") {
      try {
        callRecorderRef.current.stop();
      } catch (err) {
        console.warn("Error stopping call recorder:", err);
      }
    }
    callRecorderRef.current = null;
    if (callRecordAudioCtxRef.current) {
      callRecordAudioCtxRef.current.close().catch(() => { });
      callRecordAudioCtxRef.current = null;
    }
    setIsRecordingCall(false);
    setCallRecordDurationSec(0);
  }, []);

  const startCallRecording = useCallback(() => {
    if (callStatusRef.current !== "in-call") {
      toast.error("Qo'ng'iroq faol emas!");
      return;
    }
    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      const actx = new AudioCtxClass({ sampleRate: 48000 });
      const dest = actx.createMediaStreamDestination();
      let connectedSourceCount = 0;

      // 1. Connect local microphone
      if (localCallStreamRef.current && localCallStreamRef.current.getAudioTracks().length > 0) {
        try {
          const micSource = actx.createMediaStreamSource(localCallStreamRef.current);
          micSource.connect(dest);
          connectedSourceCount++;
        } catch (e) {
          console.warn("Could not connect local mic to recorder:", e);
        }
      }

      // 2. Connect direct remote audio
      if (remoteAudioRef.current?.srcObject instanceof MediaStream) {
        const stream = remoteAudioRef.current.srcObject;
        if (stream.getAudioTracks().length > 0) {
          try {
            const remoteSource = actx.createMediaStreamSource(stream);
            remoteSource.connect(dest);
            connectedSourceCount++;
          } catch (e) {
            console.warn("Could not connect remote audio to recorder:", e);
          }
        }
      }

      // 3. Connect group call participant audios
      groupParticipantAudiosRef.current.forEach((audioEl) => {
        if (audioEl.srcObject instanceof MediaStream && audioEl.srcObject.getAudioTracks().length > 0) {
          try {
            const partSource = actx.createMediaStreamSource(audioEl.srcObject);
            partSource.connect(dest);
            connectedSourceCount++;
          } catch (e) {
            console.warn("Could not connect participant audio to recorder:", e);
          }
        }
      });

      if (connectedSourceCount === 0 || dest.stream.getAudioTracks().length === 0) {
        toast.error("Yozib olish uchun audio oqimi topilmadi!");
        actx.close().catch(() => { });
        return;
      }

      let mimeType = "audio/webm;codecs=opus";
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = "audio/webm";
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = "";
        }
      }

      const recorder = new MediaRecorder(dest.stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      recorder.onstop = () => {
        if (chunks.length > 0) {
          const recordedBlob = new Blob(chunks, { type: mimeType || "audio/webm" });
          const now = new Date();
          const pad = (n: number) => String(n).padStart(2, "0");
          const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
          const filename = `call_record_${dateStr}.webm`;

          const url = URL.createObjectURL(recordedBlob);
          const a = document.createElement("a");
          a.style.display = "none";
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          }, 1500);
          toast.success(`Qo'ng'iroq yozuvi yuklab olindi: ${filename} 🎙️`);
        }
      };

      recorder.start(1000);
      callRecorderRef.current = recorder;
      callRecordAudioCtxRef.current = actx;
      callRecordStartedAtRef.current = Date.now();
      setIsRecordingCall(true);
      setCallRecordDurationSec(0);

      if (callRecordTimerRef.current) clearInterval(callRecordTimerRef.current);
      callRecordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - callRecordStartedAtRef.current) / 1000);
        setCallRecordDurationSec(elapsed);
      }, 1000);

      toast("Qo'ng'iroq yozilmoqda... ⏺️");
    } catch (err: any) {
      console.error("Failed to start call recording:", err);
      toast.error(`Yozib olishda xatolik: ${err?.message || "Noma'lum"}`);
    }
  }, []);

  const toggleCallRecording = useCallback(() => {
    if (isRecordingCallRef.current) {
      stopCallRecording();
    } else {
      startCallRecording();
    }
  }, [startCallRecording, stopCallRecording]);

  return {
    isRecordingCall,
    setIsRecordingCall,
    callRecordDurationSec,
    setCallRecordDurationSec,
    callRecorderRef,
    callRecordAudioCtxRef,
    callRecordTimerRef,
    toggleCallRecording,
  };
}
