import { MutableRefObject, Dispatch, SetStateAction, useCallback } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { CallStatus } from "../types";

type CallMicMuteOptions = {
  callStatusRef: MutableRefObject<CallStatus>;
  callMicMutedRef: MutableRefObject<boolean>;
  setCallMicMuted: Dispatch<SetStateAction<boolean>>;
  localCallStreamRef: MutableRefObject<MediaStream | null>;
  localScreenStreamRef: MutableRefObject<MediaStream | null>;
  peerConnectionRef: MutableRefObject<RTCPeerConnection | null>;
  callGroupIdRef: MutableRefObject<string | null>;
  socketRef: MutableRefObject<Socket | null>;
  currentUserIdRef: MutableRefObject<string>;
  setGroupCallParticipants: Dispatch<SetStateAction<{ userId: string; speaking: boolean; }[]>>;
};

/** Muting this side of the call. */
export function useCallMicMute({
  callStatusRef,
  callMicMutedRef,
  setCallMicMuted,
  localCallStreamRef,
  localScreenStreamRef,
  peerConnectionRef,
  callGroupIdRef,
  socketRef,
  currentUserIdRef,
  setGroupCallParticipants,
}: CallMicMuteOptions) {
  const toggleCallMicMute = useCallback(() => {
    if (callStatusRef.current === "idle") return;

    const nextMuted = !callMicMutedRef.current;
    setCallMicMuted(nextMuted);

    const localStream = localCallStreamRef.current;
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.getSenders().forEach((sender) => {
        const isScreenSound = localScreenStreamRef.current?.getAudioTracks().includes(sender.track!);
        if (sender.track?.kind === "audio" && !isScreenSound) {
          sender.track.enabled = !nextMuted;
        }
      });
    }

    if (callGroupIdRef.current) {
      if (nextMuted) {
        socketRef.current?.emit("group:call:speaking", {
          groupId: callGroupIdRef.current,
          speaking: false,
        });
      }
      const myId = currentUserIdRef.current;
      if (myId) {
        setGroupCallParticipants((prev) =>
          prev.map((p) => (p.userId === myId ? { ...p, speaking: false } : p)),
        );
      }
    }

    toast(nextMuted ? "Mikrofon o'chirildi" : "Mikrofon yoqildi");
  }, []);

  return {
    toggleCallMicMute,
  };
}
