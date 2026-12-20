import { MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { CheckForUpdate, isNativeMobileRuntime } from "../platform/bridge";

/** What this device did with the order; the admin panel shows it. */
export type RemoteUpdateReply = "latest" | "updating" | "waiting" | "asked" | "failed";

type RemoteUpdateOptions = {
  /** In a call, recording, sending or already updating. */
  isBusyRef: MutableRefObject<() => boolean>;
  isUpdatingRef: MutableRefObject<boolean>;
  install: (version: string) => Promise<void>;
  /** Phones can't install by themselves: the update window opens instead. */
  ask: (update: { newVersion: string; notes: string }) => void;
};

const RETRY_MS = 3000;

/** Updates the app when the administrator orders it, even with automatic updates turned off. */
export function useRemoteUpdate({ isBusyRef, isUpdatingRef, install, ask }: RemoteUpdateOptions) {
  const [waitingVersion, setWaitingVersion] = useState<string | null>(null);
  const installRef = useRef(install);
  installRef.current = install;
  const askRef = useRef(ask);
  askRef.current = ask;

  const start = useCallback((version: string) => {
    toast("Ilova yangilanmoqda va o'zi qayta ochiladi", { duration: 6000 });
    void installRef.current(version);
  }, []);

  useEffect(() => {
    if (!waitingVersion) return;
    const timer = setInterval(() => {
      if (isBusyRef.current()) return;
      setWaitingVersion(null);
      start(waitingVersion);
    }, RETRY_MS);
    return () => clearInterval(timer);
  }, [waitingVersion, start]);

  return useCallback(
    async (reply?: (result: RemoteUpdateReply) => void) => {
      if (isUpdatingRef.current) return reply?.("updating");
      const result = await CheckForUpdate().catch(() => ({ error: "check failed" }) as Record<string, any>);
      if (!result.available) return reply?.(result.error ? "failed" : "latest");
      const version = String(result.newVersion);
      if (isNativeMobileRuntime) {
        askRef.current({ newVersion: version, notes: result.notes || "" });
        return reply?.("asked");
      }
      // A second order may have come during the check.
      if (isUpdatingRef.current) return reply?.("updating");
      if (isBusyRef.current()) {
        setWaitingVersion(version);
        return reply?.("waiting");
      }
      reply?.("updating");
      start(version);
    },
    [start],
  );
}
