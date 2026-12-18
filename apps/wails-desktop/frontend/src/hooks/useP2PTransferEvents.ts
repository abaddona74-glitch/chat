import { Dispatch, SetStateAction, useEffect } from "react";
import toast from "react-hot-toast";
import { P2PTransferItem } from "../lib/p2p";
import { EventsOn, EventsOff } from "../platform/bridge";

type P2PTransferEventsOptions = {
  isWails: boolean;
  setP2pTransfers: Dispatch<SetStateAction<Record<string, P2PTransferItem>>>;
};

/** Progress events of direct file transfers. */
export function useP2PTransferEvents({
  isWails,
  setP2pTransfers,
}: P2PTransferEventsOptions) {
  // ── LISTEN FOR P2P TRANSFER EVENTS ──
  useEffect(() => {
    if (!isWails) return;

    EventsOn("p2p:progress", (payload: any) => {
      if (!payload?.transferId) return;
      setP2pTransfers((prev) => {
        const item = prev[payload.transferId];
        if (!item) return prev;
        return {
          ...prev,
          [payload.transferId]: {
            ...item,
            status: "transferring",
            bytes: Number(payload.bytes) || 0,
            speed: String(payload.speed || "0 MB/s"),
            percent: Number(payload.percent) || 0,
          },
        };
      });
    });

    EventsOn("p2p:completed", (payload: any) => {
      if (!payload?.transferId) return;
      setP2pTransfers((prev) => {
        const item = prev[payload.transferId];
        if (!item) return prev;
        return {
          ...prev,
          [payload.transferId]: {
            ...item,
            status: "completed",
            percent: 100,
            filePath: payload.savePath || item.filePath,
          },
        };
      });
      toast.success("ZeroTier P2P: Fayl to'liq uzatildi!");
    });

    EventsOn("p2p:error", (payload: any) => {
      if (!payload?.transferId) return;
      setP2pTransfers((prev) => {
        const item = prev[payload.transferId];
        if (!item) return prev;
        return {
          ...prev,
          [payload.transferId]: {
            ...item,
            status: "failed",
            error: String(payload.error || "Xatolik yuz berdi"),
          },
        };
      });
      toast.error(`ZeroTier P2P xatosi: ${payload.error || "Ulanish uzildi"}`);
    });

    return () => {
      EventsOff("p2p:progress");
      EventsOff("p2p:completed");
      EventsOff("p2p:error");
    };
  }, [isWails]);

  return {

  };
}
