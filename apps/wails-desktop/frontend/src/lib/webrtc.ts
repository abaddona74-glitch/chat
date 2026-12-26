import { api, readPersistedToken } from "./api";

const PUBLIC_STUN: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

let iceServers = PUBLIC_STUN;

/** Asks the chat server for its TURN servers. False when it did not answer: the ones known before stay. */
export async function loadIceServers(): Promise<boolean> {
  // The server gives them only to someone signed in.
  if (!readPersistedToken()) return false;
  try {
    const { data } = await api.get<{ iceServers: RTCIceServer[] }>("/calls/ice");
    iceServers = [...PUBLIC_STUN, ...data.iceServers];
    return true;
  } catch {
    return false;
  }
}

export const FORCE_WEBRTC_RELAY = (() => {
  try {
    return (
      typeof window !== "undefined" &&
      window.localStorage.getItem("webrtc_force_relay") === "true"
    );
  } catch {
    return false;
  }
})();

// ── ICE server probe results (saved in localStorage) ──
export type IceProbeResult = {
  url: string;
  ok: boolean;
  candidateTypes: string[]; // host/srflx/relay
  rttMs: number; // gather time
  error?: string;
};

const ICE_PROBE_LS_KEY = "ice_probe_results_v1";

export function loadIceProbeResults(): IceProbeResult[] {
  try {
    const raw = window.localStorage.getItem(ICE_PROBE_LS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as IceProbeResult[];
  } catch {
    return [];
  }
}

export function saveIceProbeResults(results: IceProbeResult[]): void {
  try {
    window.localStorage.setItem(ICE_PROBE_LS_KEY, JSON.stringify(results));
  } catch {
    // ignore
  }
}

export async function probeIceServer(
  server: RTCIceServer,
  timeoutMs = 5000,
): Promise<IceProbeResult> {
  const url = Array.isArray(server.urls)
    ? server.urls[0]
    : (server.urls as string);
  const start = Date.now();
  const types = new Set<string>();
  let pc: RTCPeerConnection | null = null;
  try {
    pc = new RTCPeerConnection({
      iceServers: [server],
      iceCandidatePoolSize: 0,
    });
    pc.createDataChannel("probe");
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, timeoutMs);
      pc!.onicegatheringstatechange = () => {
        if (pc!.iceGatheringState === "complete") {
          window.clearTimeout(timer);
          resolve();
        }
      };
      pc!.onicecandidate = (e) => {
        if (!e.candidate) {
          window.clearTimeout(timer);
          resolve();
          return;
        }
        const m = (e.candidate.candidate || "").match(/ typ (\w+)/);
        if (m) types.add(m[1]);
      };
    });

    const isStun = url.startsWith("stun:");
    const isTurn = url.startsWith("turn:") || url.startsWith("turns:");
    const ok = isStun
      ? types.has("srflx")
      : isTurn
        ? types.has("relay")
        : types.size > 0;
    return {
      url,
      ok,
      candidateTypes: Array.from(types),
      rttMs: Date.now() - start,
    };
  } catch (err: any) {
    return {
      url,
      ok: false,
      candidateTypes: Array.from(types),
      rttMs: Date.now() - start,
      error: String(err?.message || err),
    };
  } finally {
    try {
      pc?.close();
    } catch {
      /* ignore */
    }
  }
}

export async function probeAllIceServers(): Promise<IceProbeResult[]> {
  await loadIceServers();
  console.info(
    `[ICE-Probe] Boshlandi (${iceServers.length} ta server)`,
  );
  const results = await Promise.all(
    iceServers.map((s) => probeIceServer(s)),
  );
  results.forEach((r) => {
    console.info(
      `[ICE-Probe] ${r.ok ? "✅" : "❌"} ${r.url} types=[${r.candidateTypes.join(",")}] ${r.rttMs}ms${r.error ? ` err=${r.error}` : ""}`,
    );
  });
  saveIceProbeResults(results);
  return results;
}

export function getRtcConfiguration(): RTCConfiguration {
  // Reorder: working servers first, dead ones last (still kept as fallback)
  const probeResults = loadIceProbeResults();
  const okUrls = new Set(probeResults.filter((r) => r.ok).map((r) => r.url));
  const sorted = [...iceServers].sort((a, b) => {
    const au = Array.isArray(a.urls) ? a.urls[0] : (a.urls as string);
    const bu = Array.isArray(b.urls) ? b.urls[0] : (b.urls as string);
    const aOk = okUrls.has(au) ? 1 : 0;
    const bOk = okUrls.has(bu) ? 1 : 0;
    return bOk - aOk;
  });
  // Auto-force relay: ONLY if user explicitly requested via localStorage or env flag.
  // Default = "all" → ICE will try host/srflx (P2P) first, fallback to relay automatically.
  // P2P gives 30-100ms RTT vs TURN 150-300ms. ICE handles fallback transparently.
  const turnWorks = probeResults.some(
    (r) => r.ok && (r.url.startsWith("turn:") || r.url.startsWith("turns:")),
  );
  const lsOverride = (() => {
    try {
      const v = window.localStorage.getItem("webrtc_force_relay");
      if (v === "true") return true;
      if (v === "false") return false;
      return null;
    } catch {
      return null;
    }
  })();
  // Priority: explicit user setting > env flag > default (all = prefer P2P)
  const useRelay = lsOverride !== null ? lsOverride : FORCE_WEBRTC_RELAY;
  if (useRelay) {
    console.info(
      `[RTC] iceTransportPolicy=relay (forceFlag=${FORCE_WEBRTC_RELAY} ls=${lsOverride})`,
    );
  } else {
    console.info(
      `[RTC] iceTransportPolicy=all — prefer P2P, TURN as fallback (turnWorks=${turnWorks})`,
    );
  }
  return {
    iceServers: sorted,
    iceCandidatePoolSize: 10,
    ...(useRelay
      ? { iceTransportPolicy: "relay" as RTCIceTransportPolicy }
      : {}),
  };
}

const fingerprintOf = (sdp?: string) => sdp?.match(/a=fingerprint:(\S+ \S+)/)?.[1];

/**
 * True when the offer comes from another connection than the one this peer talks to: the other
 * side has started afresh. A running peer cannot switch to it and would stay "connecting" for ever.
 */
export function isFromAnotherConnection(peer: RTCPeerConnection, offer: RTCSessionDescriptionInit) {
  const known = fingerprintOf(peer.remoteDescription?.sdp);
  return known !== undefined && known !== fingerprintOf(offer.sdp);
}

/** This side has made an offer, or is just making one, and has no answer yet. */
export function isOffering(peer: RTCPeerConnection) {
  return (
    peer.signalingState === "have-local-offer" ||
    (peer.signalingState === "stable" && !peer.localDescription && !peer.remoteDescription)
  );
}
