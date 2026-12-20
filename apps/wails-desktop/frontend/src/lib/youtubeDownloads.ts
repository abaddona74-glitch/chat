import { useSyncExternalStore } from "react";
import toast from "react-hot-toast";
import { DownloadYouTube, EventsOn } from "../platform/bridge";

/** Percent of a running download, or the path of the saved file. */
type Download = { percent: number } | { path: string };

// Kept outside the player, so closing it does not lose a running download.
const downloads = new Map<string, Download>();
const listeners = new Set<() => void>();
let listening = false;

function set(videoId: string, next: Download | null) {
  if (next) downloads.set(videoId, next);
  else downloads.delete(videoId);
  listeners.forEach((fn) => fn());
}

export async function downloadYouTube(videoId: string) {
  if (downloads.has(videoId)) return;
  if (!listening) {
    listening = true;
    EventsOn("youtube:progress", ({ id, percent }: { id: string; percent: number }) => {
      const now = downloads.get(id);
      if (now && "percent" in now) set(id, { percent });
    });
  }
  set(videoId, { percent: 0 });
  try {
    set(videoId, { path: await DownloadYouTube(videoId) });
    toast.success("Video yuklab olindi");
  } catch (error) {
    console.error("YouTube download failed:", error);
    set(videoId, null);
    toast.error("Videoni yuklab bo'lmadi");
  }
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const useYouTubeDownload = (videoId: string) =>
  useSyncExternalStore(subscribe, () => downloads.get(videoId));
