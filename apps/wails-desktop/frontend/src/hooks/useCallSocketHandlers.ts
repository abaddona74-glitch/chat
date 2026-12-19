import { MutableRefObject, Dispatch, SetStateAction, RefObject, useRef, useCallback } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { CallCaptionItem } from "../components/call/CallOverlay";
import { IncomingCallPayload, DirectCallEndPayload, getCallEndToastText } from "../lib/callEvents";
import { playEndCallSound } from "../lib/callSounds";
import { ShowCallNotif, ShowWindow, isNativeMobileRuntime } from "../platform/bridge";
import { AutoAnswerConfig, CallStatus, PublicUser } from "../types";
import { NotificationTarget } from "../lib/notificationTarget";

type CallSocketHandlersOptions = {
  callStatusRef: MutableRefObject<CallStatus>;
  callPeerIdRef: MutableRefObject<string | null>;
  callGroupIdRef: MutableRefObject<string | null>;
  setIncomingCall: Dispatch<SetStateAction<IncomingCallPayload | null>>;
  remoteIceCandidatesBufferRef: MutableRefObject<RTCIceCandidateInit[]>;
  stopCall: (keepRemoteState?: boolean, keepPersistentState?: boolean) => void;
  usersRef: MutableRefObject<PublicUser[]>;
  setCallPeerId: Dispatch<SetStateAction<string | null>>;
  acceptCallRef: MutableRefObject<(directCallPayload?: any) => Promise<void>>;
  pendingNativeAnswerRef: MutableRefObject<{ callerId?: string | undefined; at: number; } | null>;
  setCallStatus: Dispatch<SetStateAction<CallStatus>>;
  notifyIncoming: (title: string, body: string, target?: NotificationTarget | undefined) => Promise<void>;
  autoAnswerConfigRef: MutableRefObject<AutoAnswerConfig>;
  autoAnswerTimerRef: MutableRefObject<number | null>;
  isAutoAnsweringRef: MutableRefObject<boolean>;
  socketRef: MutableRefObject<Socket | null>;
  showMobileIncomingCallNotification: (title: string, body: string, callerName: string) => Promise<void>;
  callAnswerTimeoutRef: MutableRefObject<number | null>;
  peerConnectionRef: MutableRefObject<RTCPeerConnection | null>;
  remoteDescriptionSetRef: MutableRefObject<boolean>;
  setCallMinimized: Dispatch<SetStateAction<boolean>>;
  pendingIceCandidatesRef: MutableRefObject<RTCIceCandidateInit[]>;
  setIsRemoteScreenSharing: Dispatch<SetStateAction<boolean>>;
  remoteScreenStreamRef: MutableRefObject<MediaStream | null>;
  remoteVideoRef: RefObject<HTMLVideoElement>;
  setScreenFullscreen: Dispatch<SetStateAction<boolean>>;
  peerReconnectingRef: MutableRefObject<boolean>;
  callDisconnectDeadlineRef: MutableRefObject<number | null>;
  triggerDirectIceRestartRef: MutableRefObject<(() => Promise<void>) | null>;
  currentUserIdRef: MutableRefObject<string>;
  captionsMapRef: MutableRefObject<Map<string, CallCaptionItem>>;
  setActiveCaptions: Dispatch<SetStateAction<CallCaptionItem[]>>;
  peerWantsCaptionsRef: MutableRefObject<boolean>;
  callMicMutedRef: MutableRefObject<boolean>;
  captionsEnabledRef: MutableRefObject<boolean>;
  startSpeechRecognition: () => boolean;
  stopSpeechRecognition: () => void;
  callDisconnectedTimerRef: MutableRefObject<number | null>;
};

