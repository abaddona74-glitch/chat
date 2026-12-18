import { MutableRefObject, Dispatch, SetStateAction, useRef, useCallback } from "react";
import { Socket } from "socket.io-client";
import { getRtcConfiguration } from "../lib/webrtc";
import { CallStatus } from "../types";
import { toMediaElementVolume } from "../utils/formatters";

type GroupPeersOptions = {
  groupPeerStatsTimersRef: MutableRefObject<Map<string, number>>;
  setParticipantLatencyMs: Dispatch<SetStateAction<Record<string, number>>>;
  groupAudioContextRef: MutableRefObject<AudioContext | null>;
  groupAudioMasterGainRef: MutableRefObject<GainNode | null>;
  groupAudioDestinationRef: MutableRefObject<MediaStreamAudioDestinationNode | null>;
  groupAudioSilentGainRef: MutableRefObject<GainNode | null>;
  groupParticipantAudiosRef: MutableRefObject<Map<string, HTMLAudioElement>>;
  participantVolumesRef: MutableRefObject<Record<string, number>>;
  speakerVolumeRef: MutableRefObject<number>;
  selectedAudioOutputRef: MutableRefObject<string>;
  callStatusRef: MutableRefObject<CallStatus>;
  groupAudioNodesRef: MutableRefObject<Map<string, { source: MediaStreamAudioSourceNode; gain: GainNode; stream: MediaStream; track: MediaStreamTrack; }>>;
  groupRemoteAudioTracksRef: MutableRefObject<Map<string, MediaStreamTrack>>;
  groupRemoteDescriptionSetRef: MutableRefObject<Map<string, boolean>>;
  groupRemoteIceCandidatesBufferRef: MutableRefObject<Map<string, RTCIceCandidateInit[]>>;
  localCallStreamRef: MutableRefObject<MediaStream | null>;
  socketRef: MutableRefObject<Socket | null>;
  callGroupIdRef: MutableRefObject<string | null>;
  logSelectedIceRoute: (peer: RTCPeerConnection, scope: string) => Promise<void>;
};

