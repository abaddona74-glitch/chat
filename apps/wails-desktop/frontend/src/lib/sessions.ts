import { api } from "./api";

export type DeviceSession = {
  id: string;
  userAgent: string | null;
  ip: string | null;
  clientType: string | null;
  clientVersion: string | null;
  createdAt: string;
  lastSeenAt: string;
  isCurrent: boolean;
};

export const fetchSessions = () =>
  api.get<{ sessions: DeviceSession[] }>("/auth/sessions").then((r) => r.data.sessions);
export const closeSession = (id: string) => api.delete(`/auth/sessions/${id}`);
export const closeOtherSessions = () => api.delete("/auth/sessions");

function hasSession(token: string): boolean {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return Boolean(JSON.parse(atob(part)).sid);
  } catch {
    return true;
  }
}

/** A token with a session for a device that signed in before sessions existed. Null: keep the token. */
export async function upgradeToken(token: string): Promise<string | null> {
  if (hasSession(token)) return null;
  try {
    return (await api.post<{ token: string }>("/auth/sessions/upgrade")).data.token;
  } catch {
    // An older server, or no connection: the old token still works, the next start tries again.
    return null;
  }
}

const SYSTEMS: [RegExp, string][] = [
  [/android/i, "Android"],
  [/iphone|ipad/i, "iOS"],
  [/windows/i, "Windows"],
  [/mac os/i, "macOS"],
  [/linux/i, "Linux"],
];

/** "Kompyuter, Windows" */
export function deviceName({ clientType, userAgent }: DeviceSession): string {
  const kind =
    clientType === "desktop" ? "Kompyuter" : clientType === "mobile" ? "Telefon" : clientType ? "Brauzer" : "Qurilma";
  const system = SYSTEMS.find(([pattern]) => pattern.test(userAgent ?? ""))?.[1];
  return system ? `${kind}, ${system}` : kind;
}