/** Socket events of direct calls. */
export function useCallSocketHandlers({
  callStatusRef,
  callPeerIdRef,
  callGroupIdRef,
  setIncomingCall,
  remoteIceCandidatesBufferRef,
  stopCall,
  usersRef,
  setCallPeerId,
  acceptCallRef,
  pendingNativeAnswerRef,
  setCallStatus,
  notifyIncoming,
  autoAnswerConfigRef,
  autoAnswerTimerRef,
  isAutoAnsweringRef,
  socketRef,
  showMobileIncomingCallNotification,
  callAnswerTimeoutRef,
  peerConnectionRef,
  remoteDescriptionSetRef,
  setCallMinimized,
  pendingIceCandidatesRef,
  setIsRemoteScreenSharing,
  remoteScreenStreamRef,
  remoteVideoRef,
  setScreenFullscreen,
  peerReconnectingRef,
  callDisconnectDeadlineRef,
  triggerDirectIceRestartRef,
  currentUserIdRef,
  captionsMapRef,
  setActiveCaptions,
  peerWantsCaptionsRef,
  callMicMutedRef,
  captionsEnabledRef,
  startSpeechRecognition,
  stopSpeechRecognition,
  callDisconnectedTimerRef,
}: CallSocketHandlersOptions) {
  const updatingPeerResumeRef = useRef<{ peerId: string; timestamp: number } | null>(null);

  const attachCallHandlers = useCallback(
    (socket: Socket) => {
      socket.on("call:offer", async (payload: IncomingCallPayload) => {
        if (!payload?.fromUserId || !payload?.sdp) {
          return;
        }
        // If we have a stale "in-call" or "calling" state with the SAME peer,
        // it means the other side restarted/reconnected (e.g. after app update).
        // Clean up our side so the new offer can be accepted instead of replying "busy".
        // Same call re-sent while it is still ringing here (socket reconnected in the background):
        // keep ringing, just take the newer offer. Tearing down and re-ringing would re-alert the phone.
        if (
          callStatusRef.current === "ringing" &&
          callPeerIdRef.current === payload.fromUserId &&
          !callGroupIdRef.current &&
          !payload.isUpdateResume
        ) {
          setIncomingCall(payload);
          return;
        }
        let stalePeerCleanup = false;
        if (
          callStatusRef.current !== "idle" &&
          callPeerIdRef.current === payload.fromUserId &&
          !callGroupIdRef.current
        ) {
          console.info(
            "[Call] Stale state with same peer — cleaning up before accepting new offer",
          );
          // Candidates for this new offer may already be here; stopCall would drop them.
          const earlyCandidates = remoteIceCandidatesBufferRef.current;
          stopCall(true);
          remoteIceCandidatesBufferRef.current = earlyCandidates;
          stalePeerCleanup = true;
          // stopCall queues setCallStatus("idle"); ref updates on next render.
          // Manually align so the busy-check below passes immediately.
          callStatusRef.current = "idle";
        }
        if (callStatusRef.current !== "idle" && !stalePeerCleanup) {
          socket.emit("call:end", {
            recipientId: payload.fromUserId,
            reason: "busy",
          });
          return;
        }

        const callerUser = usersRef.current.find(
          (u) => u.id === payload.fromUserId,
        );
        const callerName = callerUser?.displayName ?? payload.fromUserId;

        // Auto-connect on update-resume (no confirmation/permission required from second party!)
        const isUpdateResume = Boolean(
          payload.isUpdateResume ||
          (updatingPeerResumeRef.current &&
            updatingPeerResumeRef.current.peerId === payload.fromUserId &&
            Date.now() - updatingPeerResumeRef.current.timestamp < 180000)
        );
        updatingPeerResumeRef.current = null;

        if (isUpdateResume) {
          console.info(
            `[Call] Update-resume offer from ${payload.fromUserId} — auto-connecting directly without asking permission!`,
          );
          setIncomingCall(payload);
          setCallPeerId(payload.fromUserId);
          toast.success(
            `${callerName} ilovasini yangiladi va qo'ng'iroqqa to'g'ridan-to'g'ri qayta ulandi!`,
          );
          void acceptCallRef.current(payload);
          return;
        }

        // Answered from the call notification while the app was closed.
        const pendingAnswer = pendingNativeAnswerRef.current;
        if (
          pendingAnswer &&
          Date.now() - pendingAnswer.at < 60000 &&
          (!pendingAnswer.callerId || pendingAnswer.callerId === payload.fromUserId)
        ) {
          pendingNativeAnswerRef.current = null;
          console.info(
            `[Call] Answered from notification before app start — accepting offer from ${payload.fromUserId}`,
          );
          setIncomingCall(payload);
          setCallPeerId(payload.fromUserId);
          void acceptCallRef.current(payload);
          return;
        }

        setIncomingCall(payload);
        setCallPeerId(payload.fromUserId);
        setCallStatus("ringing");
        await notifyIncoming("Kiruvchi qo'ng'iroq", `${callerName} sizga qo'ng'iroq qilmoqda.`, {
          chatMode: "user",
          userId: payload.fromUserId,
          kind: "incoming-call",
        });
        // Show call notification via Wails & bring window to front
        ShowCallNotif(callerName).catch(() => { });
        ShowWindow().catch(() => { });

        // Check if Auto-Answer applies
        const autoCfg = autoAnswerConfigRef.current;
        const isAutoTarget =
          autoCfg.enabled &&
          (autoCfg.mode === "all" ||
            autoCfg.selectedUserIds.includes(payload.fromUserId));

        if (isAutoTarget) {
          console.info(
            `[AutoAnswer] Incoming call from ${payload.fromUserId} matches Auto-Answer rules!`,
          );
          toast(
            `🤖 Avto-javobgich: ${callerName} qo'ng'irog'i ${autoCfg.delaySeconds} soniyada qabul qilinadi...`,
            { icon: "📞", duration: 5000 },
          );

          if (autoAnswerTimerRef.current) {
            window.clearTimeout(autoAnswerTimerRef.current);
          }

          autoAnswerTimerRef.current = window.setTimeout(async () => {
            autoAnswerTimerRef.current = null;
            if (callStatusRef.current === "ringing") {
              console.info("[AutoAnswer] Auto accepting call now...");
              isAutoAnsweringRef.current = true;

              if (autoCfg.sendChatMessage && socketRef.current) {
                socketRef.current.emit("message:send", {
                  recipientId: payload.fromUserId,
                  text: `🤖 [Avto-javobgich (${autoCfg.voice === "uz-UZ-SardorNeural" ? "Sardor" : "Madina"
                    })]: ${autoCfg.greetingText}`,
                });
              }

              await acceptCallRef.current();
            }
          }, Math.max(1, autoCfg.delaySeconds) * 1000);
        }
        if (isNativeMobileRuntime) {
          await showMobileIncomingCallNotification(
            "Kiruvchi qo'ng'iroq",
            `${callerName} sizga qo'ng'iroq qilmoqda.`,
            callerName,
          );
        }
      });

      socket.on(
        "call:answer",
        async (payload: {
          fromUserId: string;
          sdp: RTCSessionDescriptionInit;
        }) => {
          if (callAnswerTimeoutRef.current) {
            window.clearTimeout(callAnswerTimeoutRef.current);
            callAnswerTimeoutRef.current = null;
          }
          if (!peerConnectionRef.current || !payload?.sdp) {
            console.warn("[Call] call:answer received but no peer or sdp");
            return;
          }
          console.log(
            "[Call] call:answer received, setting remote description",
          );
          await peerConnectionRef.current.setRemoteDescription(
            new RTCSessionDescription(payload.sdp),
          );
          remoteDescriptionSetRef.current = true;
          // Flush any ICE candidates that arrived before remote description was set
          const buffered = remoteIceCandidatesBufferRef.current;
          remoteIceCandidatesBufferRef.current = [];
          for (const c of buffered) {
            await peerConnectionRef.current
              .addIceCandidate(new RTCIceCandidate(c))
              .catch(() => { });
          }
          setCallStatus("in-call");
          setCallMinimized(true);
          if (payload.fromUserId) {
            callPeerIdRef.current = payload.fromUserId;
            setCallPeerId(payload.fromUserId);
            const queued = pendingIceCandidatesRef.current;
            pendingIceCandidatesRef.current = [];
            for (const c of queued) {
              socketRef.current?.emit("call:ice-candidate", {
                recipientId: payload.fromUserId,
                candidate: c,
              });
            }
          }
        },
      );

      socket.on(
        "call:ice-candidate",
        async (payload: {
          fromUserId: string;
          candidate: RTCIceCandidateInit;
        }) => {
          if (!payload?.candidate) {
            return;
          }
          if (!peerConnectionRef.current || !remoteDescriptionSetRef.current) {
            remoteIceCandidatesBufferRef.current.push(payload.candidate);
            return;
          }
          await peerConnectionRef.current
            .addIceCandidate(new RTCIceCandidate(payload.candidate))
            .catch((err) => {
              console.warn("[WebRTC] addIceCandidate failed:", err);
            });
        },
      );

      socket.on(
        "call:renegotiate",
        async (payload: { fromUserId: string; type: string; sdp: any }) => {
          if (!peerConnectionRef.current) {
            // This device is idle: the call most likely runs on another device of the same account
            // (desktop + phone). Sending call:end from here would kill that live call — ignore instead.
            if (
              callStatusRef.current === "idle" ||
              callPeerIdRef.current !== payload?.fromUserId
            ) {
              console.info(
                `[WebRTC] call:renegotiate from ${payload?.fromUserId} ignored — this device is not in that call.`,
              );
              return;
            }
            console.warn(
              `[WebRTC] call:renegotiate from ${payload?.fromUserId} but peerConnection is null. Notifying peer.`,
            );
            if (payload?.fromUserId && socketRef.current?.connected) {
              socketRef.current.emit("call:end", {
                recipientId: payload.fromUserId,
                reason: "ended",
              });
            }
            return;
          }
          try {
            if (payload.type === "offer") {
              // Handle glare: if we're already in have-local-offer, rollback first
              if (
                peerConnectionRef.current.signalingState === "have-local-offer"
              ) {
                await peerConnectionRef.current.setLocalDescription({
                  type: "rollback",
                });
              }
              await peerConnectionRef.current.setRemoteDescription(
                new RTCSessionDescription(payload.sdp),
              );
              remoteDescriptionSetRef.current = true;
              // Qayta ulanishda to'planib qolgan ICE nomzodlarni darhol qo'shish
              const buffered = remoteIceCandidatesBufferRef.current;
              remoteIceCandidatesBufferRef.current = [];
              for (const c of buffered) {
                await peerConnectionRef.current
                  .addIceCandidate(new RTCIceCandidate(c))
                  .catch(() => { });
              }
              const answer = await peerConnectionRef.current.createAnswer();
              await peerConnectionRef.current.setLocalDescription(answer);
              socketRef.current?.emit("call:renegotiate", {
                recipientId: payload.fromUserId,
                type: "answer",
                sdp: answer,
              });
              // Check if remote started/stopped screenshare via transceiver direction (avoid muted jitter false-negatives)
              const hasVideo = peerConnectionRef.current
                .getTransceivers()
                .some((t) => {
                  const track = t.receiver?.track;
                  const dir = t.currentDirection;
                  return (
                    Boolean(track) &&
                    track.kind === "video" &&
                    track.readyState === "live" &&
                    (dir === "recvonly" || dir === "sendrecv")
                  );
                });
              if (hasVideo) {
                setIsRemoteScreenSharing(true);
              } else {
                remoteScreenStreamRef.current = null;
                if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
                setIsRemoteScreenSharing(false);
                setScreenFullscreen(false);
              }
            } else if (payload.type === "answer") {
              if (
                peerConnectionRef.current.signalingState === "have-local-offer"
              ) {
                await peerConnectionRef.current.setRemoteDescription(
                  new RTCSessionDescription(payload.sdp),
                );
                remoteDescriptionSetRef.current = true;
                const buffered = remoteIceCandidatesBufferRef.current;
                remoteIceCandidatesBufferRef.current = [];
                for (const c of buffered) {
                  await peerConnectionRef.current
                    .addIceCandidate(new RTCIceCandidate(c))
                    .catch(() => { });
                }
              }
            }
          } catch (e) {
            console.warn("[WebRTC] call:renegotiate error:", e);
          }
        },
      );

      socket.on(
        "call:peer-reconnecting",
        (payload: { fromUserId: string; timeoutSec?: number }) => {
          if (callStatusRef.current === "idle" || callGroupIdRef.current) return;
          console.warn("[WebRTC] Peer is reconnecting to network:", payload);
          peerReconnectingRef.current = true;
          const timeoutSec = payload.timeoutSec || 120;
          if (callDisconnectDeadlineRef.current === null) {
            callDisconnectDeadlineRef.current = Date.now() + timeoutSec * 1000;
          }
          toast("Suhbatdosh interneti vaqtincha uzildi. Qayta ulanish kutilmoqda...", {
            id: "peer-reconnect",
            duration: 4000,
          });
        },
      );

      socket.on("call:peer-reconnected", (payload: { peerId: string }) => {
        if (callStatusRef.current === "idle" || callGroupIdRef.current) return;
        console.info("[WebRTC] Peer reconnected successfully! Triggering ICE restart:", payload);
        peerReconnectingRef.current = false;
        callDisconnectDeadlineRef.current = null;
        toast.success("Suhbatdosh qayta ulandi! Aloqa tiklanmoqda...", {
          id: "peer-reconnect",
          duration: 3000,
        });
        void triggerDirectIceRestartRef.current?.();
      });

      socket.on("call:end", (payload?: DirectCallEndPayload) => {
        // Direct 1-on-1 call end should NOT kill an active group call
        if (callGroupIdRef.current) {
          return;
        }
        // The call that was answered from the notification is over: a new call from the same
        // person within the next minute must ring, not be picked up silently.
        if (
          pendingNativeAnswerRef.current &&
          (!pendingNativeAnswerRef.current.callerId ||
            pendingNativeAnswerRef.current.callerId === payload?.fromUserId)
        ) {
          pendingNativeAnswerRef.current = null;
        }
        if (payload?.reason === "update_restart" && payload?.fromUserId) {
          updatingPeerResumeRef.current = {
            peerId: payload.fromUserId,
            timestamp: Date.now(),
          };
        }
        if (callStatusRef.current !== "idle") {
          stopCall(true);
          playEndCallSound();
          toast(getCallEndToastText(payload?.reason));
        }
      });

      // ── LIVE CALL CAPTIONS (SUBTITLES) ──
      socket.on("call:caption", (payload: { speakerId: string; text: string; isFinal: boolean; lang?: string; timestamp?: number }) => {
        if (!payload?.text || !payload?.speakerId) return;
        if (payload.speakerId === currentUserIdRef.current) return;

        const speaker = usersRef.current.find((u) => u.id === payload.speakerId);
        const speakerName = speaker?.displayName || speaker?.username || "Suhbatdosh";

        const item: CallCaptionItem = {
          speakerId: payload.speakerId,
          speakerName,
          text: payload.text,
          isFinal: Boolean(payload.isFinal),
          timestamp: payload.timestamp || Date.now(),
        };
        captionsMapRef.current.set(payload.speakerId, item);
        setActiveCaptions(Array.from(captionsMapRef.current.values()));
      });

      socket.on("call:caption:state", (payload: { userId: string; enabled: boolean }) => {
        peerWantsCaptionsRef.current = Boolean(payload?.enabled);
        if (callStatusRef.current === "in-call" && !callMicMutedRef.current) {
          if (peerWantsCaptionsRef.current || captionsEnabledRef.current) {
            startSpeechRecognition();
          } else {
            stopSpeechRecognition();
          }
        }
      });

      socket.on("disconnect", () => {
        if (callStatusRef.current !== "idle") {
          console.warn("[WebRTC] Signaling socket disconnected during call. Waiting for reconnect...");
          if (!callDisconnectedTimerRef.current) {
            callDisconnectedTimerRef.current = window.setTimeout(() => {
              callDisconnectedTimerRef.current = null;
              if (callStatusRef.current !== "idle" && !socketRef.current?.connected) {
                stopCall(true);
                toast.error("Aloqa uzildi (3 daqiqa kutildi). Qo'ng'iroq tugatildi.");
              }
            }, 180000);
          }
        }
      });
    },
    [notifyIncoming, stopCall, startSpeechRecognition, stopSpeechRecognition],
  );

  return {
    attachCallHandlers,
  };
}
