import { MutableRefObject, useState, useRef, useCallback, useEffect } from "react";
import { Socket } from "socket.io-client";
import { CallCaptionItem } from "../components/call/CallOverlay";
import { CallStatus } from "../types";

type CallCaptionsOptions = {
  currentUserIdRef: MutableRefObject<string>;
  callGroupIdRef: MutableRefObject<string | null>;
  socketRef: MutableRefObject<Socket | null>;
  callPeerIdRef: MutableRefObject<string | null>;
  callStatusRef: MutableRefObject<CallStatus>;
  callMicMutedRef: MutableRefObject<boolean>;
};

/** Live call captions: recognises this side's speech and shows both sides. */
export function useCallCaptions({
  currentUserIdRef,
  callGroupIdRef,
  socketRef,
  callPeerIdRef,
  callStatusRef,
  callMicMutedRef,
}: CallCaptionsOptions) {
  // ── LIVE CALL CAPTIONS (SUBTITLES) STATE & REFS ──
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [captionLang, setCaptionLang] = useState<"uz-UZ" | "ru-RU" | "en-US">("uz-UZ");
  const [activeCaptions, setActiveCaptions] = useState<CallCaptionItem[]>([]);
  const captionsEnabledRef = useRef(false);
  captionsEnabledRef.current = captionsEnabled;
  const captionLangRef = useRef<"uz-UZ" | "ru-RU" | "en-US">("uz-UZ");
  captionLangRef.current = captionLang;
  const peerWantsCaptionsRef = useRef(false);
  const speechRecognitionRef = useRef<any>(null);
  const isSpeechListeningRef = useRef(false);
  const captionsMapRef = useRef<Map<string, CallCaptionItem>>(new Map());

  const stopSpeechRecognition = useCallback(() => {
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.onend = null;
        speechRecognitionRef.current.onerror = null;
        speechRecognitionRef.current.onresult = null;
        speechRecognitionRef.current.stop();
      } catch { }
      speechRecognitionRef.current = null;
    }
    isSpeechListeningRef.current = false;
  }, []);

  const startSpeechRecognition = useCallback(() => {
    const SpeechRecClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecClass) {
      return false;
    }
    if (isSpeechListeningRef.current && speechRecognitionRef.current) {
      return true;
    }

    try {
      const rec = new SpeechRecClass();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = captionLangRef.current || "uz-UZ";

      rec.onresult = (event: any) => {
        let interim = "";
        let final = "";
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const res = event.results[i];
          if (res.isFinal) {
            final += res[0].transcript;
          } else {
            interim += res[0].transcript;
          }
        }
        const text = (final || interim).trim();
        if (!text) return;

        const myId = currentUserIdRef.current || "";
        const isFinal = Boolean(final);

        // Update local captions map
        const item: CallCaptionItem = {
          speakerId: myId,
          speakerName: "Siz",
          text,
          isFinal,
          timestamp: Date.now(),
        };
        captionsMapRef.current.set(myId, item);
        setActiveCaptions(Array.from(captionsMapRef.current.values()));

        // Emit over socket
        if (callGroupIdRef.current) {
          socketRef.current?.emit("call:caption", {
            groupId: callGroupIdRef.current,
            text,
            isFinal,
            lang: captionLangRef.current,
          });
        } else if (callPeerIdRef.current) {
          socketRef.current?.emit("call:caption", {
            recipientId: callPeerIdRef.current,
            text,
            isFinal,
            lang: captionLangRef.current,
          });
        }
      };

      rec.onerror = (e: any) => {
        console.warn("[SpeechRecognition] error:", e?.error);
        if (e?.error === "not-allowed" || e?.error === "service-not-allowed") {
          isSpeechListeningRef.current = false;
        }
      };

      rec.onend = () => {
        isSpeechListeningRef.current = false;
        // Automatically resume if still in call, mic unmuted, and captions needed
        if (
          callStatusRef.current === "in-call" &&
          !callMicMutedRef.current &&
          (captionsEnabledRef.current || peerWantsCaptionsRef.current)
        ) {
          try {
            rec.start();
            isSpeechListeningRef.current = true;
          } catch { }
        }
      };

      rec.start();
      speechRecognitionRef.current = rec;
      isSpeechListeningRef.current = true;
      return true;
    } catch (err) {
      console.warn("[SpeechRecognition] start error:", err);
      isSpeechListeningRef.current = false;
      return false;
    }
  }, []);

  // Clear captions older than 6 seconds
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      captionsMapRef.current.forEach((val, key) => {
        if (now - val.timestamp > 6000) {
          captionsMapRef.current.delete(key);
          changed = true;
        }
      });
      if (changed) {
        setActiveCaptions(Array.from(captionsMapRef.current.values()));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // When captionLang changes, restart recognizer with new language
  useEffect(() => {
    if (isSpeechListeningRef.current && (captionsEnabledRef.current || peerWantsCaptionsRef.current)) {
      stopSpeechRecognition();
      window.setTimeout(() => {
        if (callStatusRef.current === "in-call" && !callMicMutedRef.current) {
          startSpeechRecognition();
        }
      }, 150);
    }
  }, [captionLang, startSpeechRecognition, stopSpeechRecognition]);

  return {
    captionsEnabled,
    setCaptionsEnabled,
    captionLang,
    setCaptionLang,
    activeCaptions,
    setActiveCaptions,
    captionsEnabledRef,
    peerWantsCaptionsRef,
    speechRecognitionRef,
    isSpeechListeningRef,
    captionsMapRef,
    stopSpeechRecognition,
    startSpeechRecognition,
  };
}
