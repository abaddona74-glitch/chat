import { Dispatch, SetStateAction, MutableRefObject, useState, useEffect } from "react";
import toast from "react-hot-toast";
import { GetStartupEnabled, SetCloseToTray, SetStartupLaunchMinimized, GetAppVersionInfo, SetStartupEnabled } from "../platform/bridge";

type StartupSettingsOptions = {
  isWails: boolean;
  setAppVersion: Dispatch<SetStateAction<string>>;
  appVersionRef: MutableRefObject<string>;
  loadUpdateHistory: () => Promise<void>;
};

/** Desktop start-up, tray and toast settings. */
export function useStartupSettings({
  isWails,
  setAppVersion,
  appVersionRef,
  loadUpdateHistory,
}: StartupSettingsOptions) {
  const [startupEnabled, setStartupEnabledState] = useState(false);
  const [closeToTray, setCloseToTray] = useState(
    () => localStorage.getItem("close_to_tray") !== "false",
  );
  const [launchMinimizedOnStartup, setLaunchMinimizedOnStartup] = useState(
    () => localStorage.getItem("launch_minimized_on_startup") === "true",
  );
  const [toastPosition, setToastPositionState] = useState<
    "bottom-left" | "bottom-right"
  >("bottom-right");

  // ── LOAD STARTUP STATE & SYNC CLOSE-TO-TRAY ──
  useEffect(() => {
    if (isWails) {
      GetStartupEnabled()
        .then(setStartupEnabledState)
        .catch(() => { });
      // Sync close-to-tray setting with Wails backend
      const savedCloseToTray =
        localStorage.getItem("close_to_tray") !== "false";
      SetCloseToTray(savedCloseToTray).catch(() => { });
      SetStartupLaunchMinimized(launchMinimizedOnStartup).catch(() => { });

      // ── AUTO-UPDATE CHECK ──
      GetAppVersionInfo()
        .then((v: string) => {
          setAppVersion(v);
          appVersionRef.current = v;
        })
        .catch(() => { });
      void loadUpdateHistory();
    }
  }, [isWails, loadUpdateHistory]);

  // ── SIMPLE PASSCODE HASH ── (useAppLock hook ichida)
  const toggleStartup = async () => {
    if (!isWails) return;
    const next = !startupEnabled;
    try {
      const result = await SetStartupEnabled(next, launchMinimizedOnStartup);
      setStartupEnabledState(result);
      toast.success(
        next ? "Kompyuter yonganda ishga tushadi" : "Kompyuter yonganda ishga tushmaydi",
      );
    } catch {
      toast.error("Sozlamani saqlab bo'lmadi");
    }
  };

  const toggleLaunchMinimizedOnStartup = async () => {
    if (!isWails) return;
    const next = !launchMinimizedOnStartup;
    setLaunchMinimizedOnStartup(next);
    localStorage.setItem("launch_minimized_on_startup", String(next));
    try {
      const result = await SetStartupLaunchMinimized(next);
      if (startupEnabled) {
        setStartupEnabledState(await SetStartupEnabled(true, next));
      }
      toast.success(
        result
          ? next
            ? "Trayga yig'ilgan holda ochiladi"
            : "Oddiy holda ochiladi"
          : "Sozlamani saqlab bo'lmadi",
      );
    } catch {
      toast.error("Sozlamani saqlab bo'lmadi");
    }
  };

  return {
    startupEnabled,
    toggleStartup,
    closeToTray,
    setCloseToTray,
    launchMinimizedOnStartup,
    toggleLaunchMinimizedOnStartup,
    toastPosition,
    setToastPositionState,
  };
}
