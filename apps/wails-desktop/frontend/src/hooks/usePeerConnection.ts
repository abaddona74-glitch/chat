import { MutableRefObject, RefObject, Dispatch, SetStateAction, useCallback } from "react";
import { Socket } from "socket.io-client";
import { getRtcConfiguration } from "../lib/webrtc";
import { CallStatus } from "../types";
import { toMediaElementVolume } from "../utils/formatters";

type PeerConnectionOptions = {
  peerConnectionRef: MutableRefObject<RTCPeerConnection | null>;
  socketRef: MutableRefObject<Socket | null>;
  pushCallEvent: (msg: string, level?: "info" | "warn" | "ok" | "err") => void;
  callPeerIdRef: MutableRefObject<string | null>;
  callGroupIdRef: MutableRefObject<string | null>;
  pendingIceCandidatesRef: MutableRefObject<RTCIceCandidateInit[]>;
  remoteScreenStreamRef: MutableRefObject<MediaStream | null>;
  /** Plays the sound of the shared computer. */
  remoteScreenAudioRef: MutableRefObject<HTMLAudioElement | null>;
  attachControlChannel: (peer: RTCPeerConnection) => void;
  remoteVideoRef: RefObject<HTMLVideoElement>;
  setIsRemoteScreenSharing: Dispatch<SetStateAction<boolean>>;
  setScreenFullscreen: Dispatch<SetStateAction<boolean>>;
  remoteAudioRef: MutableRefObject<HTMLAudioElement | null>;
  speakerVolumeRef: MutableRefObject<number>;
  selectedAudioOutputRef: MutableRefObject<string>;
  setSelectedAudioOutput: Dispatch<SetStateAction<string>>;
  callStatusRef: MutableRefObject<CallStatus>;
  lastIceRestartTsRef: MutableRefObject<number>;
  iceRestartNeededRef: MutableRefObject<boolean>;
  triggerDirectIceRestartRef: MutableRefObject<(() => Promise<void>) | null>;
  callDisconnectDeadlineRef: MutableRefObject<number | null>;
  peerReconnectingRef: MutableRefObject<boolean>;
  callDisconnectedTimerRef: MutableRefObject<number | null>;
  logSelectedIceRoute: (peer: RTCPeerConnection, scope: string) => Promise<void>;
  stopCall: (keepRemoteState?: boolean, keepPersistentState?: boolean) => void;
};

