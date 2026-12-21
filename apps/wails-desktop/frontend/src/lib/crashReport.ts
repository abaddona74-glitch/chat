import { version } from "../../version.json";
import { getClientType } from "../platform/bridge";
import { api, readPersistedToken } from "./api";

/** Tells the server when the app breaks, so the administrator hears of it without being told. */

const MAX_REPORTS = 10;
const sent = new Set<string>();

/** Not faults of the app: no network, a refused microphone, a player that was interrupted. */
const HARMLESS = /^(AxiosError|AbortError|NotAllowedError|NotFoundError|NetworkError|CanceledError)|ResizeObserver loop|^Script error|Failed to fetch|Load failed|Network Error/;

export function reportCrash(error: unknown) {
  const isError = error instanceof Error || error instanceof DOMException;
  const message = (isError ? `${error.name}: ${error.message}` : String(error)).slice(0, 500);
  if (HARMLESS.test(message) || (isError && "isAxiosError" in error)) return;
  if (!readPersistedToken() || sent.has(message) || sent.size >= MAX_REPORTS) return;
  sent.add(message);
  const stack = isError ? (error.stack ?? "").slice(0, 8000) : "";
  void api.post("/incidents", { source: getClientType(), message, stack, version }).catch(() => undefined);
}

export function watchCrashes() {
  window.addEventListener("error", (event) => {
    // Without an error it is a picture or a script that did not load.
    if (event.error) reportCrash(event.error);
  });
  window.addEventListener("unhandledrejection", (event) => reportCrash(event.reason));
}
