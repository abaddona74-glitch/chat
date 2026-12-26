import { API_URL } from "../lib/api";
import { PublicUser } from "../types";

/** Convert file URLs — make relative URLs absolute for desktop, strip old domains */
export function normalizeFileUrl(
  url: string | null | undefined,
): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("/")) return `${API_URL}${url}`;
  try {
    const u = new URL(url);
    // Google profile photos are not ours to serve.
    if (u.hostname.endsWith(".googleusercontent.com")) return url;
    return `${API_URL}${u.pathname}`;
  } catch {
    return url;
  }
}

export function getInitialLetter(value: string | null | undefined): string {
  const s = (value ?? "").trim();
  return s ? s.charAt(0).toUpperCase() : "?";
}

export function hasUsableAvatar(avatarUrl: string | null | undefined): boolean {
  const s = (avatarUrl ?? "").trim().toLowerCase();
  return Boolean(s && s !== "null" && s !== "undefined");
}

export function escapeForRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function mentionInsertText(user: PublicUser): string {
  const preferred = user.username?.trim() || user.displayName.trim();
  return `@${preferred} `;
}

export function downloadJsonFile(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}

export function normalizeVolumeLevel(value: number, fallback = 1): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(2, Math.max(0, value));
}

export function toMediaElementVolume(value: number, fallback = 1): number {
  return Math.min(normalizeVolumeLevel(value, fallback), 1);
}

export function normalizeHexColor(
  value: string | null | undefined,
  fallback: string,
): string {
  const raw = (value ?? "").trim();
  const fullHex = /^#([\da-fA-F]{6})$/;
  const shortHex = /^#([\da-fA-F]{3})$/;
  if (fullHex.test(raw)) return raw.toLowerCase();
  const short = raw.match(shortHex);
  if (short) {
    const [r, g, b] = short[1].split("");
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function hexToRgb(
  hex: string,
): { r: number; g: number; b: number } | null {
  const normalized = normalizeHexColor(hex, "#000000");
  const match = normalized.match(
    /^#([\da-fA-F]{2})([\da-fA-F]{2})([\da-fA-F]{2})$/,
  );
  if (!match) return null;
  return {
    r: parseInt(match[1], 16),
    g: parseInt(match[2], 16),
    b: parseInt(match[3], 16),
  };
}

export function shiftHexColor(hex: string, offset: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (v: number) => clamp(v).toString(16).padStart(2, "0");
  return `#${toHex(rgb.r + offset)}${toHex(rgb.g + offset)}${toHex(rgb.b + offset)}`;
}

/** White on an accent fill, or near-black when white would fall below 4.5:1. */
export function readableOn(hex: string): "#ffffff" | "#0b1014" {
  const rgb = hexToRgb(hex);
  if (!rgb) return "#ffffff";
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
  return 1.05 / (lum + 0.05) >= 4.5 ? "#ffffff" : "#0b1014";
}

export function computeDarkBubbleMine(accentHex: string, layoutHex?: string): string {
  const clean = (hex: string) => (hex.startsWith("#") ? hex : `#${hex}`);
  const accent = clean(accentHex || "#0088cc").toLowerCase();
  const layRgb = (layoutHex ? hexToRgb(layoutHex) : null) || { r: 23, g: 33, b: 43 };
  // The presets below are dark; light themes have dark text and need the light blend.
  const isLight = layRgb.r * 0.299 + layRgb.g * 0.587 + layRgb.b * 0.114 > 140;
  const rgb = hexToRgb(accent);
  const blend = (c: number, bg: number) => Math.max(0, Math.min(255, Math.round(c * 0.4 + bg * 0.6)));
  const toHex = (v: number) => v.toString(16).padStart(2, "0");
  const mixed = rgb
    ? `#${toHex(blend(rgb.r, layRgb.r))}${toHex(blend(rgb.g, layRgb.g))}${toHex(blend(rgb.b, layRgb.b))}`
    : null;
  if (isLight && mixed) return mixed;
  // Classic Telegram / Dark Slate Blue presets:
  if (
    accent === "#0088cc" ||
    accent === "#2f8ee8" ||
    accent === "#0284c7" ||
    accent === "#0ea5e9" ||
    accent === "#3b82f6"
  ) {
    return "#2b5278";
  }
  if (accent === "#0e7c66" || accent === "#10b981") {
    return "#174338";
  }
  if (accent === "#be608f" || accent === "#ec4899") {
    return "#5c2a44";
  }
  if (accent === "#a855f7" || accent === "#8b5cf6") {
    return "#3b2854";
  }
  if (accent === "#f97316" || accent === "#ef4444") {
    return "#52261e";
  }

  // 40% accent over 60% layout keeps the contrast soft
  return mixed ?? "#2b5278";
}

export function formatCallDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatCallLogDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hh = Math.floor(safe / 3600);
  const mm = Math.floor((safe % 3600) / 60);
  const ss = safe % 60;

  if (hh > 0) {
    return `${hh}h ${mm}m`;
  }
  if (mm > 0) {
    return `${mm}m ${ss}s`;
  }
  return `${ss}s`;
}

export function normalizeLegacyCallLogText(text: string): string {
  const match = text.match(/^(?:📞\s*)?Call ended\s*•\s*(\d+):(\d{2})$/);
  if (!match) {
    return text.replace(/^📞\s*/, "");
  }

  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) {
    return text.replace(/^📞\s*/, "");
  }

  const totalSeconds = Math.max(0, minutes * 60 + seconds);
  return `Call ended • ${formatCallLogDuration(totalSeconds)}`;
}

