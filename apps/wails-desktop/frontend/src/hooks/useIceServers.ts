import { useEffect } from "react";
import { loadIceServers } from "../lib/webrtc";

const REFRESH_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 30_000;

/** Keeps the TURN servers of this account at hand, so that a call can start at once. They are valid for a day. */
export function useIceServers(token: string | null) {
  useEffect(() => {
    if (!token) return;
    let timer = 0;
    let stopped = false;
    const load = async () => {
      const loaded = await loadIceServers();
      if (!stopped) timer = window.setTimeout(load, loaded ? REFRESH_MS : RETRY_MS);
    };
    void load();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [token]);
}
