import { MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { ControlMessage, ControlNotice, EndReason, RemoteControlLink, RemoteInput } from "../lib/remoteControl";
import {
  EventsOff,
  EventsOn,
  SendRemoteControlInput,
  StartRemoteControl,
  StopRemoteControl,
  canBeControlled,
  isNativeMobileRuntime,
} from "../platform/bridge";
import { CallStatus } from "../types";

// Both sides open the channel under this number, so it needs no announcement of its own.
const CHANNEL_ID = 21;
/** Above this much unsent data mouse moves are dropped: a late move is worse than a missing one. */
const MAX_UNSENT_BYTES = 32 * 1024;

type RemoteControlOptions = {
  callStatus: CallStatus;
  isScreenSharing: boolean;
  localScreenStreamRef: MutableRefObject<MediaStream | null>;
  /** Name of the other side of the call. */
  getPeerName: () => string;
  openRemoteScreen: () => void;
  /** Shows a desktop notification when the sharer is in another program. */
  notifyAsk: (title: string, body: string) => void;
};

const START_ERRORS: Record<string, string> = {
  "not-screen": "Oyna ulashilganda boshqaruv berilmaydi. Butun ekranni ulashing.",
  "unknown-screen": "Qaysi monitor ulashilgani aniqlanmadi. Ekranni qayta ulashib ko'ring.",
  "no-hotkey": "Boshqaruvni to'xtatish tugmalari band. Ctrl+Alt+Q ishlatayotgan dasturni yoping.",
};

function endText(side: "sharer" | "viewer", reason: EndReason, name: string): string | null {
  switch (reason) {
    case "taken-back":
      return side === "sharer" ? "Boshqaruv qaytarib olindi." : `${name} boshqaruvni qaytarib oldi.`;
    case "released":
      return side === "sharer" ? `${name} boshqarishni tugatdi.` : null;
    case "connection":
      return "Aloqa uzildi, boshqaruv to'xtadi.";
    case "failed":
      return "Boshqaruv to'xtadi: ulashilgan kompyuterda xatolik.";
    default: // the shared screen went away in front of their eyes
      return null;
  }
}

/** Asking for, giving and taking back control of a shared screen in a direct call. */
export function useRemoteControl(options: RemoteControlOptions) {
  const { callStatus, isScreenSharing, localScreenStreamRef } = options;
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const channelRef = useRef<RTCDataChannel | null>(null);
  const linkRef = useRef<RemoteControlLink | null>(null);

  if (!linkRef.current) {
    linkRef.current = new RemoteControlLink({
      canControl: !isNativeMobileRuntime,
      send: (message: ControlMessage) => {
        const channel = channelRef.current;
        if (channel?.readyState !== "open") return false;
        if (message.t === "input" && channel.bufferedAmount > MAX_UNSENT_BYTES) {
          message = { ...message, events: message.events.filter((e) => e.t !== "move") };
        }
        channel.send(JSON.stringify(message));
        return true;
      },
      native: {
        start: async () => {
          const track = localScreenStreamRef.current?.getVideoTracks()[0];
          const { width = 0, height = 0 } = track?.getSettings() ?? {};
          return StartRemoteControl(optionsRef.current.getPeerName(), track?.label ?? "", width, height);
        },
        play: SendRemoteControlInput,
        stop: StopRemoteControl,
      },
      onChange: (next) => setControl(next),
      notice: (notice) => showNotice(notice),
    });
  }
  const link = linkRef.current;
  const [control, setControl] = useState(link.snapshot);

  const showNotice = (notice: ControlNotice) => {
    const { getPeerName, openRemoteScreen, notifyAsk } = optionsRef.current;
    const name = getPeerName();
    switch (notice.kind) {
      case "asked":
        if (!document.hasFocus()) notifyAsk("Boshqarish so'rovi", `${name} kompyuteringizni boshqarmoqchi.`);
        break;
      case "ask-expired":
        toast("Javob bo'lmadi. Qayta so'rab ko'ring.");
        break;
      case "declined":
        toast(`${name} boshqarishga ruxsat bermadi.`);
        break;
      case "granted":
        if (notice.asked) {
          openRemoteScreen();
          toast.success("Ruxsat berildi. Boshqarishingiz mumkin.");
        } else {
          // Not opened by itself: whatever is being typed now must not go to the other computer.
          toast.success(`${name} kompyuterini boshqarishni sizga berdi. Ekranni katta oching.`, { duration: 6000 });
        }
        break;
      case "start-failed":
        toast.error(START_ERRORS[notice.error] ?? "Boshqaruvni berib bo'lmadi.", { duration: 6000 });
        break;
      case "ended": {
        const text = endText(notice.side, notice.reason, name);
        if (text) toast(text, { id: "remote-control-ended" });
        break;
      }
    }
  };

  const attachPeer = useCallback((peer: RTCPeerConnection) => {
    link.closed();
    const channel = peer.createDataChannel("remote-control", { negotiated: true, id: CHANNEL_ID });
    channelRef.current = channel;
    const isCurrent = () => channelRef.current === channel;
    channel.onopen = () => isCurrent() && link.opened();
    channel.onclose = () => isCurrent() && link.closed();
    channel.onmessage = (event) => {
      if (!isCurrent()) return;
      let message: unknown;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      link.receive(message);
    };
    peer.addEventListener("connectionstatechange", () => {
      if (isCurrent() && ["disconnected", "failed", "closed"].includes(peer.connectionState)) link.dropped();
    });
  }, [link]);

  // Every way a share ends goes through this flag, so control cannot outlive it.
  useEffect(() => {
    const surface = localScreenStreamRef.current?.getVideoTracks()[0]?.getSettings().displaySurface;
    link.setShare(isScreenSharing ? canBeControlled && surface === "monitor" : null);
  }, [isScreenSharing]);

  useEffect(() => {
    if (callStatus === "idle") link.closed();
  }, [callStatus]);

  useEffect(() => {
    EventsOn("remote-control:ended", (reason: string) => link.nativeEnded(reason));
    EventsOn("remote-control:blocked", (on: boolean) => link.nativeBlocked(on));
    return () => {
      link.closed();
      EventsOff("remote-control:ended");
      EventsOff("remote-control:blocked");
    };
  }, [link]);

  return {
    control,
    attachControlChannel: attachPeer,
    askControl: () => link.ask(),
    cancelAskControl: () => link.cancelAsk(),
    acceptControl: () => link.accept(),
    declineControl: () => link.decline(),
    giveControl: () => link.give(),
    takeBackControl: () => link.takeBack(),
    releaseControl: () => link.release(),
    sendControlInput: useCallback((events: RemoteInput[]) => link.input(events), [link]),
    peerPlaysScreenAudio: () => link.snapshot.peerPlaysScreenAudio,
  };
}

export type RemoteControl = ReturnType<typeof useRemoteControl>;