/** WebRTC connections and audio mixing of a group call. */
export function useGroupPeers({
  groupPeerStatsTimersRef,
  setParticipantLatencyMs,
  groupAudioContextRef,
  groupAudioMasterGainRef,
  groupAudioDestinationRef,
  groupAudioSilentGainRef,
  groupParticipantAudiosRef,
  participantVolumesRef,
  speakerVolumeRef,
  selectedAudioOutputRef,
  callStatusRef,
  groupAudioNodesRef,
  groupRemoteAudioTracksRef,
  groupRemoteDescriptionSetRef,
  groupRemoteIceCandidatesBufferRef,
  localCallStreamRef,
  socketRef,
  callGroupIdRef,
  logSelectedIceRoute,
}: GroupPeersOptions) {
  const groupPeerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(
    new Map(),
  );

  const stopGroupPeerStats = useCallback((targetUserId: string) => {
    const timer = groupPeerStatsTimersRef.current.get(targetUserId);
    if (typeof timer === "number") {
      window.clearInterval(timer);
      groupPeerStatsTimersRef.current.delete(targetUserId);
    }
    setParticipantLatencyMs((prev) => {
      if (!(targetUserId in prev)) return prev;
      const next = { ...prev };
      delete next[targetUserId];
      return next;
    });
  }, []);

  const updateGroupPeerLatency = useCallback(
    async (targetUserId: string, peer: RTCPeerConnection) => {
      try {
        const stats = await peer.getStats();
        let rttSec: number | null = null;

        stats.forEach((report) => {
          if (
            report.type === "candidate-pair" &&
            (report as RTCStats & { state?: string }).state === "succeeded"
          ) {
            const pair = report as RTCStats & {
              currentRoundTripTime?: number;
              nominated?: boolean;
              selected?: boolean;
            };
            const candidateRtt = pair.currentRoundTripTime;
            const selected = Boolean(pair.nominated || pair.selected);
            if (
              typeof candidateRtt === "number" &&
              Number.isFinite(candidateRtt) &&
              selected
            ) {
              rttSec = candidateRtt;
            }
          }

          if (rttSec == null && report.type === "remote-inbound-rtp") {
            const inbound = report as RTCStats & { roundTripTime?: number };
            if (
              typeof inbound.roundTripTime === "number" &&
              Number.isFinite(inbound.roundTripTime)
            ) {
              rttSec = inbound.roundTripTime;
            }
          }
        });

        if (rttSec == null) return;
        const latencyMs = Math.max(0, Math.round(rttSec * 1000));
        setParticipantLatencyMs((prev) =>
          prev[targetUserId] === latencyMs
            ? prev
            : { ...prev, [targetUserId]: latencyMs },
        );
      } catch {
        // Ignore transient getStats errors while renegotiating.
      }
    },
    [],
  );

  const ensureGroupAudioGraph = useCallback(() => {
    let ctx = groupAudioContextRef.current;
    if (!ctx || ctx.state === "closed") {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      ctx = new AudioContextClass();
      groupAudioContextRef.current = ctx;
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => { });
    }

    let master = groupAudioMasterGainRef.current;
    let dest = groupAudioDestinationRef.current;

    if (!dest || !master) {
      dest = ctx.createMediaStreamDestination();
      groupAudioDestinationRef.current = dest;

      master = ctx.createGain();
      master.gain.value = 1.0;

      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      master.connect(silentGain);
      silentGain.connect(ctx.destination);
      groupAudioSilentGainRef.current = silentGain;

      groupAudioMasterGainRef.current = master;
    }

    return { ctx, dest, master };
  }, []);

  const attachGroupParticipantTrack = useCallback(
    (targetUserId: string, track: MediaStreamTrack) => {
      // 1. Direct dedicated HTMLAudioElement for this participant (rock-solid native WebRTC playback)
      let audioEl = groupParticipantAudiosRef.current.get(targetUserId);
      if (!audioEl) {
        audioEl = document.createElement("audio");
        audioEl.autoplay = true;
        (audioEl as any).playsInline = true;
        audioEl.style.display = "none";
        document.body.appendChild(audioEl);
        groupParticipantAudiosRef.current.set(targetUserId, audioEl);
      }
      const stream = new MediaStream([track]);
      audioEl.srcObject = stream;
      audioEl.muted = false;
      audioEl.play().catch(() => { });
      const savedVol = participantVolumesRef.current[targetUserId] ?? 100;
      audioEl.volume = Math.max(
        0,
        Math.min(
          1,
          (savedVol / 100) * toMediaElementVolume(speakerVolumeRef.current),
        ),
      );
      if (
        selectedAudioOutputRef.current &&
        typeof (audioEl as any).setSinkId === "function"
      ) {
        (audioEl as any)
          .setSinkId(selectedAudioOutputRef.current)
          .catch((err: any) => {
            console.warn("[WebRTC] group audio setSinkId failed:", err);
          });
      }

      let attempts = 0;
      const tryPlay = () => {
        if (callStatusRef.current === "idle") return;
        attempts++;
        audioEl!
          .play()
          .then(() => {
            console.log(
              `[WebRTC] Group remote audio playing for ${targetUserId} (attempt ${attempts})`,
            );
          })
          .catch((err) => {
            console.warn(
              `[WebRTC] group audio.play() for ${targetUserId} attempt ${attempts} failed:`,
              err,
            );
            if (attempts < 20) {
              setTimeout(tryPlay, 300);
            }
          });
      };
      tryPlay();

      track.onunmute = () => {
        console.log(
          `[WebRTC] Group remote audio track unmuted for ${targetUserId}`,
        );
        attempts = 0;
        tryPlay();
      };

      // 2. Also maintain WebAudio graph for visualizer / CallOverlay level meters
      try {
        const { ctx, master } = ensureGroupAudioGraph();
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => { });
        }

        const prev = groupAudioNodesRef.current.get(targetUserId);
        if (prev) {
          if (prev.track.id === track.id) {
            groupRemoteAudioTracksRef.current.set(targetUserId, track);
            return;
          }
          try {
            prev.source.disconnect();
            prev.gain.disconnect();
          } catch { }
          groupAudioNodesRef.current.delete(targetUserId);
        }

        const source = ctx.createMediaStreamSource(stream);
        const gain = ctx.createGain();
        gain.gain.value = Math.max(0, savedVol / 100);

        source.connect(gain);
        gain.connect(master);

        groupAudioNodesRef.current.set(targetUserId, {
          source,
          gain,
          stream,
          track,
        });
      } catch (err) {
        console.warn("[WebRTC] attachGroupParticipantTrack WebAudio warning:", err);
      }

      groupRemoteAudioTracksRef.current.set(targetUserId, track);
    },
    [ensureGroupAudioGraph],
  );

  const detachGroupParticipantTrack = useCallback((targetUserId: string) => {
    const audioEl = groupParticipantAudiosRef.current.get(targetUserId);
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.srcObject = null;
        audioEl.remove();
      } catch { }
      groupParticipantAudiosRef.current.delete(targetUserId);
    }

    const node = groupAudioNodesRef.current.get(targetUserId);
    if (node) {
      try {
        node.source.disconnect();
        node.gain.disconnect();
      } catch { }
      groupAudioNodesRef.current.delete(targetUserId);
    }
    groupRemoteAudioTracksRef.current.delete(targetUserId);
  }, []);

  const removeGroupPeerConnection = useCallback(
    (targetUserId: string) => {
      stopGroupPeerStats(targetUserId);
      const peer = groupPeerConnectionsRef.current.get(targetUserId);
      if (peer) {
        peer.close();
        groupPeerConnectionsRef.current.delete(targetUserId);
      }
      groupRemoteDescriptionSetRef.current.delete(targetUserId);
      groupRemoteIceCandidatesBufferRef.current.delete(targetUserId);
      detachGroupParticipantTrack(targetUserId);
    },
    [detachGroupParticipantTrack, stopGroupPeerStats],
  );

  const setupGroupPeerConnection = useCallback(
    (targetUserId: string) => {
      removeGroupPeerConnection(targetUserId);

      const peer = new RTCPeerConnection(getRtcConfiguration());

      const localStream = localCallStreamRef.current;
      if (localStream) {
        localStream
          .getTracks()
          .forEach((track) => peer.addTrack(track, localStream));
      }

      groupRemoteDescriptionSetRef.current.set(targetUserId, false);
      // ⚠️ DO NOT reset buffer if it already has candidates buffered during ringing.
      // Only initialize if not present.
      if (!groupRemoteIceCandidatesBufferRef.current.has(targetUserId)) {
        groupRemoteIceCandidatesBufferRef.current.set(targetUserId, []);
      }

      peer.onicecandidate = (event) => {
        if (!event.candidate || !socketRef.current || !callGroupIdRef.current) {
          return;
        }
        socketRef.current.emit("group:call:ice-candidate", {
          groupId: callGroupIdRef.current,
          toUserId: targetUserId,
          candidate: event.candidate.toJSON(),
        });
      };

      peer.ontrack = (event) => {
        if (event.track.kind !== "audio") {
          return;
        }
        attachGroupParticipantTrack(targetUserId, event.track);
        event.track.onended = () => {
          detachGroupParticipantTrack(targetUserId);
        };
      };

      peer.onconnectionstatechange = () => {
        if (peer.connectionState === "connected") {
          void updateGroupPeerLatency(targetUserId, peer);
          void logSelectedIceRoute(peer, `group:${targetUserId}`);
        }
        if (
          peer.connectionState === "failed" ||
          peer.connectionState === "closed"
        ) {
          removeGroupPeerConnection(targetUserId);
        }
      };

      const existingTimer = groupPeerStatsTimersRef.current.get(targetUserId);
      if (typeof existingTimer === "number") {
        window.clearInterval(existingTimer);
        groupPeerStatsTimersRef.current.delete(targetUserId);
      }
      void updateGroupPeerLatency(targetUserId, peer);
      const timer = window.setInterval(() => {
        void updateGroupPeerLatency(targetUserId, peer);
      }, 2000);
      groupPeerStatsTimersRef.current.set(targetUserId, timer);

      groupPeerConnectionsRef.current.set(targetUserId, peer);
      return peer;
    },
    [
      attachGroupParticipantTrack,
      detachGroupParticipantTrack,
      logSelectedIceRoute,
      removeGroupPeerConnection,
      updateGroupPeerLatency,
    ],
  );

  return {
    groupPeerConnectionsRef,
    removeGroupPeerConnection,
    setupGroupPeerConnection,
  };
}
