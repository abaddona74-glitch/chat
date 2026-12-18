import { MutableRefObject, useCallback } from "react";
import toast from "react-hot-toast";
import { CallStatus } from "../types";

type ForceReconnectOptions = {
  callStatusRef: MutableRefObject<CallStatus>;
  callPeerIdRef: MutableRefObject<string | null>;
  peerConnectionRef: MutableRefObject<RTCPeerConnection | null>;
  callDisconnectDeadlineRef: MutableRefObject<number | null>;
  peerReconnectingRef: MutableRefObject<boolean>;
  startCall: (overridePeerId?: string | undefined, isUpdateResume?: boolean | undefined) => Promise<void>;
};

/** Restarts a direct call whose connection was lost. */
export function useForceReconnect({
  callStatusRef,
  callPeerIdRef,
  peerConnectionRef,
  callDisconnectDeadlineRef,
  peerReconnectingRef,
  startCall,
}: ForceReconnectOptions) {
  const forceReconnectCall = useCallback(async () => {
    if (callStatusRef.current === "idle") return;
    const peerId = callPeerIdRef.current;
    if (!peerId) return;
    console.info(`[Call] 🔄 forceReconnectCall requested for peer: ${peerId}`);
    toast("Qo'ng'iroq qayta ulanmoqda...", { id: "force-reconnect", duration: 3000 });
    try {
      if (peerConnectionRef.current) {
        try {
          peerConnectionRef.current.close();
        } catch { }
        peerConnectionRef.current = null;
      }
      callDisconnectDeadlineRef.current = null;
      peerReconnectingRef.current = false;
      await startCall(peerId, true);
    } catch (err) {
      console.error("[Call] forceReconnectCall failed:", err);
      toast.error("Qayta ulanishda xatolik yuz berdi");
    }
  }, [startCall]);

  return {
    forceReconnectCall,
  };
}
