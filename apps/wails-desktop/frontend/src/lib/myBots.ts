import { api } from "./api";

/** A bot of the signed-in user, as the server gives it to its owner. */
export type MyBot = {
  id: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  description: string | null;
  readAll: boolean;
  inline: boolean;
};

export const errorText = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export const fetchMyBots = () => api.get<{ bots: MyBot[] }>("/bots").then((res) => res.data.bots);

export const updateMyBot = (id: string, data: Partial<MyBot>) =>
  api.patch<{ bot: MyBot }>(`/bots/${id}`, data).then((res) => res.data.bot);

/** Puts the picture on the server and gives its address. */
export async function uploadPhoto(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await api.post<{ url: string }>("/upload", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data.url;
}
