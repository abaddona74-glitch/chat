import { MutableRefObject, RefObject, Dispatch, SetStateAction, useState, useRef } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { ScreenRate, loadScreenRate, saveScreenRate, screenRateConstraint, screenShareOptions, applySenderRate, readSentFps } from "../lib/screenShare";

type ScreenShareOptions = {
  peerConnectionRef: MutableRefObject<RTCPeerConnection | null>;
  localScreenStreamRef: MutableRefObject<MediaStream | null>;
  localVideoRef: RefObject<HTMLVideoElement>;
  setLocalScreenFullscreen: Dispatch<SetStateAction<boolean>>;
  socketRef: MutableRefObject<Socket | null>;
  callPeerIdRef: MutableRefObject<string | null>;
  callGroupIdRef: MutableRefObject<string | null>;
  /** The other side can play the computer's sound next to the voice; older versions would lose the voice. */
  peerPlaysScreenAudio: () => boolean;
};

/** Screen sharing during a direct call. */
export function useScreenShare({
  peerConnectionRef,
  localScreenStreamRef,
  localVideoRef,
  setLocalScreenFullscreen,
  socketRef,
  callPeerIdRef,
  callGroupIdRef,
  peerPlaysScreenAudio,
}: ScreenShareOptions) {
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [screenRate, setScreenRate] = useState<ScreenRate>(loadScreenRate);
  const isScreenSharingInFlightRef = useRef(false);

  const stopScreenShare = async () => {
    const peer = peerConnectionRef.current;
    const screenTracks = localScreenStreamRef.current?.getTracks() ?? [];
    screenTracks.forEach((t) => {
      t.onended = null;
      t.stop();
    });
    localScreenStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;

    setIsScreenSharing(false);
    setLocalScreenFullscreen(false);

    if (!peer || !socketRef.current || !callPeerIdRef.current) return;

    for (const sender of peer.getSenders()) {
      if (sender.track && screenTracks.includes(sender.track)) peer.removeTrack(sender);
    }

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    socketRef.current.emit("call:renegotiate", {
      recipientId: callPeerIdRef.current,
      type: "offer",
      sdp: offer,
    });
  };

  const getScreenSender = () => {
    const track = localScreenStreamRef.current?.getVideoTracks()[0];
    if (!track) return undefined;
    return peerConnectionRef.current?.getSenders().find((x) => x.track === track);
  };

  const changeScreenRate = async (rate: ScreenRate) => {
    setScreenRate(rate);
    saveScreenRate(rate);
    const sender = getScreenSender();
    if (!sender?.track) return;
    try {
      await sender.track.applyConstraints(screenRateConstraint(rate));
      await applySenderRate(sender, rate);
    } catch (err) {
      console.warn("[Screen] could not change the frame rate:", err);
      toast.error("Tezlik o'zgarmadi. Ekranni qayta ulashsangiz, yangi tezlik ishlaydi.");
    }
  };

  const readScreenFps = async () => {
    const sender = getScreenSender();
    return sender ? readSentFps(sender) : null;
  };

  const toggleScreenShare = async () => {
    if (callGroupIdRef.current) {
      toast("Guruh qo'ng'irog'ida ekran ulashish hozircha o'chirilgan.");
      return;
    }
    if (
      !peerConnectionRef.current ||
      !socketRef.current ||
      !callPeerIdRef.current ||
      isScreenSharingInFlightRef.current
    ) {
      return;
    }

    isScreenSharingInFlightRef.current = true;
    try {
      if (localScreenStreamRef.current || isScreenSharing) {
        await stopScreenShare();
        return;
      }

      const stream = await navigator.mediaDevices
        .getDisplayMedia(screenShareOptions(screenRate))
        .catch(() => null);
      if (!stream) return;

      localScreenStreamRef.current = stream;
      setIsScreenSharing(true);

      stream.getTracks().forEach((t) => {
        if (t.kind === "video") {
          if ("contentHint" in t) {
            t.contentHint = "detail";
          }
          const sender = peerConnectionRef.current!.addTrack(t, stream);
          applySenderRate(sender, screenRate).catch((err) =>
            console.warn("[Screen] could not set the frame rate limit:", err),
          );
          t.onended = () => {
            if (localScreenStreamRef.current === stream) {
              void stopScreenShare().catch(console.error);
            }
          };
        } else if (peerPlaysScreenAudio()) {
          if ("contentHint" in t) t.contentHint = "music";
          peerConnectionRef.current!.addTrack(t, stream);
        } else {
          t.stop();
          toast("Suhbatdoshning ilovasi eski, unga kompyuter ovozi bormaydi.");
        }
      });

      requestAnimationFrame(() => {
        const el = localVideoRef.current;
        if (el && el.srcObject !== stream) {
          el.srcObject = stream;
          el.play().catch(() => { });
        }
      });

      const offer = await peerConnectionRef.current.createOffer();
      await peerConnectionRef.current.setLocalDescription(offer);
      socketRef.current.emit("call:renegotiate", {
        recipientId: callPeerIdRef.current,
        type: "offer",
        sdp: offer,
      });
    } catch (err) {
      console.error(err);
    } finally {
      isScreenSharingInFlightRef.current = false;
    }
  };

  return {
    changeScreenRate,
    readScreenFps,
    toggleScreenShare,
    isScreenSharing,
    setIsScreenSharing,
    screenRate,
    isScreenSharingInFlightRef,
  };
}
