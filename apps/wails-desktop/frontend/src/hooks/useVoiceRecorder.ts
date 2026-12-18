import { MutableRefObject, Dispatch, SetStateAction, useState, useRef, useCallback, useEffect } from "react";
import toast from "react-hot-toast";
import { MicFilters, micConstraints } from "../lib/micFilters";
import { MessageType } from "../types";

type VoiceRecorderOptions = {
  noiseReductionRef: MutableRefObject<boolean>;
  micFiltersRef: MutableRefObject<MicFilters>;
  selectedAudioInput: string;
  applyRNNoiseFilter: (rawStream: MediaStream) => Promise<MediaStream>;
  sendVoiceBlobRef: MutableRefObject<((blob: Blob, duration: number) => Promise<void>) | null>;
  setMessageType: Dispatch<SetStateAction<MessageType>>;
};

/** Voice message recording. */
export function useVoiceRecorder({
  noiseReductionRef,
  micFiltersRef,
  selectedAudioInput,
  applyRNNoiseFilter,
  sendVoiceBlobRef,
  setMessageType,
}: VoiceRecorderOptions) {
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingDurationSec, setRecordingDurationSec] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceDurationSec, setVoiceDurationSec] = useState<number | null>(null);
  const [recordingWaveform, setRecordingWaveform] = useState<number[]>([]);

  const shouldSendVoiceOnStopRef = useRef(false);
  const recordMouseDownTimeRef = useRef(0);
  const isHoldRecordingRef = useRef(false);
  const isRecordingVoiceRef = useRef(false);
  isRecordingVoiceRef.current = isRecordingVoice;
  const recordTimerIntervalRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordStartedAtRef = useRef<number>(0);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const waveformAnimRef = useRef<number>(0);

  const startVoiceRecording = async () => {
    if (isRecordingVoiceRef.current) return;
    try {
      const audioConstraints = micConstraints(
        noiseReductionRef.current,
        micFiltersRef.current,
        selectedAudioInput,
      );
      let stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
      });
      stream = await applyRNNoiseFilter(stream);
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });

      // Setup AnalyserNode for live waveform
      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;
      setRecordingWaveform([]);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tickWaveform = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        // Sample 32 bars from frequency data
        const bars: number[] = [];
        const step = Math.floor(dataArray.length / 32);
        for (let i = 0; i < 32; i++) {
          bars.push(dataArray[i * step] / 255);
        }
        setRecordingWaveform(bars);
        waveformAnimRef.current = requestAnimationFrame(tickWaveform);
      };
      waveformAnimRef.current = requestAnimationFrame(tickWaveform);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        const duration = Math.max(
          1,
          Math.round((Date.now() - recordStartedAtRef.current) / 1000),
        );
        audioCtx.close();

        if (shouldSendVoiceOnStopRef.current) {
          void sendVoiceBlobRef.current?.(blob, duration);
        } else {
          setVoiceBlob(null);
          setVoiceDurationSec(null);
          setMessageType("TEXT");
        }
      };

      recordStartedAtRef.current = Date.now();
      mediaRecorderRef.current = recorder;
      mediaStreamRef.current = stream;
      recorder.start();
      setMessageType("VOICE");
      setIsRecordingVoice(true);
      setRecordingDurationSec(0);

      if (recordTimerIntervalRef.current) clearInterval(recordTimerIntervalRef.current);
      recordTimerIntervalRef.current = window.setInterval(() => {
        setRecordingDurationSec(
          Math.round((Date.now() - recordStartedAtRef.current) / 1000),
        );
      }, 250);
    } catch {
      isHoldRecordingRef.current = false;
      toast.error("Could not access microphone.");
    }
  };

  const stopVoiceRecording = useCallback((shouldSend: boolean = true) => {
    shouldSendVoiceOnStopRef.current = shouldSend;
    isHoldRecordingRef.current = false;
    if (recordTimerIntervalRef.current) {
      clearInterval(recordTimerIntervalRef.current);
      recordTimerIntervalRef.current = null;
    }
    cancelAnimationFrame(waveformAnimRef.current);
    analyserRef.current = null;
    setRecordingWaveform([]);
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    setIsRecordingVoice(false);
    setRecordingDurationSec(0);
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    stopVoiceRecording(false);
    toast("Ovozli xabar bekor qilindi", { icon: "🗑️" });
  }, [stopVoiceRecording]);

  const handleMicMouseDown = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (isRecordingVoiceRef.current) {
      stopVoiceRecording(true);
      return;
    }
    recordMouseDownTimeRef.current = Date.now();
    isHoldRecordingRef.current = true;
    void startVoiceRecording();
  };

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (!isHoldRecordingRef.current) return;
      const holdDuration = Date.now() - recordMouseDownTimeRef.current;
      isHoldRecordingRef.current = false;

      if (holdDuration >= 500) {
        // Held for >= 500ms and released: SEND immediately!
        stopVoiceRecording(true);
      } else {
        // Quick click on PC: stay in toggle mode so user can speak and click Send!
      }
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (isRecordingVoiceRef.current) {
        if (e.key === "Escape") {
          e.preventDefault();
          cancelVoiceRecording();
        } else if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          stopVoiceRecording(true);
        }
      }
    };

    window.addEventListener("mouseup", handleGlobalMouseUp);
    window.addEventListener("touchend", handleGlobalMouseUp);
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => {
      window.removeEventListener("mouseup", handleGlobalMouseUp);
      window.removeEventListener("touchend", handleGlobalMouseUp);
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, [cancelVoiceRecording, stopVoiceRecording]);

  return {
    isRecordingVoice,
    recordingDurationSec,
    voiceBlob,
    setVoiceBlob,
    voiceDurationSec,
    setVoiceDurationSec,
    recordingWaveform,
    isRecordingVoiceRef,
    startVoiceRecording,
    stopVoiceRecording,
    cancelVoiceRecording,
    handleMicMouseDown,
  };
}
