import { loadGreeting } from "../lib/greetingRecording";
import { MutableRefObject, Dispatch, SetStateAction } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { IncomingCallPayload } from "../lib/callEvents";
import { saveActiveCallState } from "../lib/callState";
import { AutoAnswerConfig, CallStatus } from "../types";
import { useCallTts } from "./useCallTts";

type AcceptCallOptions = {
  autoAnswerTimerRef: MutableRefObject<number | null>;
  incomingCall: IncomingCallPayload | null;
  socketRef: MutableRefObject<Socket | null>;
  clearMobileCallNotification: () => Promise<void>;
  callGroupIdRef: MutableRefObject<string | null>;
  remoteAudioRef: MutableRefObject<HTMLAudioElement | null>;
  micVolume: number;
  noiseReduction: boolean;
  setCallMicMuted: Dispatch<SetStateAction<boolean>>;
  getCallMicStream: () => Promise<MediaStream>;
  applyRNNoiseFilter: (rawStream: MediaStream) => Promise<MediaStream>;
  localCallStreamRef: MutableRefObject<MediaStream | null>;
  setupGroupPeerConnection: (targetUserId: string) => RTCPeerConnection;
  groupRemoteDescriptionSetRef: MutableRefObject<Map<string, boolean>>;
  groupRemoteIceCandidatesBufferRef: MutableRefObject<Map<string, RTCIceCandidateInit[]>>;
  pushCallEvent: (msg: string, level?: "info" | "warn" | "ok" | "err") => void;
  requestGroupCallStatus: (groupId: string) => void;
  setGroupCallParticipants: Dispatch<SetStateAction<{ userId: string; speaking: boolean; }[]>>;
  currentUserIdRef: MutableRefObject<string>;
  startVAD: (stream: MediaStream, groupId: string) => void;
  setCallPeerId: Dispatch<SetStateAction<string | null>>;
  setCallStatus: Dispatch<SetStateAction<CallStatus>>;
  setCallMinimized: Dispatch<SetStateAction<boolean>>;
  setIncomingCall: Dispatch<SetStateAction<IncomingCallPayload | null>>;
  remoteDescriptionSetRef: MutableRefObject<boolean>;
  callPeerIdRef: MutableRefObject<string | null>;
  setupPeerConnection: () => Promise<RTCPeerConnection>;
  remoteIceCandidatesBufferRef: MutableRefObject<RTCIceCandidateInit[]>;
  isAutoAnsweringRef: MutableRefObject<boolean>;
  autoAnswerConfigRef: MutableRefObject<AutoAnswerConfig>;
  stopCall: (keepRemoteState?: boolean, keepPersistentState?: boolean) => void;
  token: string | null;
  peerConnectionRef: MutableRefObject<RTCPeerConnection | null>;
  callStatusRef: MutableRefObject<CallStatus>;
};

