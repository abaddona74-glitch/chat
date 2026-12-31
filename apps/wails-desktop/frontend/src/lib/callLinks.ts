import { PublicUser } from "../types";
import { api } from "./api";

type Owner = Pick<PublicUser, "id" | "displayName">;

/** Somebody in Telegram can't be rung from here: they get a link that opens this app and calls back. */
export async function sendCallLink(recipientId: string): Promise<void> {
  const { data } = await api.post<{ url: string }>("/call-links", { recipientId });
  await api.post("/messages", {
    recipientId,
    type: "TEXT",
    text: `📞 Qo'ng'iroqqa chaqiryapman, qo'shiling:\n${data.url}\n\nLink 24 soat ishlaydi.`,
  });
}

export const fetchCallLink = async (token: string) =>
  (await api.get<{ owner: Owner }>(`/call-links/${token}`)).data.owner;

/** Makes the two friends, so they can call each other. */
export const joinCallLink = async (token: string) =>
  (await api.post<{ owner: Owner }>(`/call-links/${token}/join`)).data.owner;

/** The token in a link that opened the Android app. */
export const readCallLink = (url: string | undefined) =>
  /^chatmobile:\/\/call\/([\w-]{22})\/?$/.exec(url ?? "")?.[1] ?? null;
