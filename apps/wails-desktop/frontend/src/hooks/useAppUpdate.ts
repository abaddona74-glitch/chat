import { MutableRefObject, useState, useMemo, useCallback, useRef, useEffect } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { saveActiveCallState } from "../lib/callState";
import { GetUpdateHistory, DownloadAndUpdate, isNativeMobileRuntime, CheckForUpdate, DownloadAndUpdateSilent, EventsOn, EventsOff } from "../platform/bridge";
import { useRemoteUpdate } from "./useRemoteUpdate";
import { CallStatus, PendingAttachment, UpdateHistoryEntry } from "../types";

type AppUpdateOptions = {
  callStatusRef: MutableRefObject<CallStatus>;
  callPeerIdRef: MutableRefObject<string | null>;
  callGroupIdRef: MutableRefObject<string | null>;
  socketRef: MutableRefObject<Socket | null>;
  stopCallRef: MutableRefObject<((keepRemoteState?: boolean | undefined, keepPersistentState?: boolean | undefined) => void) | null>;
  isWails: boolean;
  isRecordingVoiceRef: MutableRefObject<boolean>;
  isSending: boolean;
  pendingAttachments: PendingAttachment[];
  lastUserActivityRef: MutableRefObject<number>;
};

/** Checking for and installing app updates. */
export function useAppUpdate({
  callStatusRef,
  callPeerIdRef,
  callGroupIdRef,
  socketRef,
  stopCallRef,
  isWails,
  isRecordingVoiceRef,
  isSending,
  pendingAttachments,
  lastUserActivityRef,
}: AppUpdateOptions) {
  // ── AUTO-UPDATE STATE ──
  const [updateAvailable, setUpdateAvailable] = useState<{
    newVersion: string;
    notes: string;
  } | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateProgress, setUpdateProgress] = useState(0);
  const [updateSpeedMbps, setUpdateSpeedMbps] = useState<number | null>(null);
  const [autoUpdateEnabled, setAutoUpdateEnabled] = useState(
    () => localStorage.getItem("auto_update") !== "false",
  );
  const [silentAutoUpdateEnabled, setSilentAutoUpdateEnabled] = useState(
    () => localStorage.getItem("silent_auto_update") !== "false",
  );
  const [updateHistory, setUpdateHistory] = useState<UpdateHistoryEntry[]>([]);
  const [selectedUpdateVersion, setSelectedUpdateVersion] = useState("");
  const [isLoadingUpdateHistory, setIsLoadingUpdateHistory] = useState(false);
  const selectedUpdateHistoryItem = useMemo(
    () =>
      updateHistory.find((item) => item.version === selectedUpdateVersion) ??
      null,
    [selectedUpdateVersion, updateHistory],
  );

  const loadUpdateHistory = useCallback(async () => {
    setIsLoadingUpdateHistory(true);
    try {
      const result: any = await GetUpdateHistory();
      const versions: UpdateHistoryEntry[] = Array.isArray(result?.versions)
        ? result.versions
          .filter((item: any) => item && typeof item.version === "string")
          .map((item: any) => ({
            version: String(item.version),
            notes: typeof item.notes === "string" ? item.notes : "",
            releasedAt:
              typeof item.releasedAt === "string" ? item.releasedAt : "",
            isLatest: Boolean(item.isLatest),
          }))
        : [];

      setUpdateHistory(versions);
      setSelectedUpdateVersion((current) => {
        if (
          current &&
          versions.some((item: UpdateHistoryEntry) => item.version === current)
        ) {
          return current;
        }
        return versions[0]?.version ?? "";
      });
    } catch {
      setUpdateHistory([]);
      setSelectedUpdateVersion("");
    } finally {
      setIsLoadingUpdateHistory(false);
    }
  }, []);

  // Set at once, unlike the state, so two orders in a row start one download.
  const isUpdatingRef = useRef(false);
  useEffect(() => {
    isUpdatingRef.current = isUpdating;
  }, [isUpdating]);

  const handleUpdateInstall = useCallback(
    async (targetVersion = "", allowSameVersion = false) => {
      // ⚠️ DO NOT drop call here! User can continue talking while downloading!
      isUpdatingRef.current = true;
      setIsUpdating(true);
      setUpdateProgress(0);
      setUpdateSpeedMbps(null);
      if (callStatusRef.current !== "idle") {
        toast("Yangilanish yuklab olinmoqda... Qo'ng'iroq davom etadi.");
      }
      try {
        const result: any = await DownloadAndUpdate(
          targetVersion,
          allowSameVersion,
          (progress) => setUpdateProgress(progress),
        );
        if (result?.needPermission) {
          toast("Ilovani yangilash uchun noma'lum manbalardan o'rnatish ruxsatini bering va qayting", { duration: 6000 });
          setIsUpdating(false);
          return;
        }
        if (result?.external) {
          setIsUpdating(false);
          setUpdateProgress(0);
          setUpdateSpeedMbps(null);
          setUpdateAvailable(null);
          toast.success("APK yuklab olish ochildi. O'rnatib yangilang.");
          return;
        }
        if (result?.installing || isNativeMobileRuntime) {
          setIsUpdating(false);
          setUpdateProgress(100);
          setUpdateAvailable(null);
          toast.success("O'rnatish oynasi ochildi. 'O'rnatish'ni bosing.");
          return;
        }
        if (!result?.success) {
          toast.error("Update error: " + (result?.error || "Noma'lum xatolik"));
          setIsUpdating(false);
          setUpdateProgress(0);
          setUpdateSpeedMbps(null);
          return;
        }

        // ✅ Download complete! Disconnect right before install & save state for auto-recall
        if (callStatusRef.current !== "idle") {
          const peerId = callPeerIdRef.current;
          const groupId = callGroupIdRef.current;
          if (peerId) {
            saveActiveCallState({
              peerId,
              type: groupId ? "group" : "direct",
              startedAt: Date.now(),
              lastTickAt: Date.now(),
            });
            if (socketRef.current) {
              if (groupId) {
                socketRef.current.emit("group:call:leave", { groupId });
              } else {
                socketRef.current.emit("call:end", {
                  recipientId: peerId,
                  reason: "update_restart",
                });
              }
            }
          }
          stopCallRef.current?.(true, true);
          toast("Ilova yangilanmoqda va qayta ishga tushmoqda. Qo'ng'iroq qayta ulanadi...");
        }
      } catch {
        toast.error("Yangilashda xatolik");
        setIsUpdating(false);
        setUpdateProgress(0);
        setUpdateSpeedMbps(null);
      }
    },
    [],
  );
  const isSilentUpdatingRef = useRef(false);

  const runSilentBackgroundUpdate = useCallback(async () => {
    if (!isWails) return;
    if (localStorage.getItem("auto_update") === "false") return;
    if (localStorage.getItem("silent_auto_update") === "false") return;
    if (isSilentUpdatingRef.current || isUpdating) return;

    // Safety checks: NEVER disrupt during an active call, voice recording, or active upload
    if (callStatusRef.current !== "idle") return;
    if (isRecordingVoiceRef.current) return;
    if (isSending || pendingAttachments.length > 0) return;

    // Condition: Window is hidden in tray OR user has been idle for >= 3 minutes
    const isHiddenInTray = document.hidden;
    const isIdle = Date.now() - lastUserActivityRef.current >= 3 * 60 * 1000;
    if (!isHiddenInTray && !isIdle) return;

    try {
      const result: any = await CheckForUpdate();
      if (result?.available && result.newVersion) {
        if (
          callStatusRef.current !== "idle" ||
          isRecordingVoiceRef.current ||
          isSilentUpdatingRef.current
        ) {
          return;
        }

        isSilentUpdatingRef.current = true;
        console.log(
          `[SilentAutoUpdate] App is in tray or idle. Installing v${result.newVersion} silently in background...`,
        );

        // Silent background update: NO UpdateModal, NO intrusive popups, restarts minimized into tray!
        await DownloadAndUpdateSilent(result.newVersion, false);
      }
    } catch (err) {
      console.warn("[SilentAutoUpdate] Error during background check:", err);
    } finally {
      isSilentUpdatingRef.current = false;
    }
  }, [isWails, isUpdating, isSending, pendingAttachments.length]);

  const isBusyRef = useRef<() => boolean>(() => false);
  isBusyRef.current = () =>
    callStatusRef.current !== "idle" ||
    isRecordingVoiceRef.current ||
    isSending ||
    pendingAttachments.length > 0 ||
    isSilentUpdatingRef.current;
  const startRemoteUpdate = useRemoteUpdate({
    isBusyRef,
    isUpdatingRef,
    install: handleUpdateInstall,
    ask: setUpdateAvailable,
  });

  // ── PERIODIC & IN-TRAY AUTO-UPDATE TRIGGER ──
  useEffect(() => {
    if (!isWails) return;

    // Check periodically every 5 minutes
    const interval = setInterval(() => {
      void runSilentBackgroundUpdate();
    }, 5 * 60 * 1000);

    // When window is minimized or closed to tray:
    // Wait 12 seconds to ensure user is done putting it in tray, then check
    let trayTimeout: any = null;
    const handleVisibility = () => {
      if (document.hidden) {
        trayTimeout = setTimeout(() => {
          if (document.hidden) {
            void runSilentBackgroundUpdate();
          }
        }, 12000);
      } else {
        if (trayTimeout) clearTimeout(trayTimeout);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      if (trayTimeout) clearTimeout(trayTimeout);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isWails, runSilentBackgroundUpdate]);

  // ── LISTEN FOR UPDATE PROGRESS ──
  useEffect(() => {
    if (!isWails) return;
    EventsOn("update:progress", (payload: any) => {
      if (typeof payload === "number") {
        setUpdateProgress(payload);
        return;
      }
      if (payload && typeof payload === "object") {
        const percent = Number(payload.percent);
        const speedMbps = Number(payload.speedMbps);
        if (Number.isFinite(percent)) {
          setUpdateProgress(Math.max(0, Math.min(100, Math.round(percent))));
        }
        if (Number.isFinite(speedMbps)) {
          setUpdateSpeedMbps(Math.max(0, speedMbps));
        }
      }
    });
    return () => {
      EventsOff("update:progress");
    };
  }, [isWails]);

  return {
    updateAvailable,
    setUpdateAvailable,
    isUpdating,
    updateProgress,
    updateSpeedMbps,
    autoUpdateEnabled,
    setAutoUpdateEnabled,
    silentAutoUpdateEnabled,
    setSilentAutoUpdateEnabled,
    updateHistory,
    selectedUpdateVersion,
    setSelectedUpdateVersion,
    isLoadingUpdateHistory,
    selectedUpdateHistoryItem,
    loadUpdateHistory,
    handleUpdateInstall,
    isSilentUpdatingRef,
    startRemoteUpdate,
  };
}
