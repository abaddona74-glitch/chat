export const MOBILE_GOOGLE_AUTH_RETURN_TO =
  import.meta.env.VITE_MOBILE_DEEP_LINK_URL ?? "chatmobile://auth/google";
export const GOOGLE_AUTH_STATE_STARTED_AT_KEY = "pending_google_auth_started_at";
export const GOOGLE_AUTH_STATE_TTL_MS = 2 * 60 * 1000;