/** Creates and watches the WebRTC connection of a direct call. */
export function usePeerConnection({
  peerConnectionRef,
  socketRef,
  pushCallEvent,
  callPeerIdRef,
  callGroupIdRef,
  pendingIceCandidatesRef,
  remoteScreenStreamRef,
  remoteScreenAudioRef,
  attachControlChannel,
  remoteVideoRef,
  setIsRemoteScreenSharing,
  setScreenFullscreen,
  remoteAudioRef,
  speakerVolumeRef,
  selectedAudioOutputRef,
  setSelectedAudioOutput,
  callStatusRef,
  lastIceRestartTsRef,
  iceRestartNeededRef,
  triggerDirectIceRestartRef,
  callDisconnectDeadlineRef,
  peerReconnectingRef,
  callDisconnectedTimerRef,
  logSelectedIceRoute,
  stopCall,
}: PeerConnectionOptions) {
  const setupPeerConnection = useCallback(
    async () => {
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
      }

      const peer = new RTCPeerConnection(getRtcConfiguration());
      attachControlChannel(peer);
      const localCandTypes: Record<string, number> = {};

      peer.onicecandidate = (event) => {
        if (!event.candidate || !socketRef.current) {
          if (!event.candidate) {
            console.info(
              `[ICE][direct] gathering complete. Local candidate types:`,
              localCandTypes,
            );
          }
          return;
        }
        const candStr = event.candidate.candidate || "";
        const typMatch = candStr.match(/ typ (\w+)/);
        const protoMatch = candStr.match(/^candidate:\S+ \d+ (\w+)/);
        const typ = typMatch ? typMatch[1] : "?";
        const proto = protoMatch ? protoMatch[1] : "?";
        localCandTypes[typ] = (localCandTypes[typ] || 0) + 1;
        console.info(`[ICE][direct] local candidate typ=${typ} proto=${proto}`);
        if (localCandTypes[typ] === 1)
          pushCallEvent(
            `local cand ${typ}/${proto}`,
            typ === "relay" ? "ok" : "info",
          );
        const target = callPeerIdRef.current;
        if (!target || target === callGroupIdRef.current) {
          pendingIceCandidatesRef.current.push(event.candidate.toJSON());
          return;
        }
        if (socketRef.current?.connected) {
          socketRef.current.emit("call:ice-candidate", {
            recipientId: target,
            candidate: event.candidate.toJSON(),
          });
        } else {
          pendingIceCandidatesRef.current.push(event.candidate.toJSON());
        }
      };

      peer.onicegatheringstatechange = () => {
        console.info(
          `[ICE][direct] gathering state: ${peer.iceGatheringState}`,
        );
      };

      peer.ontrack = (event) => {
        console.log(
          "[WebRTC] ontrack fired:",
          event.track.kind,
          "streams:",
          event.streams.length,
        );
        if (event.track.kind === "video") {
          const incomingStream =
            event.streams[0] || new MediaStream([event.track]);
          const existing = remoteScreenStreamRef.current;
          const sameLiveTrack = Boolean(
            existing
              ?.getVideoTracks()
              .some((t) => t.id === event.track.id && t.readyState === "live"),
          );
          if (!sameLiveTrack) {
            remoteScreenStreamRef.current = incomingStream;
            const video = remoteVideoRef.current;
            if (video && video.srcObject !== incomingStream) {
              video.srcObject = incomingStream;
              video.play().catch(() => { });
            }
          }
          setIsRemoteScreenSharing(true);
          event.track.onended = () => {
            const cur = remoteScreenStreamRef.current;
            const hasOtherLive = Boolean(
              cur
                ?.getVideoTracks()
                .some((t) => t.id !== event.track.id && t.readyState === "live"),
            );
            if (!hasOtherLive) {
              remoteScreenStreamRef.current = null;
              if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
              setIsRemoteScreenSharing(false);
              setScreenFullscreen(false);
            }
          };
          event.track.onmute = () => {
            console.log("[WebRTC] Remote video track muted temporarily");
          };
          event.track.onunmute = () => {
            const video = remoteVideoRef.current;
            if (
              video &&
              remoteScreenStreamRef.current &&
              video.srcObject !== remoteScreenStreamRef.current
            ) {
              video.srcObject = remoteScreenStreamRef.current;
              video.play().catch(() => { });
            }
            setIsRemoteScreenSharing(true);
          };
        }
        // The computer's sound comes in one stream with the picture, the voice comes alone.
        if (event.track.kind === "audio" && event.streams[0]?.getVideoTracks().length) {
          const audio = remoteScreenAudioRef.current;
          if (!audio) return;
          audio.srcObject = new MediaStream([event.track]);
          audio.volume = toMediaElementVolume(speakerVolumeRef.current);
          audio.play().catch(() => { });
          return;
        }
        if (event.track.kind === "audio") {
          const audio = remoteAudioRef.current;
          if (!audio) {
            console.warn(
              "[WebRTC] remoteAudioRef is null, cannot play remote audio!",
            );
            return;
          }
          // Check if we already have this exact track playing — skip if same
          const existing = audio.srcObject as MediaStream | null;
          if (
            existing &&
            existing
              .getAudioTracks()
              .some((t) => t.id === event.track.id && t.readyState === "live")
          ) {
            console.log("[WebRTC] Same audio track already active, skipping");
            return;
          }
          const stream = new MediaStream([event.track]);
          audio.srcObject = stream;
          audio.volume = toMediaElementVolume(speakerVolumeRef.current);
          audio.play().catch(() => { });
          if (
            selectedAudioOutputRef.current &&
            typeof (audio as any).setSinkId === "function"
          ) {
            (audio as any)
              .setSinkId(selectedAudioOutputRef.current)
              .catch((err: any) => {
                console.warn("[WebRTC] setSinkId failed:", err);
                setSelectedAudioOutput("");
                localStorage.removeItem("audio_output");
              });
          }
          // Force play with aggressive retry — keep trying while call is active
          let attempts = 0;
          const tryPlay = () => {
            if (callStatusRef.current === "idle") return;
            attempts++;
            audio
              .play()
              .then(() => {
                console.log(
                  `[WebRTC] Remote audio playing (attempt ${attempts})`,
                );
              })
              .catch((err) => {
                console.warn(
                  `[WebRTC] audio.play() attempt ${attempts} failed:`,
                  err,
                );
                if (attempts < 20) {
                  setTimeout(tryPlay, 300);
                }
              });
          };
          tryPlay();

          // Also listen for track unmute to ensure playback starts
          event.track.onunmute = () => {
            console.log("[WebRTC] Remote audio track unmuted");
            attempts = 0;
            tryPlay();
          };
        }
      };

      const triggerIceRestart = async () => {
        try {
          if (!peer || peer.signalingState === "closed") return;
          const now = Date.now();
          if (now - lastIceRestartTsRef.current < 4000) {
            console.info("[WebRTC] ICE restart throttled (<4s)");
            return;
          }
          lastIceRestartTsRef.current = now;
          peer.restartIce();
          const offer = await peer.createOffer({ iceRestart: true });
          await peer.setLocalDescription(offer);
          if (callPeerIdRef.current && socketRef.current?.connected) {
            socketRef.current.emit("call:renegotiate", {
              recipientId: callPeerIdRef.current,
              type: "offer",
              sdp: offer,
            });
            iceRestartNeededRef.current = false;
            console.info("[WebRTC] Sent ICE restart renegotiation offer");
          } else {
            iceRestartNeededRef.current = true;
            console.warn(
              "[WebRTC] Socket not connected during restartIce; queued for socket reconnection",
            );
          }
        } catch (err) {
          console.warn("[WebRTC] restartIce / renegotiate failed:", err);
        }
      };
      triggerDirectIceRestartRef.current = triggerIceRestart;

      // Monitor ICE connection state
      peer.oniceconnectionstatechange = () => {
        const state = peer.iceConnectionState;
        console.log("[WebRTC] ICE connection state:", state);
        pushCallEvent(
          `ICE: ${state}`,
          state === "connected" || state === "completed"
            ? "ok"
            : state === "failed"
              ? "err"
              : state === "disconnected"
                ? "warn"
                : "info",
        );
        if (state === "failed" || state === "disconnected") {
          pushCallEvent(`restartIce() — ${state} state`, "warn");
          void triggerIceRestart();
          if (!callDisconnectDeadlineRef.current) {
            callDisconnectDeadlineRef.current = Date.now() + 120000;
          }
        } else if (state === "connected" || state === "completed") {
          callDisconnectDeadlineRef.current = null;
          peerReconnectingRef.current = false;
          if (callDisconnectedTimerRef.current) {
            window.clearTimeout(callDisconnectedTimerRef.current);
            callDisconnectedTimerRef.current = null;
          }
          console.log("[WebRTC] Audio aloqa o'rnatildi!");
          void logSelectedIceRoute(peer, "direct");
          // When ICE is connected, force play the audio element again
          const audio = remoteAudioRef.current;
          if (audio && audio.srcObject) {
            audio.play().catch(() => { });
          }
        }
      };

      peer.onconnectionstatechange = () => {
        console.log("[WebRTC] Connection state:", peer.connectionState);
        pushCallEvent(
          `Conn: ${peer.connectionState}`,
          peer.connectionState === "connected"
            ? "ok"
            : peer.connectionState === "failed"
              ? "err"
              : "info",
        );
        if (peer.connectionState === "failed" || peer.connectionState === "disconnected") {
          console.warn(
            `[WebRTC] connectionState=${peer.connectionState} → attempting ICE restart`,
          );
          void triggerIceRestart();
          if (!callDisconnectDeadlineRef.current) {
            callDisconnectDeadlineRef.current = Date.now() + 120000;
          }
        } else if (peer.connectionState === "connected") {
          callDisconnectDeadlineRef.current = null;
          peerReconnectingRef.current = false;
          if (callDisconnectedTimerRef.current) {
            window.clearTimeout(callDisconnectedTimerRef.current);
            callDisconnectedTimerRef.current = null;
          }
        }
      };

      peerConnectionRef.current = peer;
      return peer;
    },
    [logSelectedIceRoute, stopCall, pushCallEvent, attachControlChannel],
  );

  return {
    setupPeerConnection,
  };
}
