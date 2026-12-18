import { useCallback } from "react";
import { FORCE_WEBRTC_RELAY } from "../lib/webrtc";

type IceRouteLogOptions = {
  pushCallEvent: (msg: string, level?: "info" | "warn" | "ok" | "err") => void;
};

/** Logs the network route a call ended up using. */
export function useIceRouteLog({
  pushCallEvent,
}: IceRouteLogOptions) {
  const logSelectedIceRoute = useCallback(
    async (peer: RTCPeerConnection, scope: string) => {
      try {
        const stats = await peer.getStats();
        let selectedPair: any = null;
        const localCandidates = new Map<
          string,
          { candidateType?: string; protocol?: string; relayProtocol?: string }
        >();
        const remoteCandidates = new Map<
          string,
          { candidateType?: string; protocol?: string; relayProtocol?: string }
        >();

        stats.forEach((report) => {
          if (report.type === "local-candidate") {
            localCandidates.set(
              report.id,
              report as {
                candidateType?: string;
                protocol?: string;
                relayProtocol?: string;
              },
            );
            return;
          }
          if (report.type === "remote-candidate") {
            remoteCandidates.set(
              report.id,
              report as {
                candidateType?: string;
                protocol?: string;
                relayProtocol?: string;
              },
            );
            return;
          }
          if (report.type === "candidate-pair") {
            const pair = report as any;
            if (
              pair.state === "succeeded" &&
              (pair.nominated || pair.selected)
            ) {
              selectedPair = pair;
            }
          }
        });

        if (!selectedPair) {
          console.warn(`[WebRTC][${scope}] selected candidate pair topilmadi`);
          return;
        }

        const pair: any = selectedPair;

        const local = pair.localCandidateId
          ? localCandidates.get(pair.localCandidateId)
          : undefined;
        const remote = pair.remoteCandidateId
          ? remoteCandidates.get(pair.remoteCandidateId)
          : undefined;

        console.log(`[WebRTC][${scope}] selected route`, {
          forceRelay: FORCE_WEBRTC_RELAY,
          localType: local?.candidateType,
          localProtocol: local?.protocol,
          localRelayProtocol: local?.relayProtocol,
          remoteType: remote?.candidateType,
          remoteProtocol: remote?.protocol,
          remoteRelayProtocol: remote?.relayProtocol,
          rttSec: pair.currentRoundTripTime,
        });
        // Surface in overlay event log
        const lt = local?.candidateType ?? "?";
        const rt = remote?.candidateType ?? "?";
        const rttMs = pair.currentRoundTripTime
          ? Math.round(pair.currentRoundTripTime * 1000)
          : null;
        const isP2P = lt !== "relay" && rt !== "relay";
        pushCallEvent(
          `route ${lt}↔${rt}${rttMs !== null ? ` (${rttMs}ms)` : ""} ${isP2P ? "P2P" : "TURN"}`,
          isP2P ? "ok" : "info",
        );
      } catch (err) {
        console.warn(`[WebRTC][${scope}] getStats route log xato:`, err);
      }
    },
    [pushCallEvent],
  );

  return {
    logSelectedIceRoute,
  };
}
