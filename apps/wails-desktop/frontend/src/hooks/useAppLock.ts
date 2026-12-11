import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

/**
 * App lock / passcode holati va avtomatik qulflash taymeri.
 *
 * Saqlanadigan kalitlar:
 * - `app_lock_hash` — passcode hash (mavjudligi lock yoqilganini bildiradi)
 * - `auto_lock` — avtomatik qulflash yoqilganmi
 * - `auto_lock_minutes` — bo'sh turish taymeri (daqiqa)
 */
export function useAppLock() {
  const [appLockEnabled, setAppLockEnabled] = useState(
    () => !!localStorage.getItem("app_lock_hash"),
  );
  const [appLocked, setAppLocked] = useState(
    () => !!localStorage.getItem("app_lock_hash"),
  );
  const [lockPasscodeInput, setLockPasscodeInput] = useState("");
  const [unlockKeyboardMode, setUnlockKeyboardMode] = useState<
    "numeric" | "text"
  >("numeric");
  const [autoLockEnabled, setAutoLockEnabled] = useState(
    () => localStorage.getItem("auto_lock") === "true",
  );
  const [autoLockMinutes, setAutoLockMinutes] = useState(() =>
    parseInt(localStorage.getItem("auto_lock_minutes") ?? "5", 10),
  );
  const autoLockTimerRef = useRef<number | null>(null);
  const lockPasscodeInputRef = useRef<HTMLInputElement | null>(null);

  // ── SIMPLE PASSCODE HASH ──
  const hashPasscode = (code: string) => {
    let h = 0;
    for (let i = 0; i < code.length; i++) {
      h = ((h << 5) - h + code.charCodeAt(i)) | 0;
    }
    return String(h);
  };

  const handleUnlock = () => {
    const stored = localStorage.getItem("app_lock_hash");
    if (stored && hashPasscode(lockPasscodeInput) === stored) {
      setAppLocked(false);
      setLockPasscodeInput("");
    } else {
      toast.error("Incorrect password!");
      setLockPasscodeInput("");
    }
  };

  // ── AUTO-LOCK: lock app after idle/minimized timeout ──
  useEffect(() => {
    if (!appLockEnabled || !autoLockEnabled || appLocked) return;

    const startAutoLockTimer = () => {
      if (autoLockTimerRef.current)
        window.clearTimeout(autoLockTimerRef.current);
      autoLockTimerRef.current = window.setTimeout(
        () => {
          if (appLockEnabled && autoLockEnabled) {
            setAppLocked(true);
          }
        },
        autoLockMinutes * 60 * 1000,
      );
    };

    const stopAutoLockTimer = () => {
      if (autoLockTimerRef.current) {
        window.clearTimeout(autoLockTimerRef.current);
        autoLockTimerRef.current = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        startAutoLockTimer();
      } else {
        stopAutoLockTimer();
      }
    };

    // Also reset timer on user activity
    const resetIdleTimer = () => {
      stopAutoLockTimer();
      startAutoLockTimer();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("mousemove", resetIdleTimer);
    window.addEventListener("keydown", resetIdleTimer);
    window.addEventListener("click", resetIdleTimer);

    // Start the timer initially
    startAutoLockTimer();

    return () => {
      stopAutoLockTimer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("mousemove", resetIdleTimer);
      window.removeEventListener("keydown", resetIdleTimer);
      window.removeEventListener("click", resetIdleTimer);
    };
  }, [appLockEnabled, autoLockEnabled, autoLockMinutes, appLocked]);

  return {
    appLockEnabled,
    setAppLockEnabled,
    appLocked,
    setAppLocked,
    lockPasscodeInput,
    setLockPasscodeInput,
    unlockKeyboardMode,
    setUnlockKeyboardMode,
    autoLockEnabled,
    setAutoLockEnabled,
    autoLockMinutes,
    setAutoLockMinutes,
    autoLockTimerRef,
    lockPasscodeInputRef,
    hashPasscode,
    handleUnlock,
  };
}