/** Accepting a direct or group call. */
export function useAcceptCall({
  autoAnswerTimerRef,
  incomingCall,
  socketRef,
  clearMobileCallNotification,
  callGroupIdRef,
  remoteAudioRef,
  micVolume,
  noiseReduction,
  setCallMicMuted,
  getCallMicStream,
  applyRNNoiseFilter,
  localCallStreamRef,
  setupGroupPeerConnection,
  groupRemoteDescriptionSetRef,
  groupRemoteIceCandidatesBufferRef,
  pushCallEvent,
  requestGroupCallStatus,
  setGroupCallParticipants,
  currentUserIdRef,
  startVAD,
  setCallPeerId,
  setCallStatus,
  setCallMinimized,
  setIncomingCall,
  remoteDescriptionSetRef,
  callPeerIdRef,
  setupPeerConnection,
  remoteIceCandidatesBufferRef,
  isAutoAnsweringRef,
  autoAnswerConfigRef,
  stopCall,
  token,
  peerConnectionRef,
  callStatusRef,
}: AcceptCallOptions) {
  const {
    playTtsIntoActiveCall,
    repeatRecordingIntoActiveCall,
  } = useCallTts({
    token,
    peerConnectionRef,
    callStatusRef,
    stopCall,
    localCallStreamRef,
  });

  const acceptCall = async (directCallPayload?: IncomingCallPayload | any) => {
    if (autoAnswerTimerRef.current) {
      window.clearTimeout(autoAnswerTimerRef.current);
      autoAnswerTimerRef.current = null;
    }
    const currentCall = (directCallPayload && "fromUserId" in directCallPayload) ? (directCallPayload as IncomingCallPayload) : incomingCall;
    if (!currentCall || !socketRef.current) {
      return;
    }
    try {
      await clearMobileCallNotification();
      // Unlock audio element within user gesture context (critical for WebView2)
      const isGroupCall = Boolean(callGroupIdRef.current);
      const audioEl = remoteAudioRef.current;
      if (audioEl) {
        if (isGroupCall) {
          audioEl.srcObject = null;
          audioEl.muted = true;
          try {
            audioEl.pause();
          } catch { }
        } else {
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
            if (remoteAudioRef.current && !callGroupIdRef.current)
              remoteAudioRef.current.muted = false;
          }, 0);
        }
      }

      console.info(
        `[Call] ▶ acceptCall (INCOMING) ← from=${currentCall.fromUserId} micVolume=${micVolume} noiseReduction=${noiseReduction} group=${callGroupIdRef.current ?? "-"}`,
      );
      setCallMicMuted(false);
      let rawStream = await getCallMicStream();
      const beforeF = rawStream.getAudioTracks()[0];
      console.info(
        `[Call] raw mic before RNNoise: id=${beforeF?.id} state=${beforeF?.readyState} muted=${beforeF?.muted}`,
      );
      rawStream = await applyRNNoiseFilter(rawStream);
      const afterF = rawStream.getAudioTracks()[0];
      console.info(
        `[Call] mic AFTER RNNoise: id=${afterF?.id} state=${afterF?.readyState} muted=${afterF?.muted} enabled=${afterF?.enabled}`,
      );
      localCallStreamRef.current = rawStream;

      if (callGroupIdRef.current) {
        const groupId = callGroupIdRef.current;
        const peer = setupGroupPeerConnection(currentCall.fromUserId);
        await peer.setRemoteDescription(
          new RTCSessionDescription(currentCall.sdp),
        );
        groupRemoteDescriptionSetRef.current.set(currentCall.fromUserId, true);
        const buffered =
          groupRemoteIceCandidatesBufferRef.current.get(
            currentCall.fromUserId,
          ) ?? [];
        groupRemoteIceCandidatesBufferRef.current.set(
          currentCall.fromUserId,
          [],
        );
        console.info(
          `[GroupCall] Flushing ${buffered.length} buffered remote ICE candidates from ${currentCall.fromUserId}`,
        );
        pushCallEvent(
          `grp flushed ${buffered.length} cand`,
          buffered.length > 0 ? "ok" : "warn",
        );
        for (const candidate of buffered) {
          await peer
            .addIceCandidate(new RTCIceCandidate(candidate))
            .catch((err) => {
              console.warn(
                "[WebRTC] group buffered addIceCandidate failed:",
                err,
              );
            });
        }

        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        socketRef.current.emit("group:call:answer", {
          groupId,
          toUserId: currentCall.fromUserId,
          sdp: answer,
        });

        socketRef.current.emit("group:call:join", { groupId });
        requestGroupCallStatus(groupId);
        setGroupCallParticipants((prev) => {
          const next = [...prev];
          const ensure = (uid: string) => {
            if (!next.some((p) => p.userId === uid)) {
              next.push({ userId: uid, speaking: false });
            }
          };
          ensure(currentUserIdRef.current);
          ensure(currentCall.fromUserId);
          return next;
        });
        startVAD(rawStream, groupId);
        setCallPeerId(groupId);
        setCallStatus("in-call");
        setCallMinimized(true);
        setIncomingCall(null);
        // Persist for auto-resume
        saveActiveCallState({
          peerId: groupId,
          type: "group",
          startedAt: Date.now(),
          lastTickAt: Date.now(),
        });
        toast.success("Qo'ng'iroq qabul qilindi.");
        return;
      }

      remoteDescriptionSetRef.current = false;
      // ⚠️ DO NOT clear remoteIceCandidatesBufferRef here!
      // Caller's ICE candidates arrive during the ringing phase (before user accepts)
      // and are buffered. If we wipe them, callee will have ZERO remote candidates
      // → ICE state stuck at "new" forever (caller doesn't re-send).
      setCallPeerId(currentCall.fromUserId);
      callPeerIdRef.current = currentCall.fromUserId;
      const peer = await setupPeerConnection();
      rawStream.getTracks().forEach((track) => peer.addTrack(track, rawStream));

      await peer.setRemoteDescription(
        new RTCSessionDescription(currentCall.sdp),
      );
      remoteDescriptionSetRef.current = true;
      // Flush ALL buffered remote ICE candidates (those received during ringing + during setRemoteDescription)
      const buffered = remoteIceCandidatesBufferRef.current;
      remoteIceCandidatesBufferRef.current = [];
      console.info(
        `[Call] Flushing ${buffered.length} buffered remote ICE candidates`,
      );
      pushCallEvent(
        `flushed ${buffered.length} remote cand`,
        buffered.length > 0 ? "ok" : "warn",
      );
      for (const c of buffered) {
        await peer.addIceCandidate(new RTCIceCandidate(c)).catch((err) => {
          console.warn("[WebRTC] buffered addIceCandidate failed:", err);
        });
      }
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);

      socketRef.current.emit("call:answer", {
        recipientId: currentCall.fromUserId,
        sdp: answer,
      });

      // If this is a group call, emit join and start VAD
      if (callGroupIdRef.current) {
        socketRef.current.emit("group:call:join", {
          groupId: callGroupIdRef.current,
        });
        setGroupCallParticipants((prev) => {
          const uid = currentUserIdRef.current;
          if (prev.some((p) => p.userId === uid)) return prev;
          return [...prev, { userId: uid, speaking: false }];
        });
        startVAD(rawStream, callGroupIdRef.current);
      }

      setCallPeerId(currentCall.fromUserId);
      setCallStatus("in-call");
      setCallMinimized(true);
      setIncomingCall(null);
      // Persist for auto-resume after restart/update
      saveActiveCallState({
        peerId: currentCall.fromUserId,
        type: "direct",
        startedAt: Date.now(),
        lastTickAt: Date.now(),
      });
      toast.success("Qo'ng'iroq qabul qilindi.");

      if (isAutoAnsweringRef.current) {
        isAutoAnsweringRef.current = false;
        const autoCfg = autoAnswerConfigRef.current;
        window.setTimeout(async () => {
          if (autoCfg.source === "recording") {
            const recording = await loadGreeting().catch(() => null);
            if (recording && (await repeatRecordingIntoActiveCall(recording.blob))) return;
            // No usable recording: the computer voice is better than silence.
          }
          void playTtsIntoActiveCall(
            autoCfg.greetingText,
            autoCfg.voice,
            autoCfg.hangupAfterGreeting,
          );
        }, 800);
      }
    } catch (err: any) {
      const stage = err?.message || String(err);
      console.error("[Call] ❌ acceptCall FAILED:", err);
      toast.error(`Accept fail: ${stage}`.slice(0, 200));
      try {
        if (incomingCall && socketRef.current) {
          if (callGroupIdRef.current) {
            socketRef.current.emit("group:call:leave", {
              groupId: callGroupIdRef.current,
            });
          } else {
            socketRef.current.emit("call:end", {
              recipientId: incomingCall.fromUserId,
              reason: `accept-error: ${stage}`.slice(0, 120),
            });
          }
        }
      } catch { }
      stopCall(true);
    }
  };

  return {
    acceptCall,
  };
}
