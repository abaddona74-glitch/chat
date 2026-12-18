import { Dispatch, SetStateAction, MutableRefObject, useEffect } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { CallStatus } from "../types";

type NetworkWatchOptions = {
  setNetworkOnline: Dispatch<SetStateAction<boolean>>;
  callDisconnectedTimerRef: MutableRefObject<number | null>;
  callDisconnectDeadlineRef: MutableRefObject<number | null>;
  peerReconnectingRef: MutableRefObject<boolean>;
  socketRef: MutableRefObject<Socket | null>;
  flushOutboxQueueRef: MutableRefObject<(() => Promise<void>) | null>;
  callStatusRef: MutableRefObject<CallStatus>;
  stopCall: (keepRemoteState?: boolean, keepPersistentState?: boolean) => void;
};

/** Follows the device going online and offline. */
export function useNetworkWatch({
  setNetworkOnline,
  callDisconnectedTimerRef,
  callDisconnectDeadlineRef,
  peerReconnectingRef,
  socketRef,
  flushOutboxQueueRef,
  callStatusRef,
  stopCall,
}: NetworkWatchOptions) {
  useEffect(() => {
    const onOnline = () => {
      setNetworkOnline(true);
      if (callDisconnectedTimerRef.current) {
        window.clearTimeout(callDisconnectedTimerRef.current);
        callDisconnectedTimerRef.current = null;
      }
      callDisconnectDeadlineRef.current = null;
      peerReconnectingRef.current = false;
      toast.success("Internet tiklandi. Aloqa ulandi.", {
        id: "net-status",
        duration: 3000,
      });
      if (socketRef.current && !socketRef.current.connected) {
        console.info("[Network] Online event received — reconnecting socket immediately");
        socketRef.current.connect();
      }
      void flushOutboxQueueRef.current?.();
    };

    const onOffline = () => {
      setNetworkOnline(false);
      if (callStatusRef.current !== "idle") {
        if (callDisconnectDeadlineRef.current === null) {
          callDisconnectDeadlineRef.current = Date.now() + 120000;
        }
        toast("Internet uzildi. Qayta ulanish kutilmoqda...", {
          id: "net-status",
          duration: 5000,
        });
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [stopCall]);

  return {

  };
}
