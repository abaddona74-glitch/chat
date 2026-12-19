import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { IceProbeResult, loadIceProbeResults, probeAllIceServers } from "../lib/webrtc";

/** Checks which TURN/STUN servers answer. */
export function useIceProbe() {
  const [iceProbeResults, setIceProbeResults] = useState<IceProbeResult[]>(() =>
    loadIceProbeResults(),
  );

  // ── Auto ICE probe on app start (once per session, cached in localStorage) ──
  useEffect(() => {
    const cached = loadIceProbeResults();
    const cachedAt = Number(localStorage.getItem("ice_probe_at") || "0");
    const ageMs = Date.now() - cachedAt;
    if (cached.length > 0 && ageMs < 6 * 60 * 60 * 1000) {
      console.info(
        `[ICE-Probe] Cached natija ishlatildi (${Math.round(ageMs / 60000)}m oldin)`,
        cached,
      );
      return;
    }
    probeAllIceServers()
      .then((res) => {
        setIceProbeResults(res);
        localStorage.setItem("ice_probe_at", String(Date.now()));
        const okCount = res.filter((r) => r.ok).length;
        if (okCount === 0) {
          toast.error(
            "Hech qaysi ICE server ishlamadi! Internet va himoya devorini tekshiring.",
          );
        } else {
          console.info(`[ICE-Probe] ${okCount}/${res.length} server ishlaydi`);
        }
      });
  }, []);

  return {
    iceProbeResults,
    setIceProbeResults,
  };
}
