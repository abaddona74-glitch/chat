import { App as CapacitorApp } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { PluginListenerHandle } from "@capacitor/core";
import { MutableRefObject, Dispatch, SetStateAction, useEffect } from "react";
import { GOOGLE_AUTH_STATE_STARTED_AT_KEY, GOOGLE_AUTH_STATE_TTL_MS, MOBILE_GOOGLE_AUTH_RETURN_TO } from "../lib/googleAuth";
import { isNativeMobileRuntime } from "../platform/bridge";
import { PublicUser } from "../types";

type MobileGoogleReturnOptions = {
  googleAuthStateRef: MutableRefObject<string | null>;
  stopGoogleLoginPollingFnRef: MutableRefObject<(clearState?: boolean | undefined) => void>;
  setGoogleAuthLoading: Dispatch<SetStateAction<boolean>>;
  startGoogleLoginPollingFnRef: MutableRefObject<(state: string) => void>;
  pollGoogleLoginOnceFnRef: MutableRefObject<(stateOverride?: string | undefined) => Promise<boolean>>;
  token: string | null;
  currentUser: PublicUser | null;
};

/** Finishes Google sign-in when the Android app is opened again. */
export function useMobileGoogleReturn({
  googleAuthStateRef,
  stopGoogleLoginPollingFnRef,
  setGoogleAuthLoading,
  startGoogleLoginPollingFnRef,
  pollGoogleLoginOnceFnRef,
  token,
  currentUser,
}: MobileGoogleReturnOptions) {
  useEffect(() => {
    let browserFinishedHandle: PluginListenerHandle | undefined;
    let appResumeHandle: PluginListenerHandle | undefined;
    let appUrlOpenHandle: PluginListenerHandle | undefined;

    const resumeGoogleAuth = (stateOverride?: string | null) => {
      const nextState = stateOverride ?? googleAuthStateRef.current;
      if (nextState) {
        const startedAtRaw = localStorage.getItem(
          GOOGLE_AUTH_STATE_STARTED_AT_KEY,
        );
        const startedAt = startedAtRaw ? Number(startedAtRaw) : NaN;
        if (
          !Number.isFinite(startedAt) ||
          Date.now() - startedAt > GOOGLE_AUTH_STATE_TTL_MS
        ) {
          stopGoogleLoginPollingFnRef.current();
          setGoogleAuthLoading(false);
          return;
        }
        if (stateOverride && stateOverride !== googleAuthStateRef.current) {
          startGoogleLoginPollingFnRef.current(stateOverride);
        }
        setGoogleAuthLoading(true);
        void pollGoogleLoginOnceFnRef.current(nextState);
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden) {
        resumeGoogleAuth();
      }
    };

    if (googleAuthStateRef.current && !token && !currentUser) {
      const startedAtRaw = localStorage.getItem(
        GOOGLE_AUTH_STATE_STARTED_AT_KEY,
      );
      const startedAt = startedAtRaw ? Number(startedAtRaw) : NaN;
      if (
        !Number.isFinite(startedAt) ||
        Date.now() - startedAt > GOOGLE_AUTH_STATE_TTL_MS
      ) {
        stopGoogleLoginPollingFnRef.current();
        setGoogleAuthLoading(false);
      } else {
        setGoogleAuthLoading(true);
        startGoogleLoginPollingFnRef.current(googleAuthStateRef.current);
        void pollGoogleLoginOnceFnRef.current(googleAuthStateRef.current);
      }
    }

    if (isNativeMobileRuntime) {
      Browser.addListener("browserFinished", resumeGoogleAuth)
        .then((handle) => {
          browserFinishedHandle = handle;
        })
        .catch(() => { });

      CapacitorApp.addListener("resume", resumeGoogleAuth)
        .then((handle) => {
          appResumeHandle = handle;
        })
        .catch(() => { });

      CapacitorApp.addListener("appUrlOpen", ({ url }) => {
        if (
          !url ||
          !url
            .toLowerCase()
            .startsWith(MOBILE_GOOGLE_AUTH_RETURN_TO.toLowerCase())
        ) {
          return;
        }
        try {
          const deepLinkUrl = new URL(url);
          resumeGoogleAuth(deepLinkUrl.searchParams.get("state"));
        } catch {
          resumeGoogleAuth();
        }
      })
        .then((handle) => {
          appUrlOpenHandle = handle;
        })
        .catch(() => { });
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stopGoogleLoginPollingFnRef.current(false);
      void browserFinishedHandle?.remove();
      void appResumeHandle?.remove();
      void appUrlOpenHandle?.remove();
    };
  }, [currentUser, token]);

  return {

  };
}
