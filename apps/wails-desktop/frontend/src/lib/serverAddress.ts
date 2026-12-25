/** The address this build was made with. */
const BUILT_IN: string = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
/** Where the apps look when that address stops answering. Its copy is server.json in the repository. */
const POINTER = "https://raw.githubusercontent.com/abaddona74-glitch/chat/main/server.json";
const KEY = "server_address";
const RETRY_MS = 60_000;

/** A moved address counts only for the build that found it: a newer build knows better. */
function readMoved(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return saved?.builtIn === BUILT_IN && isAddress(saved.address) ? saved.address : null;
  } catch {
    return null;
  }
}

function isAddress(value: unknown): value is string {
  return typeof value === "string" && /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(value);
}

export const SERVER_URL = readMoved() ?? BUILT_IN;

async function getJson(url: string) {
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

const answers = async (address: string) => (await getJson(`${address}/health`))?.status === "ok";

/** Looks for the server elsewhere when it does not answer, and starts the app again where it is found. */
export async function followServer(): Promise<void> {
  if (!import.meta.env.PROD) return;
  while (!(await answers(SERVER_URL))) {
    const published = (await getJson(POINTER))?.server;
    for (const address of new Set([BUILT_IN, published])) {
      if (address === SERVER_URL || !isAddress(address) || !(await answers(address))) continue;
      localStorage.setItem(KEY, JSON.stringify({ builtIn: BUILT_IN, address }));
      window.location.reload();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
}
