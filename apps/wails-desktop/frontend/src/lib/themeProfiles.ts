import { normalizeHexColor } from "../utils/formatters";

export type ThemePalette = {
  accentColor: string;
  layoutColor: string;
  textColor: string;
  backgroundColor: string;
  inputColor: string;
};

export type LocalThemeProfile = {
  id: string;
  name: string;
  palette: ThemePalette;
  createdAt: string;
};

export type CommunityThemeProfile = {
  id: string;
  name: string;
  accentColor: string;
  layoutColor: string;
  textColor: string;
  backgroundColor: string;
  inputColor: string;
  createdAt: string;
  author: {
    id: string;
    displayName: string;
    username?: string | null;
  };
};

export const DEFAULT_THEME_PALETTE: ThemePalette = {
  accentColor: "#0e7c66",
  layoutColor: "#1e2c3a",
  textColor: "#d4d4d8",
  backgroundColor: "#17212b",
  inputColor: "#17212b",
};

export const THEME_PROFILES_STORAGE_KEY = "theme_profiles_local_v1";
export const THEME_PROFILES_FILE_VERSION = 1;

export function createThemeProfileId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `theme_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizeThemePalette(
  raw: Partial<ThemePalette> | null | undefined,
): ThemePalette {
  return {
    accentColor: normalizeHexColor(
      raw?.accentColor,
      DEFAULT_THEME_PALETTE.accentColor,
    ),
    layoutColor: normalizeHexColor(
      raw?.layoutColor,
      DEFAULT_THEME_PALETTE.layoutColor,
    ),
    textColor: normalizeHexColor(
      raw?.textColor,
      DEFAULT_THEME_PALETTE.textColor,
    ),
    backgroundColor: normalizeHexColor(
      raw?.backgroundColor,
      DEFAULT_THEME_PALETTE.backgroundColor,
    ),
    inputColor: normalizeHexColor(
      raw?.inputColor,
      DEFAULT_THEME_PALETTE.inputColor,
    ),
  };
}

export function parseThemeProfileFromUnknown(
  raw: unknown,
): LocalThemeProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const paletteCandidate =
    source.palette && typeof source.palette === "object"
      ? (source.palette as Partial<ThemePalette>)
      : (source as Partial<ThemePalette>);
  const palette = normalizeThemePalette(paletteCandidate);

  const name =
    typeof source.name === "string" && source.name.trim()
      ? source.name.trim().slice(0, 60)
      : "Imported theme";

  return {
    id:
      typeof source.id === "string" && source.id.trim()
        ? source.id
        : createThemeProfileId(),
    name,
    palette,
    createdAt:
      typeof source.createdAt === "string" && source.createdAt
        ? source.createdAt
        : new Date().toISOString(),
  };
}

export function readLocalThemeProfiles(): LocalThemeProfile[] {
  try {
    const raw = localStorage.getItem(THEME_PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(parseThemeProfileFromUnknown)
      .filter((v): v is LocalThemeProfile => Boolean(v));
  } catch {
    return [];
  }
}
