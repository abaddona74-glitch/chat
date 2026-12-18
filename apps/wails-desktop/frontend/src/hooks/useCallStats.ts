import { MutableRefObject, useState, useRef, useEffect } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { CallStatus } from "../types";

type CallStatsOptions = {
  callStatus: CallStatus;
  peerConnectionRef: MutableRefObject<RTCPeerConnection | null>;
  groupPeerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  callGroupIdRef: MutableRefObject<string | null>;
  socketRef: MutableRefObject<Socket | null>;
  peerReconnectingRef: MutableRefObject<boolean>;
  callStatusRef: MutableRefObject<CallStatus>;
  callDisconnectDeadlineRef: MutableRefObject<number | null>;
  stopCall: (keepRemoteState?: boolean, keepPersistentState?: boolean) => void;
  currentUserIdRef: MutableRefObject<string>;
  callPeerIdRef: MutableRefObject<string | null>;
  forceReconnectCallRef: MutableRefObject<(() => Promise<void>) | null>;
  lastIceRestartTsRef: MutableRefObject<number>;
  triggerDirectIceRestartRef: MutableRefObject<(() => Promise<void>) | null>;
  remoteAudioRef: MutableRefObject<HTMLAudioElement | null>;
};

/** Live connection statistics of the current call. */
export function useCallStats({
  callStatus,
  peerConnectionRef,
  groupPeerConnectionsRef,
  callGroupIdRef,
  socketRef,
  peerReconnectingRef,
  callStatusRef,
  callDisconnectDeadlineRef,
  stopCall,
  currentUserIdRef,
  callPeerIdRef,
  forceReconnectCallRef,
  lastIceRestartTsRef,
  triggerDirectIceRestartRef,
  remoteAudioRef,
}: CallStatsOptions) {
  const [callStats, setCallStats] = useState<{
    upKbps: number;
    downKbps: number;
    rttMs: number | null;
    lossPct: number | null;
    durationSec: number;
    jitterMs: number | null;
    codec: string | null;
    iceState: string;
    connState: string;
    bytesSentTotal: number;
    bytesRecvTotal: number;
    isReconnecting: boolean;
    reconnectCountdown?: number | null;
    peerReconnecting?: boolean;
  }>({
    upKbps: 0,
    downKbps: 0,
    rttMs: null,
    lossPct: null,
    durationSec: 0,
    jitterMs: null,
    codec: null,
    iceState: "new",
    connState: "new",
    bytesSentTotal: 0,
    bytesRecvTotal: 0,
    isReconnecting: false,
    reconnectCountdown: null,
    peerReconnecting: false,
  });
  const callStartTsRef = useRef<number>(0);
  const lastAutoReconnectAttemptRef = useRef<number>(0);
  // Last time THIS device had no internet / no socket during a call. Used to decide which side redials.
  const localNetLostAtRef = useRef<number>(0);
  const callStatsPrevRef = useRef<{
    ts: number;
    bytesSent: number;
    bytesRecv: number;
    packetsLost: number;
    packetsRecv: number;
  } | null>(null);

  // ── Call stats polling: bitrate up/down, RTT, packet loss, duration ──
  useEffect(() => {
    if (callStatus !== "in-call") {
      callStartTsRef.current = 0;
      callStatsPrevRef.current = null;
      setCallStats({
        upKbps: 0,
        downKbps: 0,
        rttMs: null,
        lossPct: null,
        durationSec: 0,
        jitterMs: null,
        codec: null,
        iceState: "new",
        connState: "new",
        bytesSentTotal: 0,
        bytesRecvTotal: 0,
        isReconnecting: false,
      });
      return;
    }
    if (!callStartTsRef.current) callStartTsRef.current = Date.now();

    const tick = async () => {
      try {
        const peers: RTCPeerConnection[] = [];
        if (peerConnectionRef.current) peers.push(peerConnectionRef.current);
        groupPeerConnectionsRef.current.forEach((pc) => peers.push(pc));
        if (peers.length === 0) {
          if (callGroupIdRef.current) {
            setCallStats((prev) => ({
              ...prev,
              upKbps: 0,
              downKbps: 0,
              rttMs: null,
              lossPct: null,
              jitterMs: null,
              iceState: "new",
              connState: "new",
              isReconnecting: false,
            }));
          }
          return;
        }

        let bytesSent = 0;
        let bytesRecv = 0;
        let packetsLost = 0;
        let packetsRecv = 0;
        let rttSec: number | null = null;
        let jitterSec: number | null = null;
        const codecHolder: { mime: string | null } = { mime: null };
        const codecMap = new Map<string, string>();

        for (const pc of peers) {
          const stats = await pc.getStats();
          stats.forEach((r: any) => {
            if (r.type === "codec" && r.mimeType)
              codecMap.set(r.id, r.mimeType);
          });
          stats.forEach((r: any) => {
            if (r.type === "outbound-rtp" && r.kind === "audio") {
              if (typeof r.bytesSent === "number") bytesSent += r.bytesSent;
            }
            if (r.type === "inbound-rtp" && r.kind === "audio") {
              if (typeof r.bytesReceived === "number")
                bytesRecv += r.bytesReceived;
              if (typeof r.packetsLost === "number")
                packetsLost += r.packetsLost;
              if (typeof r.packetsReceived === "number")
                packetsRecv += r.packetsReceived;
              if (
                typeof r.jitter === "number" &&
                (jitterSec == null || r.jitter > jitterSec)
              )
                jitterSec = r.jitter;
              if (!codecHolder.mime && r.codecId && codecMap.has(r.codecId))
                codecHolder.mime = codecMap.get(r.codecId) ?? null;
            }
            if (
              r.type === "candidate-pair" &&
              r.state === "succeeded" &&
              (r.nominated || r.selected)
            ) {
              if (typeof r.currentRoundTripTime === "number")
                rttSec = r.currentRoundTripTime;
            }
            if (
              rttSec == null &&
              r.type === "remote-inbound-rtp" &&
              typeof r.roundTripTime === "number"
            ) {
              rttSec = r.roundTripTime;
            }
          });
        }

        const now = Date.now();
        const prev = callStatsPrevRef.current;
        let upKbps = 0;
        let downKbps = 0;
        if (prev) {
          const dt = (now - prev.ts) / 1000;
          if (dt > 0) {
            upKbps = Math.max(
              0,
              ((bytesSent - prev.bytesSent) * 8) / 1000 / dt,
            );
            downKbps = Math.max(
              0,
              ((bytesRecv - prev.bytesRecv) * 8) / 1000 / dt,
            );
          }
        }
        callStatsPrevRef.current = {
          ts: now,
          bytesSent,
          bytesRecv,
          packetsLost,
          packetsRecv,
        };

        const totalRecv = packetsRecv + packetsLost;
        const lossPct = totalRecv > 0 ? (packetsLost / totalRecv) * 100 : null;
        const durationSec = Math.floor((now - callStartTsRef.current) / 1000);

        const isGroupCall = Boolean(callGroupIdRef.current);
        const primaryIceState = peers[0]?.iceConnectionState ?? "new";
        const primaryConnState = peers[0]?.connectionState ?? "new";

        const isConnDisconnected =
          primaryIceState === "disconnected" ||
          primaryIceState === "failed" ||
          primaryConnState === "disconnected" ||
          primaryConnState === "failed";
        const isSocketOk = socketRef.current ? socketRef.current.connected : true;
        const isOnline = navigator.onLine;
        if (!isSocketOk || !isOnline) {
          localNetLostAtRef.current = Date.now();
        }

        // Aniq uzilish holati (internet yo'q, socket uzilgan, ICE uzilgan yoki suhbatdosh uzilgan)
        const hasActiveDisconnection =
          !isSocketOk ||
          !isOnline ||
          (!isGroupCall && isConnDisconnected) ||
          peerReconnectingRef.current;

        // In-call paytida 2 daqiqalik (120 soniya) qat'iy muhlat (deadline) tizimi:
        // Internet yoki aloqa uzilib qolsa, cheksiz aylanib turmaydi, 2 daqiqadan so'ng to'xtatiladi.
        if (callStatusRef.current === "in-call" && !isGroupCall) {
          if (hasActiveDisconnection) {
            if (callDisconnectDeadlineRef.current === null) {
              callDisconnectDeadlineRef.current = Date.now() + 120000;
              console.warn(
                "[WebRTC Watchdog] Disconnection detected — started 120s deadline timer",
              );
            }
            const remaining = Math.max(
              0,
              Math.ceil((callDisconnectDeadlineRef.current - Date.now()) / 1000),
            );
            if (remaining <= 0) {
              console.error(
                "[WebRTC Watchdog] 120s deadline expired without reconnection — terminating call",
              );
              callDisconnectDeadlineRef.current = null;
              peerReconnectingRef.current = false;
              stopCall(false);
              toast.error(
                "Aloqa 2 daqiqa ichida tiklanmadi. Qo'ng'iroq tugatildi.",
                { id: "call-timeout", duration: 6000 },
              );
              return;
            }

            // AUTO-RECONNECT FALLBACK:
            // Agar internet bor bo'lsa (isSocketOk && isOnline), lekin ICE hali ham disconnected/failed bo'lsa
            // va 8 soniyadan ortiq vaqt o'tgan bo'lsa, o'lik peer'ni kutib o'tirmasdan avtomatik yangidan ulaymiz!
            const elapsedDisconnected = 120 - remaining;
            // Faqat bitta taraf qayta qo'ng'iroq qiladi (aks holda ikkala taraf bir vaqtda redial qilib,
            // offline odamga befoyda "calling" yuboradi va 30s dan keyin qo'ng'iroqni butunlay o'ldiradi):
            //  - o'zi internetini yo'qotgan taraf → 8s dan keyin redial qiladi (u qaytganini biladi);
            //  - internet doim bor bo'lgan taraf → suhbatdosh o'zi qaytib redial qilishini kutadi.
            //    Ikkala taraf ham online bo'lsa (faqat ICE uzilgan), kichik userId'li taraf 25s dan keyin redial qiladi.
            //  - server "peer-reconnecting" desa (suhbatdosh socket'i uzilgan) → umuman redial qilmaymiz.
            const disconnectStartedAt = Date.now() - elapsedDisconnected * 1000;
            const lostOwnNetwork = localNetLostAtRef.current >= disconnectStartedAt - 5000;
            const myId = currentUserIdRef.current;
            const peerId = callPeerIdRef.current;
            const isTieBreaker = !myId || !peerId || myId < peerId;
            const mayRedial =
              !peerReconnectingRef.current && (lostOwnNetwork || isTieBreaker);
            const redialAfterSec = lostOwnNetwork ? 8 : 25;
            if (
              isSocketOk &&
              isOnline &&
              mayRedial &&
              elapsedDisconnected >= redialAfterSec &&
              Date.now() - lastAutoReconnectAttemptRef.current > 15000
            ) {
              lastAutoReconnectAttemptRef.current = Date.now();
              console.warn(
                `[WebRTC Watchdog] Internet is connected but ICE remains ${primaryIceState} after ${elapsedDisconnected}s. Triggering clean auto-reconnect!`,
              );
              void forceReconnectCallRef.current?.();
            }
          } else {
            // Aloqa to'liq tiklangan: ICE connected/completed va socket connected va peer uzilmagan
            if (callDisconnectDeadlineRef.current !== null) {
              console.info(
                "[WebRTC Watchdog] Connection fully restored — cancelled deadline timer",
              );
              callDisconnectDeadlineRef.current = null;
              peerReconnectingRef.current = false;
              toast.success("Aloqa tiklandi!", {
                id: "call-reconnected",
                duration: 3000,
              });
            }
          }
        } else {
          callDisconnectDeadlineRef.current = null;
        }

        const reconnectCountdown = callDisconnectDeadlineRef.current
          ? Math.max(
            0,
            Math.ceil((callDisconnectDeadlineRef.current - Date.now()) / 1000),
          )
          : null;

        // In a group call: reconnection is ONLY relevant if the user's socket or internet is down.
        // In a direct call: reconnection is when socket/net is down, or an established connection disconnected/failed.
        const isReconnecting = isGroupCall
          ? !isSocketOk || !isOnline
          : hasActiveDisconnection;

        // When internet or socket is down, or direct call connection actually dropped
        if (!isSocketOk || !isOnline || (!isGroupCall && isConnDisconnected)) {
          upKbps = 0;
          downKbps = 0;
          rttSec = null;
        }

        // WebRTC Auto-Heal Watchdog: if traffic stalled (down=0 or disconnected) during active call
        if (
          !isGroupCall &&
          callStatusRef.current === "in-call" &&
          durationSec > 6 &&
          isSocketOk &&
          isOnline &&
          // Suhbatdosh offline bo'lsa ICE restart befoyda — u qaytganda "peer-reconnected" restart qiladi.
          !peerReconnectingRef.current
        ) {
          const isStalled = isConnDisconnected || (downKbps === 0 && durationSec > 8);
          const timeSinceRestart = now - lastIceRestartTsRef.current;
          if (isStalled && timeSinceRestart > 10000) {
            console.warn(
              "[WebRTC Auto-Heal] Traffic stalled (down=0 or ICE disconnected). Triggering auto ICE restart...",
            );
            void triggerDirectIceRestartRef.current?.();
            const audio = remoteAudioRef.current;
            if (audio && (audio.paused || audio.readyState < 2)) {
              audio.play().catch(() => { });
            }
          }
        }

        setCallStats({
          upKbps: Math.round(upKbps * 10) / 10,
          downKbps: Math.round(downKbps * 10) / 10,
          rttMs: rttSec != null ? Math.round(rttSec * 1000) : null,
          lossPct: lossPct != null ? Math.round(lossPct * 100) / 100 : null,
          durationSec,
          jitterMs:
            jitterSec != null ? Math.round((jitterSec as number) * 1000) : null,
          codec: codecHolder.mime
            ? codecHolder.mime.replace(/^audio\//, "")
            : null,
          iceState: primaryIceState,
          connState: primaryConnState,
          bytesSentTotal: bytesSent,
          bytesRecvTotal: bytesRecv,
          isReconnecting,
          reconnectCountdown,
          peerReconnecting: peerReconnectingRef.current,
        });
      } catch {
        // ignore transient getStats errors
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [callStatus]);

  return {
    callStats,
    setCallStats,
  };
}
