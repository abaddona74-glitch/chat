import { createHmac } from "node:crypto";
import { env } from "../config/env.js";

const LIFETIME_S = 24 * 60 * 60;

/**
 * The STUN and TURN servers for a user's calls. TURN stands beside this server and shares TURN_SECRET with it
 * (coturn's use-auth-secret), so the apps carry no password and nothing in them changes when the server moves.
 */
export function iceServers(userId: string) {
  if (!env.TURN_SECRET) return [];
  const host = new URL(env.PUBLIC_BASE_URL).hostname;
  const username = `${Math.floor(Date.now() / 1000) + LIFETIME_S}:${userId}`;
  const credential = createHmac("sha1", env.TURN_SECRET).update(username).digest("base64");
  return [
    { urls: `stun:${host}:3478` },
    { urls: `turn:${host}:3478`, username, credential },
    { urls: `turn:${host}:3478?transport=tcp`, username, credential }
  ];
}
