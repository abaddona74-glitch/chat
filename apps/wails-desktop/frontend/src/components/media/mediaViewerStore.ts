import { useSyncExternalStore } from "react";

type Common = {
  title?: string | null;
  /** Second footer line, e.g. "Ali • 17 Dec, 13:53". */
  caption?: string;
  poster?: string;
  /** Width / height, when already known, so the frame doesn't jump on load. */
  ratio?: number;
  /** Page to open in the browser instead of downloading. */
  pageUrl?: string;
};

export type ViewerMedia = Common &
  (
    | { kind: "video"; src: string; fileName?: string | null }
    | { kind: "youtube"; videoId: string; shorts: boolean }
  );

let current: ViewerMedia | null = null;
const listeners = new Set<() => void>();

function set(next: ViewerMedia | null) {
  current = next;
  listeners.forEach((fn) => fn());
}

export const openMediaViewer = (media: ViewerMedia) => set(media);
export const closeMediaViewer = () => set(null);

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const useViewerMedia = () => useSyncExternalStore(subscribe, () => current);
