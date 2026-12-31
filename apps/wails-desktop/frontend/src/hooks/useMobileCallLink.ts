import { App as CapacitorApp } from "@capacitor/app";
import { useEffect } from "react";
import { readCallLink } from "../lib/callLinks";
import { isNativeMobileRuntime } from "../platform/bridge";

const SEEN_KEY = "last_call_link";

/** Takes the call link the Android app was opened with. `onLink` must stay the same between renders. */
export function useMobileCallLink(onLink: (token: string) => void) {
  useEffect(() => {
    if (!isNativeMobileRuntime) return;
    const take = (url: string | undefined, isLaunch: boolean) => {
      const token = readCallLink(url);
      // Android keeps giving the address the app was started with, also after a reload.
      if (!token || (isLaunch && localStorage.getItem(SEEN_KEY) === token)) return;
      localStorage.setItem(SEEN_KEY, token);
      onLink(token);
    };
    void CapacitorApp.getLaunchUrl().then((launch) => take(launch?.url, true)).catch(() => undefined);
    const listener = CapacitorApp.addListener("appUrlOpen", ({ url }) => take(url, false));
    return () => void listener.then((handle) => handle.remove()).catch(() => undefined);
  }, [onLink]);
}
