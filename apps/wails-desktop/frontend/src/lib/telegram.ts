import { api } from "./api";

export type TelegramState =
  /** The server has no keys for it. */
  | { status: "unavailable" }
  | { status: "none" }
  | { status: "starting" }
  | { status: "qr"; url: string }
  | { status: "password"; wrong: boolean }
  | { status: "failed"; message: string }
  | { status: "linked"; name: string; contacts: number; isConnected: boolean };

export type TelegramPerson = { id: string; name: string; username: string | null; isChosen: boolean };

/** Sent to this window when the server says the link or the chosen people have changed. */
export const TELEGRAM_CHANGED = "chat:telegram:changed";

export const fetchTelegram = () => api.get<TelegramState>("/telegram").then((r) => r.data);
export const beginTelegramLink = () => api.post("/telegram/link");
export const cancelTelegramLink = () => api.delete("/telegram/link");
export const sendTelegramPassword = (password: string) => api.post("/telegram/password", { password });
export const unlinkTelegram = () => api.delete<{ loggedOut: boolean }>("/telegram").then((r) => r.data.loggedOut);
export const fetchTelegramPeople = () =>
  api.get<{ people: TelegramPerson[] }>("/telegram/people").then((r) => r.data.people);
export const chooseTelegramPeople = (ids: string[]) => api.put("/telegram/people", { ids });
