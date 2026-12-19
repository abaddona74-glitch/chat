import { useRef, useState, useCallback } from "react";
import toast from "react-hot-toast";
import { api } from "../lib/api";
import { GOOGLE_AUTH_STATE_STARTED_AT_KEY, MOBILE_GOOGLE_AUTH_RETURN_TO } from "../lib/googleAuth";
import { isNativeMobileRuntime, BrowserOpenURL } from "../platform/bridge";
import { PublicUser } from "../types";
import { readAxiosMessage } from "../utils/formatters";

type GoogleLoginOptions = {
  applySession: (nextToken: string, user: PublicUser) => void;
};

/** Google sign-in through the system browser, polled until it finishes. */
export function useGoogleLogin({
  applySession,
}: GoogleLoginOptions) {
  const googleAuthStateRef = useRef<string | null>(
    localStorage.getItem("pending_google_auth_state"),
  );
  const googleAuthPollIntervalRef = useRef<number | null>(null);
  const googleAuthTimeoutRef = useRef<number | null>(null);
  const googleAuthPollInFlightRef = useRef(false);

  // ── GOOGLE SIGN-IN (Browser-based OAuth2 flow) ──
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);

  const clearPendingGoogleAuthState = useCallback(() => {
    googleAuthStateRef.current = null;
    localStorage.removeItem("pending_google_auth_state");
    localStorage.removeItem(GOOGLE_AUTH_STATE_STARTED_AT_KEY);
  }, []);

  const stopGoogleLoginPolling = useCallback(
    (clearState = true) => {
      if (googleAuthPollIntervalRef.current) {
        window.clearInterval(googleAuthPollIntervalRef.current);
        googleAuthPollIntervalRef.current = null;
      }
      if (googleAuthTimeoutRef.current) {
        window.clearTimeout(googleAuthTimeoutRef.current);
        googleAuthTimeoutRef.current = null;
      }
      googleAuthPollInFlightRef.current = false;
      if (clearState) {
        clearPendingGoogleAuthState();
      }
    },
    [clearPendingGoogleAuthState],
  );

  const completeGoogleLogin = useCallback(
    (nextToken: string, user: PublicUser) => {
      stopGoogleLoginPolling();
      applySession(nextToken, user);
      toast.success("Google orqali kirildi!");
      setGoogleAuthLoading(false);
    },
    [applySession, stopGoogleLoginPolling],
  );

  const pollGoogleLoginOnce = useCallback(
    async (stateOverride?: string) => {
      const state = stateOverride ?? googleAuthStateRef.current;
      if (!state || googleAuthPollInFlightRef.current) {
        return false;
      }

      googleAuthPollInFlightRef.current = true;
      try {
        const pollResp = await api.get<{
          ready: boolean;
          token?: string;
          user?: PublicUser;
          expired?: boolean;
        }>(`/auth/google/poll?state=${state}`);
        if (pollResp.data.ready && pollResp.data.token && pollResp.data.user) {
          completeGoogleLogin(pollResp.data.token, pollResp.data.user);
          return true;
        }
        if (pollResp.data.expired) {
          stopGoogleLoginPolling();
          setGoogleAuthLoading(false);
          toast.error("Vaqt tugadi. Qayta urinib ko'ring.");
        }
        return false;
      } catch {
        return false;
      } finally {
        googleAuthPollInFlightRef.current = false;
      }
    },
    [completeGoogleLogin, stopGoogleLoginPolling],
  );

  const startGoogleLoginPolling = useCallback(
    (state: string) => {
      googleAuthStateRef.current = state;
      localStorage.setItem("pending_google_auth_state", state);
      localStorage.setItem(
        GOOGLE_AUTH_STATE_STARTED_AT_KEY,
        String(Date.now()),
      );

      if (googleAuthPollIntervalRef.current) {
        window.clearInterval(googleAuthPollIntervalRef.current);
      }
      googleAuthPollIntervalRef.current = window.setInterval(() => {
        void pollGoogleLoginOnce(state);
      }, 1500);

      if (googleAuthTimeoutRef.current) {
        window.clearTimeout(googleAuthTimeoutRef.current);
      }
      googleAuthTimeoutRef.current = window.setTimeout(
        () => {
          if (googleAuthStateRef.current === state) {
            stopGoogleLoginPolling();
            setGoogleAuthLoading(false);
            toast.error("Google orqali kirish vaqti tugadi.");
          }
        },
        2 * 60 * 1000,
      );
    },
    [pollGoogleLoginOnce, stopGoogleLoginPolling],
  );

  const startGoogleLogin = useCallback(async () => {
    setGoogleAuthLoading(true);
    stopGoogleLoginPolling();
    try {
      const resp = await api.get<{ url: string; state: string }>(
        "/auth/google/desktop",
        {
          params: isNativeMobileRuntime
            ? { returnTo: MOBILE_GOOGLE_AUTH_RETURN_TO }
            : undefined,
        },
      );
      const { url, state } = resp.data;
      startGoogleLoginPolling(state);
      BrowserOpenURL(url);
      void pollGoogleLoginOnce(state);
    } catch (error) {
      toast.error(readAxiosMessage(error, "Google orqali kirib bo'lmadi."));
      setGoogleAuthLoading(false);
      stopGoogleLoginPolling();
    }
  }, [pollGoogleLoginOnce, startGoogleLoginPolling, stopGoogleLoginPolling]);

  return {
    googleAuthLoading,
    setGoogleAuthLoading,
    stopGoogleLoginPolling,
    pollGoogleLoginOnce,
    startGoogleLoginPolling,
    startGoogleLogin,
    googleAuthStateRef,
  };
}
