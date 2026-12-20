import { useSyncExternalStore } from "react";
import { API_URL } from "./api";

/** Too big for the app itself, so it is fetched once, when first switched on. */
const SHA256 = "8a9ff3440da83792635eeff43af05571ac9e385bdc32801f38418171f939b624";
const URL_PATH = `/uploads/models/deepfilternet3-${SHA256.slice(0, 8)}.wasm.gz`;
const SIZE = 12688402;
const CACHE = "noise-models";

let model: WebAssembly.Module | null = null;
let loading: Promise<WebAssembly.Module> | null = null;
let percent: number | null = null;
const listeners = new Set<() => void>();

function report(next: number | null) {
  if (next === percent) return;
  percent = next;
  listeners.forEach((fn) => fn());
}

async function isGenuine(data: BufferSource) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("") === SHA256;
}

async function download(): Promise<ArrayBuffer> {
  report(0);
  const response = await fetch(API_URL + URL_PATH);
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    report(Math.min(99, Math.floor((size / SIZE) * 100)));
  }
  const data = await new Blob(parts as BlobPart[]).arrayBuffer();
  if (!(await isGenuine(data))) throw new Error("the file is damaged");
  return data;
}

async function load(): Promise<WebAssembly.Module> {
  const cache = await caches.open(CACHE).catch(() => null);
  let data = await (await cache?.match(URL_PATH))?.arrayBuffer();
  if (!data || !(await isGenuine(data))) {
    data = await download();
    // Without room for it the model still works, until the app is closed.
    await cache?.put(URL_PATH, new Response(data)).catch(() => {});
  }
  const wasm = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
  return WebAssembly.compile(await new Response(wasm).arrayBuffer());
}

export function loadStrongModel(): Promise<WebAssembly.Module> {
  loading ??= load()
    .then((loaded) => (model = loaded))
    .catch((error) => {
      loading = null;
      throw error;
    })
    .finally(() => report(null));
  return loading;
}

export const strongModel = () => model;

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** Percent of the running download, or null. */
export const useStrongModelDownload = () => useSyncExternalStore(subscribe, () => percent);
