import { MutableRefObject, Dispatch, SetStateAction } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { saveActiveCallState } from "../lib/callState";
import { CallStatus } from "../types";

type StartCallOptions = {
  selectedUserId: string;
  currentUserIdRef: MutableRefObject<string>;
  socketRef: MutableRefObject<Socket | null>;
  remoteAudioRef: MutableRefObject<HTMLAudioElement | null>;
  micVolume: number;
  noiseReduction: boolean;
  setCallMicMuted: Dispatch<SetStateAction<boolean>>;
  getCallMicStream: () => Promise<MediaStream>;
  applyRNNoiseFilter: (rawStream: MediaStream) => Promise<MediaStream>;
  localCallStreamRef: MutableRefObject<MediaStream | null>;
  pendingIceCandidatesRef: MutableRefObject<RTCIceCandidateInit[]>;
  remoteDescriptionSetRef: MutableRefObject<boolean>;
  remoteIceCandidatesBufferRef: MutableRefObject<RTCIceCandidateInit[]>;
  setCallPeerId: Dispatch<SetStateAction<string | null>>;
  callPeerIdRef: MutableRefObject<string | null>;
  setupPeerConnection: () => Promise<RTCPeerConnection>;
  setCallStatus: Dispatch<SetStateAction<CallStatus>>;
  callAnswerTimeoutRef: MutableRefObject<number | null>;
  callStatusRef: MutableRefObject<CallStatus>;
  callGroupIdRef: MutableRefObject<string | null>;
  stopCall: (keepRemoteState?: boolean, keepPersistentState?: boolean) => void;
};

/** Starting a direct call. */
export function useStartCall({
  selectedUserId,
  currentUserIdRef,
  socketRef,
  remoteAudioRef,
  micVolume,
  noiseReduction,
  setCallMicMuted,
  getCallMicStream,
  applyRNNoiseFilter,
  localCallStreamRef,
  pendingIceCandidatesRef,
  remoteDescriptionSetRef,
  remoteIceCandidatesBufferRef,
  setCallPeerId,
  callPeerIdRef,
  setupPeerConnection,
  setCallStatus,
  callAnswerTimeoutRef,
  callStatusRef,
  callGroupIdRef,
  stopCall,
}: StartCallOptions) {
  const startCall = async (
    overridePeerId?: string,
    isUpdateResume?: boolean,
  ) => {
    const targetPeerId = overridePeerId || selectedUserId;
    if (!targetPeerId) {
      toast("Avval suhbatdoshni tanlang.");
      return;
    }
    if (targetPeerId === currentUserIdRef.current) {
      toast.error("O'zingizga qo'ng'iroq qila olmaysiz.");
      return;
    }
    if (!socketRef.current) {
      toast.error("Serverga ulanmagan. Birozdan keyin urinib ko'ring.");
      return;
    }

    try {
      // Unlock audio element within user gesture context (critical for WebView2)
      const audioEl = remoteAudioRef.current;
      if (audioEl) {
        audioEl.muted = true;
        audioEl.srcObject = new MediaStream();
        audioEl
          .play()
          .then(() => {
            audioEl.muted = false;
          })
          .catch(() => {
            audioEl.muted = false;
          });
        window.setTimeout(() => {
          if (remoteAudioRef.current) remoteAudioRef.current.muted = false;
        }, 0);
      }

      console.info(
        `[Call] ▶ startCall (OUTGOING) → peer=${targetPeerId} micVolume=${micVolume} noiseReduction=${noiseReduction}`,
      );
      setCallMicMuted(false);
      let rawStream = await getCallMicStream();
      const beforeFilter = rawStream.getAudioTracks()[0];
      console.info(
        `[Call] raw mic track before RNNoise: id=${beforeFilter?.id} state=${beforeFilter?.readyState} muted=${beforeFilter?.muted}`,
      );
      rawStream = await applyRNNoiseFilter(rawStream);
      const afterFilter = rawStream.getAudioTracks()[0];
      console.info(
        `[Call] mic track AFTER RNNoise: id=${afterFilter?.id} state=${afterFilter?.readyState} muted=${afterFilter?.muted} enabled=${afterFilter?.enabled}`,
      );
      localCallStreamRef.current = rawStream;
      pendingIceCandidatesRef.current = [];
      remoteDescriptionSetRef.current = false;
      remoteIceCandidatesBufferRef.current = [];
      setCallPeerId(targetPeerId);
      callPeerIdRef.current = targetPeerId;
      const peer = await setupPeerConnection();
      rawStream.getTracks().forEach((track) => {
        const sender = peer.addTrack(track, rawStream);
        console.info(
          `[Call] addTrack kind=${track.kind} id=${track.id} senderId=${(sender as any)?.track?.id}`,
        );
      });

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const audioMline = (offer.sdp || "")
        .split("\n")
        .find((l) => l.startsWith("m=audio"));
      const sendrecv = /a=sendrecv/.test(offer.sdp || "");
      console.info(
        `[Call] Local OFFER created. audio m-line="${audioMline?.trim()}" hasSendrecv=${sendrecv}`,
      );

      socketRef.current.emit("call:offer", {
        recipientId: targetPeerId,
        sdp: offer,
        isUpdateResume: Boolean(isUpdateResume),
      });
      console.info(`[Call] ✉ call:offer SENT → ${targetPeerId}`);

      setCallStatus("calling");
      // Persist active-call state for auto-resume after restart/update
      saveActiveCallState({
        peerId: targetPeerId,
        type: "direct",
        startedAt: Date.now(),
        lastTickAt: Date.now(),
      });

      // Answer-timeout: if no call:answer arrives in 30s, abort with clear message
      if (callAnswerTimeoutRef.current) {
        window.clearTimeout(callAnswerTimeoutRef.current);
      }
      callAnswerTimeoutRef.current = window.setTimeout(() => {
        callAnswerTimeoutRef.current = null;
        if (callStatusRef.current === "calling") {
          console.warn("[Call] ⏱ No call:answer in 30s — aborting");
          toast.error(
            "Suhbatdosh 30 soniyada javob bermadi. U oflayn yoki ilovasi eski bo'lishi mumkin.",
          );
          // Tell the server: it stops the callee's ringing (also the push notification on a closed app)
          // and logs a missed call. stopCall(true) alone would leave the call ringing on the other side.
          if (callPeerIdRef.current && !callGroupIdRef.current) {
            socketRef.current?.emit("call:end", {
              recipientId: callPeerIdRef.current,
              reason: "ended",
            });
          }
          stopCall(true);
        }
      }, 30000);
    } catch (err) {
      console.error("Call start error:", err);
      toast.error("Qo'ng'iroqni boshlab bo'lmadi. Mikrofon ruxsatini tekshiring.");
      stopCall(true);
    }
  };

  return {
    startCall,
  };
}
