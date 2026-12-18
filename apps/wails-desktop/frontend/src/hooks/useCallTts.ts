import { MutableRefObject, useCallback } from "react";
import toast from "react-hot-toast";
import { readPersistedToken, API_URL } from "../lib/api";
import { CallStatus } from "../types";

type CallTtsOptions = {
  token: string | null;
  peerConnectionRef: MutableRefObject<RTCPeerConnection | null>;
  callStatusRef: MutableRefObject<CallStatus>;
  stopCall: (keepRemoteState?: boolean, keepPersistentState?: boolean) => void;
  localCallStreamRef: MutableRefObject<MediaStream | null>;
};

/** Speaks text into the active call. */
export function useCallTts({
  token,
  peerConnectionRef,
  callStatusRef,
  stopCall,
  localCallStreamRef,
}: CallTtsOptions) {
  const playTtsIntoActiveCall = useCallback(
    async (text: string, voice = "uz-UZ-SardorNeural", hangupAfter = true) => {
      try {
        console.info(`[AutoAnswer] Synthesizing TTS with voice=${voice}...`);
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const audioCtx = new AudioContextClass();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume();
        }

        const currentToken = token || readPersistedToken();
        const res = await fetch(
          `${API_URL}/tts/synthesize?voice=${encodeURIComponent(
            voice,
          )}&text=${encodeURIComponent(text)}&token=${encodeURIComponent(currentToken || "")}`,
          {
            headers: currentToken
              ? { Authorization: `Bearer ${currentToken}` }
              : {},
          },
        );
        if (!res.ok) {
          console.error("[AutoAnswer] TTS synthesize HTTP error:", res.status);
          return;
        }

        const arrayBuf = await res.arrayBuffer();
        const audioBuf = await audioCtx.decodeAudioData(arrayBuf);

        const source = audioCtx.createBufferSource();
        source.buffer = audioBuf;

        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest);

        // Also route to local audio output so user in room can hear what Sardor is saying
        try {
          const localGain = audioCtx.createGain();
          localGain.gain.value = 0.35;
          source.connect(localGain);
          localGain.connect(audioCtx.destination);
        } catch { }

        const ttsTrack = dest.stream.getAudioTracks()[0];
        if (peerConnectionRef.current && ttsTrack) {
          const senders = peerConnectionRef.current.getSenders();
          const audioSender = senders.find(
            (s) => s.track && s.track.kind === "audio",
          );
          if (audioSender) {
            console.info("[AutoAnswer] Replacing WebRTC audio sender track with Sardor TTS track!");
            await audioSender.replaceTrack(ttsTrack);
          }
        }

        source.start();

        source.onended = () => {
          console.info("[AutoAnswer] Sardor TTS playback ended.");
          if (hangupAfter) {
            window.setTimeout(() => {
              if (callStatusRef.current === "in-call") {
                stopCall(true);
                toast("Avto-javobgich xabarni yetkazdi va qo'ng'iroqni yakunladi.", {
                  icon: "📞",
                });
              }
            }, 3000);
          } else {
            // Restore normal mic
            if (localCallStreamRef.current && peerConnectionRef.current) {
              const micTrack = localCallStreamRef.current.getAudioTracks()[0];
              const audioSender = peerConnectionRef.current
                .getSenders()
                .find((s) => s.track && s.track.kind === "audio");
              if (audioSender && micTrack) {
                void audioSender.replaceTrack(micTrack);
              }
            }
          }
        };
      } catch (err) {
        console.error("[AutoAnswer] Error playing TTS into call:", err);
      }
    },
    [stopCall],
  );

  return {
    playTtsIntoActiveCall,
  };
}