/** Hours and minutes as 14:05, whatever the system's own format is. */
export function clockTime(date: string | number | Date): string {
  const d = new Date(date);
  const two = (n: number) => String(n).padStart(2, "0");
  return Number.isNaN(d.getTime()) ? "" : `${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function formatLastSeen(lastSeenAt?: string | null): string {
  if (!lastSeenAt) {
    return "oflayn";
  }

  const seenAt = new Date(lastSeenAt);
  if (Number.isNaN(seenAt.getTime())) {
    return "oflayn";
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const seenStart = new Date(
    seenAt.getFullYear(),
    seenAt.getMonth(),
    seenAt.getDate(),
  );
  const dayDiff = Math.round(
    (todayStart.getTime() - seenStart.getTime()) / 86400000,
  );
  const time = clockTime(seenAt);

  if (dayDiff < 0) {
    return time;
  }

  const relativeDay = dayDiff === 0 ? "bugun" : dayDiff === 1 ? "kecha" : `${dayDiff} kun oldin`;
  return `${relativeDay} ${time}`;
}

const WEEKDAYS = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
const MONTHS = [
  "yanvar", "fevral", "mart", "aprel", "may", "iyun",
  "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
];

/** Heading shown above the first message of each day; null when the day hasn't changed. */
export function daySeparatorLabel(current: string, previous?: string | null): string | null {
  const d = new Date(current);
  if (Number.isNaN(d.getTime())) return null;
  if (previous && new Date(previous).toDateString() === d.toDateString()) return null;
  const now = new Date();
  const days = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
      86400000,
  );
  if (days === 0) return "Bugun";
  if (days === 1) return "Kecha";
  if (days > 1 && days < 7) return WEEKDAYS[d.getDay()];
  const dayMonth = `${d.getDate()}-${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? dayMonth : `${dayMonth}, ${d.getFullYear()}`;
}

const AVATAR_TINTS = ["#1a76b3", "#b0563f", "#27795d", "#7a5fd0", "#b8437a", "#4f5bd5", "#0e7490"];

/** Stable avatar colour for people without a photo. */
export function avatarTint(id?: string | null): string {
  let h = 0;
  for (const ch of id ?? "") h = (h * 31 + ch.charCodeAt(0)) | 0;
  return AVATAR_TINTS[Math.abs(h) % AVATAR_TINTS.length];
}

export function formatReadReceiptTime(dateString?: string | null): string {
  if (!dateString) return "";
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return "";

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dateStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayDiff = Math.round(
    (todayStart.getTime() - dateStart.getTime()) / 86400000,
  );

  const time = clockTime(d);

  if (dayDiff === 0) {
    return `Bugun ${time}`;
  }
  if (dayDiff === 1) {
    return `Kecha ${time}`;
  }
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}.${month}.${year} ${time}`;
}

/** When a member may write again; null when nothing stops them, "" when no time is set. */
export function mutedUntilLabel(mutedUntil?: string | null): string | null {
  if (!mutedUntil) return null;
  const until = new Date(mutedUntil);
  if (until.getTime() <= Date.now()) return null;
  if (until.getFullYear() > 9000) return "";
  const time = clockTime(until);
  if (until.toDateString() === new Date().toDateString()) return `${time} gacha`;
  const day = String(until.getDate()).padStart(2, "0");
  const month = String(until.getMonth() + 1).padStart(2, "0");
  return `${day}.${month}.${until.getFullYear()} ${time} gacha`;
}

export function readAxiosMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error && "response" in error) {
    const response = (error as { response?: { data?: { message?: string } } })
      .response;
    if (response?.data?.message) {
      return response.data.message;
    }
  }
  // Axios names its own failures in English: "Network Error", "timeout of 5000ms exceeded".
  if (error && typeof error === "object" && "isAxiosError" in error) {
    return "response" in error && error.response
      ? fallback
      : "Serverga ulanib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.";
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function getAxiosStatus(error: unknown): number | null {
  if (typeof error === "object" && error && "response" in error) {
    const response = (error as { response?: { status?: number } }).response;
    return typeof response?.status === "number" ? response.status : null;
  }
  return null;
}
