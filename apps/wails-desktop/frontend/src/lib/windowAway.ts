import { isNativeMobileRuntime } from "../platform/bridge";

let away = false;

/** The user is in another program: decoration need not be drawn, even if a corner still shows. */
export const isWindowAway = () => away;

/** Keeps `isWindowAway` and the `window-away` class on <html> up to date. */
export function watchWindowAway() {
  // On the phone the system stops drawing by itself.
  if (isNativeMobileRuntime) return;
  const sync = () => {
    // Not the blur event alone: that also comes when an embedded player takes the focus.
    away = !document.hasFocus();
    document.documentElement.classList.toggle("window-away", away);
  };
  const later = () => window.setTimeout(sync, 0);
  window.addEventListener("focus", later);
  window.addEventListener("blur", later);
  sync();
}
