import { api } from "./api";
import type { PublicUser } from "../types";

export type BlockedUser = Pick<PublicUser, "id" | "displayName" | "username" | "avatarUrl">;

export const fetchBlocked = () =>
  api.get<{ users: BlockedUser[] }>("/friends/blocked").then((r) => r.data.users);

export const setBlocked = (userId: string, isBlocked: boolean) =>
  isBlocked ? api.post(`/friends/block/${userId}`) : api.delete(`/friends/block/${userId}`);
