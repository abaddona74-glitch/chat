import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { api } from "../lib/api";
import { SetWindowCaptionTheme } from "../platform/bridge";
import {
  computeDarkBubbleMine,
  downloadJsonFile,
  hexToRgb,
  normalizeHexColor,
  readableOn,
  shiftHexColor,
} from "../utils/formatters";
import {
  DEFAULT_THEME_PALETTE,
  THEME_PROFILES_FILE_VERSION,
  THEME_PROFILES_STORAGE_KEY,
  createThemeProfileId,
  normalizeThemePalette,
  parseThemeProfileFromUnknown,
  readLocalThemeProfiles,
} from "../lib/themeProfiles";
import type {
  CommunityThemeProfile,
  LocalThemeProfile,
  ThemePalette,
} from "../lib/themeProfiles";
import type { PublicUser } from "../types";

type UseThemeSettingsParams = {
  token: string | null;
  currentUser: PublicUser | null;
  showSettings: boolean;
};

export function useThemeSettings({
  token,
  currentUser,
  showSettings,
}: UseThemeSettingsParams) {
  const [nightMode] = useState(true);
  const [themeAccentColor, setThemeAccentColor] = useState(() =>
    normalizeHexColor(localStorage.getItem("theme_accent_color"), "#0e7c66"),
  );
  const [themeLayoutColor, setThemeLayoutColor] = useState(() =>
    normalizeHexColor(localStorage.getItem("theme_layout_color"), "#1e2c3a"),
  );
  const [themeTextColor, setThemeTextColor] = useState(() => {
    const saved = localStorage.getItem("theme_text_color");
    if (
      !saved ||
      saved === "#e1e8ef" ||
      saved === "#f8fafc" ||
      saved === "#ffffff" ||
      saved.toLowerCase() === "#fff"
    ) {
      return "#d4d4d8";
    }
    return normalizeHexColor(saved, "#d4d4d8");
  });
  const [themeBackgroundColor, setThemeBackgroundColor] = useState(() =>
    normalizeHexColor(
      localStorage.getItem("theme_background_color"),
      "#17212b",
    ),
  );
  const [themeInputColor, setThemeInputColor] = useState(() =>
    normalizeHexColor(localStorage.getItem("theme_input_color"), "#17212b"),
  );
  const [themeProfileName, setThemeProfileName] = useState("");
  const [localThemeProfiles, setLocalThemeProfiles] = useState<
    LocalThemeProfile[]
  >(() => readLocalThemeProfiles());
  const [communityThemeProfiles, setCommunityThemeProfiles] = useState<
    CommunityThemeProfile[]
  >([]);
  const [themeProfilesLoading, setThemeProfilesLoading] = useState(false);
  const [themeProfilesSharing, setThemeProfilesSharing] = useState(false);

  const defaultThemeAppliedRef = useRef<boolean>(false);

  useEffect(() => {
    document.documentElement.classList.add("dark");
    localStorage.setItem("night_mode", "true");
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const accent = normalizeHexColor(themeAccentColor, "#0e7c66");
    const layout = normalizeHexColor(themeLayoutColor, "#1e2c3a");
    const text = normalizeHexColor(themeTextColor, "#d4d4d8");
    const bg = normalizeHexColor(themeBackgroundColor, "#17212b");
    const input = normalizeHexColor(themeInputColor, "#17212b");

    const accentRgb = hexToRgb(accent);
    const textRgb = hexToRgb(text);

    const onAccent = readableOn(accent);
    root.style.setProperty("--custom-accent", accent);
    root.style.setProperty("--custom-on-accent", onAccent);
    // Hover moves away from the label colour, so the label never loses contrast
    root.style.setProperty(
      "--custom-accent-strong",
      shiftHexColor(accent, onAccent === "#ffffff" ? -24 : 20),
    );
    root.style.setProperty(
      "--custom-accent-light",
      accentRgb
        ? `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, 0.15)`
        : "rgba(14, 124, 102, 0.15)",
    );

    root.style.setProperty("--custom-dark-bg", bg);
    root.style.setProperty("--custom-dark-panel", layout);
    root.style.setProperty(
      "--custom-dark-panel-hover",
      shiftHexColor(layout, 12),
    );
    root.style.setProperty("--custom-dark-line", shiftHexColor(layout, 20));
    root.style.setProperty("--custom-dark-text", text);
    root.style.setProperty(
      "--custom-dark-muted",
      textRgb
        ? `rgba(${textRgb.r}, ${textRgb.g}, ${textRgb.b}, 0.74)`
        : "#94a3b8",
    );
    root.style.setProperty(
      "--custom-dark-bubble-theirs",
      shiftHexColor(layout, 14),
    );
    root.style.setProperty("--custom-dark-bubble-theirs-text", text);
    const darkBubbleMine = computeDarkBubbleMine(accent, layout);
    root.style.setProperty("--custom-dark-bubble-mine", darkBubbleMine);
    root.style.setProperty("--custom-dark-mine-text", text);

    root.style.setProperty("--custom-light-bg", bg);
    root.style.setProperty("--custom-light-panel", layout);
    root.style.setProperty(
      "--custom-light-panel-hover",
      shiftHexColor(layout, 10),
    );
    root.style.setProperty("--custom-light-line", shiftHexColor(layout, -12));
    root.style.setProperty("--custom-light-text", text);
    root.style.setProperty(
      "--custom-light-muted",
      textRgb
        ? `rgba(${textRgb.r}, ${textRgb.g}, ${textRgb.b}, 0.74)`
        : "#65676b",
    );
    root.style.setProperty(
      "--custom-light-bubble-theirs",
      shiftHexColor(layout, -8),
    );
    root.style.setProperty("--custom-light-bubble-theirs-text", text);
    root.style.setProperty("--custom-dark-input-bg", input);
    root.style.setProperty("--custom-light-input-bg", input);

    const captionColor = nightMode ? layout : shiftHexColor(layout, 6);
    const captionTextColor = nightMode ? text : shiftHexColor(text, -36);
    SetWindowCaptionTheme(captionColor, captionTextColor, nightMode).catch(
      () => {},
    );

    localStorage.setItem("theme_accent_color", accent);
    localStorage.setItem("theme_layout_color", layout);
    localStorage.setItem("theme_text_color", text);
    localStorage.setItem("theme_background_color", bg);
    localStorage.setItem("theme_input_color", input);
  }, [
    themeAccentColor,
    themeLayoutColor,
    themeTextColor,
    themeBackgroundColor,
    themeInputColor,
    nightMode,
  ]);

  const getCurrentThemePalette = useCallback(
    (): ThemePalette => ({
      accentColor: normalizeHexColor(
        themeAccentColor,
        DEFAULT_THEME_PALETTE.accentColor,
      ),
      layoutColor: normalizeHexColor(
        themeLayoutColor,
        DEFAULT_THEME_PALETTE.layoutColor,
      ),
      textColor: normalizeHexColor(
        themeTextColor,
        DEFAULT_THEME_PALETTE.textColor,
      ),
      backgroundColor: normalizeHexColor(
        themeBackgroundColor,
        DEFAULT_THEME_PALETTE.backgroundColor,
      ),
      inputColor: normalizeHexColor(
        themeInputColor,
        DEFAULT_THEME_PALETTE.inputColor,
      ),
    }),
    [
      themeAccentColor,
      themeLayoutColor,
      themeTextColor,
      themeBackgroundColor,
      themeInputColor,
    ],
  );

  const applyThemePalette = useCallback((palette: Partial<ThemePalette>) => {
    const next = normalizeThemePalette(palette);
    setThemeAccentColor(next.accentColor);
    setThemeLayoutColor(next.layoutColor);
    setThemeTextColor(next.textColor);
    setThemeBackgroundColor(next.backgroundColor);
    setThemeInputColor(next.inputColor);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        THEME_PROFILES_STORAGE_KEY,
        JSON.stringify(localThemeProfiles),
      );
    } catch {
      // ignore quota/storage errors
    }
  }, [localThemeProfiles]);

  useEffect(() => {
    if (!showSettings || !token) return;
    let cancelled = false;

    const loadCommunityProfiles = async (silent = false) => {
      if (!silent) setThemeProfilesLoading(true);
      try {
        const res = await api.get<{ profiles: CommunityThemeProfile[] }>(
          "/users/theme-profiles",
          {
            params: { limit: 80 },
          },
        );
        if (!cancelled) {
          setCommunityThemeProfiles(
            Array.isArray(res.data?.profiles) ? res.data.profiles : [],
          );
        }
      } catch {
        if (!cancelled && !silent) {
          toast.error("Hamjamiyat mavzulari yuklanmadi");
        }
      } finally {
        if (!cancelled && !silent) {
          setThemeProfilesLoading(false);
        }
      }
    };

    void loadCommunityProfiles();
    const intervalId = window.setInterval(() => {
      void loadCommunityProfiles(true);
    }, 10000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [showSettings, token]);

  useEffect(() => {
    if (!token || !currentUser || defaultThemeAppliedRef.current) return;

    const hasSavedTheme = [
      "theme_accent_color",
      "theme_layout_color",
      "theme_text_color",
      "theme_background_color",
      "theme_input_color",
    ].some((key) => Boolean(localStorage.getItem(key)));

    if (hasSavedTheme) {
      defaultThemeAppliedRef.current = true;
      return;
    }

    let cancelled = false;
    const loadDefaultTheme = async () => {
      try {
        const res = await api.get<{ profiles: CommunityThemeProfile[] }>(
          "/users/theme-profiles",
          {
            params: { limit: 1 },
          },
        );
        const profile = Array.isArray(res.data?.profiles)
          ? res.data.profiles[0]
          : null;
        if (!cancelled && profile) {
          applyThemePalette({
            accentColor: profile.accentColor,
            layoutColor: profile.layoutColor,
            textColor: profile.textColor,
            backgroundColor: profile.backgroundColor,
            inputColor: profile.inputColor,
          });
        }
      } catch {
        // ignore: keep fallback palette
      } finally {
        defaultThemeAppliedRef.current = true;
      }
    };

    void loadDefaultTheme();
    return () => {
      cancelled = true;
    };
  }, [token, currentUser, applyThemePalette]);

  const saveCurrentThemeProfileLocally = useCallback(() => {
    const name =
      themeProfileName.trim() || `Theme ${localThemeProfiles.length + 1}`;
    const profile: LocalThemeProfile = {
      id: createThemeProfileId(),
      name: name.slice(0, 60),
      palette: getCurrentThemePalette(),
      createdAt: new Date().toISOString(),
    };
    setLocalThemeProfiles((prev) => [profile, ...prev].slice(0, 300));
    setThemeProfileName("");
    toast.success("Mavzu saqlandi");
  }, [getCurrentThemePalette, localThemeProfiles.length, themeProfileName]);

  const exportThemeProfilesToFile = useCallback(() => {
    const payload = {
      version: THEME_PROFILES_FILE_VERSION,
      exportedAt: new Date().toISOString(),
      profiles: localThemeProfiles,
    };
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    downloadJsonFile(`theme-profiles-${stamp}.json`, payload);
    toast.success("Mavzular JSON faylga saqlandi");
  }, [localThemeProfiles]);

  const importThemeProfilesFromFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const incomingRaw = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === "object" &&
            Array.isArray((parsed as { profiles?: unknown[] }).profiles)
          ? (parsed as { profiles: unknown[] }).profiles
          : [parsed];

      const imported = incomingRaw
        .map(parseThemeProfileFromUnknown)
        .filter((p): p is LocalThemeProfile => Boolean(p))
        .map((p) => ({
          ...p,
          id: createThemeProfileId(),
          createdAt: new Date().toISOString(),
        }));

      if (!imported.length) {
        toast.error("Faylda mavzu topilmadi");
        return;
      }

      setLocalThemeProfiles((prev) => [...imported, ...prev].slice(0, 300));
      toast.success(`${imported.length} ta mavzu yuklandi`);
    } catch {
      toast.error("Fayl noto'g'ri");
    }
  }, []);

  const shareCurrentThemeProfile = useCallback(async () => {
    const name = themeProfileName.trim();
    if (!name) {
      toast.error("Ulashish uchun nom kiriting");
      return;
    }
    setThemeProfilesSharing(true);
    try {
      const payload = {
        name: name.slice(0, 60),
        ...getCurrentThemePalette(),
        isPublic: true,
      };
      const res = await api.post<{ profile: CommunityThemeProfile }>(
        "/users/theme-profiles",
        payload,
      );
      const created = res.data?.profile;
      if (created) {
        setCommunityThemeProfiles((prev) => [created, ...prev]);
      }
      setThemeProfileName("");
      toast.success("Mavzu hamjamiyatga joylandi");
    } catch {
      toast.error("Ulashib bo'lmadi");
    } finally {
      setThemeProfilesSharing(false);
    }
  }, [getCurrentThemePalette, themeProfileName]);

  return {
    nightMode,
    themeAccentColor,
    setThemeAccentColor,
    themeLayoutColor,
    setThemeLayoutColor,
    themeTextColor,
    setThemeTextColor,
    themeBackgroundColor,
    setThemeBackgroundColor,
    themeInputColor,
    setThemeInputColor,
    themeProfileName,
    setThemeProfileName,
    localThemeProfiles,
    setLocalThemeProfiles,
    communityThemeProfiles,
    themeProfilesLoading,
    themeProfilesSharing,
    getCurrentThemePalette,
    applyThemePalette,
    saveCurrentThemeProfileLocally,
    exportThemeProfilesToFile,
    importThemeProfilesFromFile,
    shareCurrentThemeProfile,
  };
}
