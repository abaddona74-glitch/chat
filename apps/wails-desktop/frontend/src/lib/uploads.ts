import { useSyncExternalStore } from "react";
import { api } from "./api";
import type { UploadResponse } from "../types";
import { RememberSentFile } from "../platform/bridge";
import { isVideoFile } from "../utils/messageUtils";
import { normalizeFileUrl } from "../utils/formatters";

export type UploadStatus = { state: "loading" | "done" | "failed"; percent: number };

type Upload = {
  status: UploadStatus;
  abort: AbortController;
  /** Null when the upload was called off. */
  result: Promise<UploadResponse | null>;
};

const MAX_AT_ONCE = 3;

const uploads = new WeakMap<File, Upload>();
const listeners = new Set<() => void>();
const waiting: Array<() => void> = [];
let running = 0;

function setStatus(upload: Upload, status: UploadStatus) {
  upload.status = status;
  listeners.forEach((fn) => fn());
}

async function run(file: File, upload: Upload): Promise<UploadResponse | null> {
  if (running >= MAX_AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    if (upload.abort.signal.aborted) return null;
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await api.post<UploadResponse>("/upload", formData, {
      signal: upload.abort.signal,
      onUploadProgress: ({ loaded, total }) => {
        if (!total) return;
        // The last percent is the server's answer.
        const percent = Math.min(99, Math.round((loaded * 100) / total));
        if (percent !== upload.status.percent) setStatus(upload, { state: "loading", percent });
      },
    });
    setStatus(upload, { state: "done", percent: 100 });
    if (isVideoFile(data)) {
      RememberSentFile(normalizeFileUrl(data.url) ?? data.url, file).catch(() => undefined);
    }
    return data;
  } catch (error) {
    if (upload.abort.signal.aborted) return null;
    setStatus(upload, { state: "failed", percent: 0 });
    throw error;
  } finally {
    running--;
    waiting.shift()?.();
  }
}

/** Uploads the file once; asking again gives the same upload, or a new try if it failed. */
export function startUpload(file: File): Promise<UploadResponse | null> {
  const known = uploads.get(file);
  if (known && known.status.state !== "failed") return known.result;
  const upload = {
    status: { state: "loading", percent: 0 },
    abort: new AbortController(),
  } as Upload;
  uploads.set(file, upload);
  upload.result = run(file, upload);
  // Whoever sends the file handles the error; the tile shows it until then.
  upload.result.catch(() => undefined);
  listeners.forEach((fn) => fn());
  return upload.result;
}

/** Stops an upload nobody will send. */
export function cancelUpload(file: File) {
  const upload = uploads.get(file);
  if (upload?.status.state === "loading") upload.abort.abort();
}

/** Results keep the order of `files`, without those taken away meanwhile. */
export async function uploadFiles(files: File[]): Promise<UploadResponse[]> {
  const results = await Promise.all(files.map(startUpload));
  return results.filter((item): item is UploadResponse => item !== null);
}

export async function uploadFile(file: File): Promise<UploadResponse> {
  const result = await startUpload(file);
  if (!result) throw new Error("Yuklash bekor qilindi.");
  return result;
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const useUpload = (file: File) =>
  useSyncExternalStore(subscribe, () => uploads.get(file)?.status);
