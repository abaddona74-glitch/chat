import { MutableRefObject, Dispatch, SetStateAction, useRef, useCallback } from "react";
import { Socket } from "socket.io-client";

type VoiceActivityOptions = {
  currentUserIdRef: MutableRefObject<string>;
  setGroupCallParticipants: Dispatch<SetStateAction<{ userId: string; speaking: boolean; }[]>>;
  socketRef: MutableRefObject<Socket | null>;
};

/** Detects when this side is speaking in a group call. */
export function useVoiceActivity({
  currentUserIdRef,
  setGroupCallParticipants,
  socketRef,
}: VoiceActivityOptions) {
  const vadIntervalRef = useRef<number | null>(null);
  const wasSpeakingRef = useRef(false);

  /** Start Voice Activity Detection — emits group:call:speaking events */
  const startVAD = useCallback((stream: MediaStream, groupId: string) => {
    if (vadIntervalRef.current) clearInterval(vadIntervalRef.current);
    try {
      const actx = new AudioContext();
      const src = actx.createMediaStreamSource(stream);
      const analyser = actx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.3;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      vadIntervalRef.current = window.setInterval(() => {
        analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        const avg = sum / buf.length;
        const isSpeaking = avg > 12;
        if (isSpeaking !== wasSpeakingRef.current) {
          wasSpeakingRef.current = isSpeaking;
          const myUserId = currentUserIdRef.current;
          setGroupCallParticipants((prev) =>
            prev.map((item) =>
              item.userId === myUserId
                ? { ...item, speaking: isSpeaking }
                : item,
            ),
          );
          socketRef.current?.emit("group:call:speaking", {
            groupId,
            speaking: isSpeaking,
          });
        }
      }, 150);
    } catch (e) {
      console.warn("[VAD] failed:", e);
    }
  }, []);

  return {
    startVAD,
    vadIntervalRef,
    wasSpeakingRef,
  };
}
