import React, { useState, useRef, useCallback, useEffect } from "react";
import toast from "react-hot-toast";
import QRCode from "qrcode";
import {
  Mobile,
  Android,
  ScanBarcode,
  Copy,
  Setting2,
  Monitor,
  Notification,
  VolumeHigh,
  Music,
  RotateLeft,
  CallCalling,
  Call,
  Colorfilter,
  Image as ImageIcon,
  Lock,
  ShieldSecurity,
  Global,
  Refresh,
  Shield,
  RefreshCircle,
  Code,
  Play,
  TickCircle,
  CloseCircle,
} from "iconsax-react";
import { api, API_URL } from "../../lib/api";
import { DEFAULT_RINGTONE_URL } from "../../lib/callSounds";
import {
  PublicUser,
  LocalThemeProfile,
  CommunityThemeProfile,
  UpdateHistoryEntry,
  ZeroTierNetwork,
  AutoAnswerConfig,
} from "../../types";
import {
  GetProxyConfig,
  SaveProxyConfig,
  GetToastPosition,
  SetToastPosition,
  SetCloseToTray,
  CheckForUpdate,
  FetchPublicIp,
  GetZeroTierNetworks,
  OpenDevTools,
  BrowserOpenURL,
  isWailsRuntime,
} from "../../platform/bridge";
import {
  normalizeHexColor,
  computeDarkBubbleMine,
} from "../../utils/formatters";
import { ActivityMonitorSection } from "./ActivityMonitorSection";
export interface IceProbeResult {
  url: string;
  ok: boolean;
  candidateTypes: string[];
  rttMs: number;
  error?: string;
}

const isWails = isWailsRuntime;
const PASSCODE_MAX_LENGTH = 12;

function sanitizePasscodeInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, PASSCODE_MAX_LENGTH);
}

function hashPasscode(code: string): string {
  let h = 0;
  for (let i = 0; i < code.length; i++) {
    h = ((h << 5) - h + code.charCodeAt(i)) | 0;
  }
  return String(h);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrl(
  dataUrl: string,
  maxSide = 1600,
  quality = 0.82,
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(dataUrl);
          return;
        }

        const scale = Math.min(1, maxSide / Math.max(w, h));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export interface TelegramThemePreset {
  id: string;
  name: string;
  previewBg: string;
  previewIncoming: string;
  previewOutgoing: string;
  accentColor: string;
  layoutColor: string;
  textColor: string;
  backgroundColor: string;
  inputColor: string;
}

export const TELEGRAM_THEMES: TelegramThemePreset[] = [
  {
    id: "classic",
    name: "Classic",
    previewBg: "#99b882",
    previewIncoming: "#ffffff",
    previewOutgoing: "#e2f7cb",
    accentColor: "#4fae63",
    layoutColor: "#ffffff",
    textColor: "#222222",
    backgroundColor: "#cce5af",
    inputColor: "#ffffff",
  },
  {
    id: "day",
    name: "Day",
    previewBg: "#70b1e8",
    previewIncoming: "#ffffff",
    previewOutgoing: "#55a4ec",
    accentColor: "#2f8ee8",
    layoutColor: "#ffffff",
    textColor: "#111827",
    backgroundColor: "#8fc4f3",
    inputColor: "#ffffff",
  },
  {
    id: "tinted",
    name: "Tinted",
    previewBg: "#43323e",
    previewIncoming: "#2a2228",
    previewOutgoing: "#874d6c",
    accentColor: "#be608f",
    layoutColor: "#221c21",
    textColor: "#f5e6ee",
    backgroundColor: "#2e242c",
    inputColor: "#1d171c",
  },
  {
    id: "night",
    name: "Night",
    previewBg: "#0e1621",
    previewIncoming: "#182533",
    previewOutgoing: "#2b5278",
    accentColor: "#0088cc",
    layoutColor: "#17212b",
    textColor: "#d4d4d8",
    backgroundColor: "#0e1621",
    inputColor: "#17212b",
  },
];

const TELEGRAM_ACCENTS = [
  "#0088cc",
  "#2f8ee8",
  "#0e7c66",
  "#22c55e",
  "#f97316",
  "#ef4444",
  "#a855f7",
  "#ec4899",
  "#64748b",
];

const ACCENT_COLOR_PRESETS = [
  "#0e7c66",
  "#3b82f6",
  "#f97316",
  "#ef4444",
  "#a855f7",
  "#22c55e",
];
const LAYOUT_COLOR_PRESETS = [
  "#1e2c3a",
  "#22313f",
  "#2a2438",
  "#1f2937",
  "#14213d",
  "#102a43",
];
const TEXT_COLOR_PRESETS = [
  "#e1e8ef",
  "#f1f5f9",
  "#fde68a",
  "#d1fae5",
  "#e9d5ff",
  "#fbcfe8",
];

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: PublicUser | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<PublicUser | null>>;

  // General Desktop Settings
  startupEnabled: boolean;
  toggleStartup: () => Promise<void>;
  launchMinimizedOnStartup: boolean;
  toggleLaunchMinimizedOnStartup: () => Promise<void>;
  closeToTray: boolean;
  setCloseToTray: (val: boolean) => void;
  toastPosition: "bottom-left" | "bottom-right";
  setToastPositionState: (val: "bottom-left" | "bottom-right") => void;
  smoothCaret: boolean;
  setSmoothCaret: (val: boolean) => void;
  cursorBlink: boolean;
  setCursorBlink: (val: boolean) => void;
  sendSound: boolean;
  setSendSound: (val: boolean) => void;

  // Call Settings
  ringtoneUrl: string;
  ringtoneLabel: string;
  ringtoneUploading: boolean;
  useServerRingtone: () => Promise<void>;
  previewRingtone: () => void;
  resetCustomRingtone: () => void;
  handleRingtoneUpload: (file: File) => Promise<void>;
  dialToneUrl: string;
  dialToneLabel: string;
  dialToneUploading: boolean;
  previewDialTone: () => void;
  resetCustomDialTone: () => void;
  handleDialToneUpload: (file: File) => Promise<void>;
  onOpenAutoAnswer?: () => void;
  autoAnswerConfig?: AutoAnswerConfig;

  // Design Settings
  themeAccentColor: string;
  setThemeAccentColor: (val: string) => void;
  themeLayoutColor: string;
  setThemeLayoutColor: (val: string) => void;
  themeTextColor: string;
  setThemeTextColor: (val: string) => void;
  themeBackgroundColor: string;
  setThemeBackgroundColor: (val: string) => void;
  themeInputColor: string;
  setThemeInputColor: (val: string) => void;
  themeProfileName: string;
  setThemeProfileName: (val: string) => void;
  saveCurrentThemeProfileLocally: () => void;
  exportThemeProfilesToFile: () => void;
  importThemeProfilesFromFile: (file: File) => Promise<void>;
  shareCurrentThemeProfile: () => Promise<void>;
  themeProfilesSharing: boolean;
  localThemeProfiles: LocalThemeProfile[];
  setLocalThemeProfiles: React.Dispatch<React.SetStateAction<LocalThemeProfile[]>>;
  communityThemeProfiles: CommunityThemeProfile[];
  themeProfilesLoading: boolean;
  applyThemePalette: (palette: any) => void;
  chatBackgroundImage: string;
  setChatBackgroundImage: (val: string) => void;

  // Security / App Lock
  appLockEnabled: boolean;
  setAppLockEnabled: (val: boolean) => void;
  setAppLocked: (val: boolean) => void;
  autoLockEnabled: boolean;
  setAutoLockEnabled: (val: boolean) => void;
  autoLockMinutes: number;
  setAutoLockMinutes: (val: number) => void;

  // Updates
  appVersion: string;
  setUpdateAvailable: (val: any) => void;
  loadUpdateHistory: () => Promise<void>;
  autoUpdateEnabled: boolean;
  setAutoUpdateEnabled: (val: boolean) => void;
  silentAutoUpdateEnabled?: boolean;
  setSilentAutoUpdateEnabled?: (val: boolean) => void;
  selectedUpdateVersion: string;
  setSelectedUpdateVersion: (val: string) => void;
  isLoadingUpdateHistory: boolean;
  updateHistory: UpdateHistoryEntry[];
  isUpdating: boolean;
  handleUpdateInstall: (version?: string, force?: boolean) => Promise<void>;
  selectedUpdateHistoryItem?: UpdateHistoryEntry | null;

  // Debug / Developer
  runLoopbackCallTest: () => Promise<boolean>;
  probeAllIceServers: () => Promise<IceProbeResult[]>;
  iceProbeResults: IceProbeResult[];
  setIceProbeResults: (val: IceProbeResult[]) => void;

  initialCategory?: "general" | "call" | "design" | "security" | "mobile" | "developer";
  initialShowSetPasscode?: boolean;
  isInline?: boolean;
}

export function SettingsModal(props: SettingsModalProps) {
  const { isInline = false } = props;
  const {
    isOpen,
    onClose,
    currentUser,
    setCurrentUser,
    startupEnabled,
    toggleStartup,
    launchMinimizedOnStartup,
    toggleLaunchMinimizedOnStartup,
    closeToTray,
    setCloseToTray,
    toastPosition,
    setToastPositionState,
    smoothCaret,
    setSmoothCaret,
    cursorBlink,
    setCursorBlink,
    sendSound,
    setSendSound,
    ringtoneUrl,
    ringtoneLabel,
    ringtoneUploading,
    useServerRingtone,
    previewRingtone,
    resetCustomRingtone,
    handleRingtoneUpload,
    dialToneUrl,
    dialToneLabel,
    dialToneUploading,
    previewDialTone,
    resetCustomDialTone,
    handleDialToneUpload,
    onOpenAutoAnswer,
    autoAnswerConfig,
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
    saveCurrentThemeProfileLocally,
    exportThemeProfilesToFile,
    importThemeProfilesFromFile,
    shareCurrentThemeProfile,
    themeProfilesSharing,
    localThemeProfiles,
    setLocalThemeProfiles,
    communityThemeProfiles,
    themeProfilesLoading,
    applyThemePalette,
    chatBackgroundImage,
    setChatBackgroundImage,
    appLockEnabled,
    setAppLockEnabled,
    setAppLocked,
    autoLockEnabled,
    setAutoLockEnabled,
    autoLockMinutes,
    setAutoLockMinutes,
    appVersion,
    setUpdateAvailable,
    loadUpdateHistory,
    autoUpdateEnabled,
    setAutoUpdateEnabled,
    silentAutoUpdateEnabled = true,
    setSilentAutoUpdateEnabled,
    selectedUpdateVersion,
    setSelectedUpdateVersion,
    isLoadingUpdateHistory,
    updateHistory,
    isUpdating,
    handleUpdateInstall,
    selectedUpdateHistoryItem,
    runLoopbackCallTest,
    probeAllIceServers,
    iceProbeResults,
    setIceProbeResults,
  } = props;

  // Internal tab state
  const [settingsCategory, setSettingsCategory] = useState<
    "general" | "call" | "design" | "security" | "mobile" | "developer"
  >(() => props.initialCategory || "general");

  // Mobile APK & QR state
  const [mobileQrUrl, setMobileQrUrl] = useState<string>("");
  const mobileApkUrl = `${API_URL}/update/android/download`;

  useEffect(() => {
    if (settingsCategory === "mobile" && !mobileQrUrl) {
      QRCode.toDataURL(mobileApkUrl, {
        margin: 1,
        width: 240,
        color: {
          dark: "#0f172a",
          light: "#ffffff",
        },
      })
        .then((url) => setMobileQrUrl(url))
        .catch((err) => console.error("QR Code error:", err));
    }
  }, [settingsCategory, mobileApkUrl, mobileQrUrl]);

  // Passcode modal internal state
  const [showSetPasscode, setShowSetPasscode] = useState(
    () => Boolean(props.initialShowSetPasscode)
  );

  useEffect(() => {
    if (isOpen) {
      if (props.initialCategory) {
        setSettingsCategory(props.initialCategory);
      }
      if (props.initialShowSetPasscode) {
        setShowSetPasscode(true);
      }
    }
  }, [isOpen, props.initialCategory, props.initialShowSetPasscode]);

  // Developer unlock state
  const [developerUnlocked, setDeveloperUnlocked] = useState(
    () => localStorage.getItem("dev_unlocked") === "true",
  );
  const [developerTapCount, setDeveloperTapCount] = useState(0);

  const handleDeveloperTap = useCallback(() => {
    if (developerUnlocked) {
      setSettingsCategory("developer");
      return;
    }
    setDeveloperTapCount((prev) => {
      const next = prev + 1;
      if (next >= 3) {
        setDeveloperUnlocked(true);
        localStorage.setItem("dev_unlocked", "true");
        setSettingsCategory("developer");
        toast.success(
          "Developer mode faollashdi! Endi istalgan joyda Alt+Shift+D yoki Ctrl+Shift+D bosib element tanlashingiz mumkin.",
          { duration: 5000 }
        );
        return 0;
      }
      return next;
    });
  }, [developerUnlocked]);

  const [newPasscode, setNewPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");

  const handleSetPasscode = () => {
    if (newPasscode.length < 4) {
      toast.error("Password must be at least 4 characters.");
      return;
    }
    if (newPasscode !== confirmPasscode) {
      toast.error("Passwords do not match.");
      return;
    }
    localStorage.setItem("app_lock_hash", hashPasscode(newPasscode));
    setAppLockEnabled(true);
    setShowSetPasscode(false);
    setNewPasscode("");
    setConfirmPasscode("");
    toast.success("App passcode set!");
  };

  const handleRemovePasscode = () => {
    localStorage.removeItem("app_lock_hash");
    setAppLockEnabled(false);
    setAppLocked(false);
    toast.success("App passcode removed.");
  };

  // 2FA state
  const [twoFAQrDataUrl, setTwoFAQrDataUrl] = useState("");
  const [twoFASetupCode, setTwoFASetupCode] = useState("");
  const [twoFADisableCode, setTwoFADisableCode] = useState("");

  const startTwoFASetup = async () => {
    try {
      const response = await api.post("/auth/2fa/setup");
      setTwoFAQrDataUrl(response.data.qrDataUrl);
      setTwoFASetupCode("");
    } catch {
      toast.error("Failed to start 2FA setup");
    }
  };

  const enableTwoFA = async () => {
    try {
      await api.post("/auth/2fa/enable", { code: twoFASetupCode.trim() });
      setTwoFAQrDataUrl("");
      setTwoFASetupCode("");
      setCurrentUser((prev) => (prev ? { ...prev, isTwoFAEnabled: true } : null));
      toast.success("2FA enabled successfully");
    } catch {
      toast.error("Failed to enable 2FA");
    }
  };

  const disableTwoFA = async () => {
    try {
      await api.post("/auth/2fa/disable", { code: twoFADisableCode.trim() });
      setTwoFADisableCode("");
      setCurrentUser((prev) => (prev ? { ...prev, isTwoFAEnabled: false } : null));
      toast.success("2FA disabled successfully");
    } catch {
      toast.error("Failed to disable 2FA");
    }
  };

  // Network public IP & ZeroTier state
  const [publicIp, setPublicIp] = useState<string>("");
  const [publicIpError, setPublicIpError] = useState<string>("");
  const [ipLoading, setIpLoading] = useState(false);
  const [zerotierNetworks, setZerotierNetworks] = useState<ZeroTierNetwork[]>([]);
  const [ztLoading, setZtLoading] = useState(false);

  const fetchZeroTier = useCallback(async () => {
    setZtLoading(true);
    try {
      const nets = await GetZeroTierNetworks();
      setZerotierNetworks(Array.isArray(nets) ? (nets as ZeroTierNetwork[]) : []);
    } catch {
      setZerotierNetworks([]);
    } finally {
      setZtLoading(false);
    }
  }, []);

  const fetchPublicIp = async () => {
    setIpLoading(true);
    setPublicIpError("");
    try {
      if (isWails) {
        const result: any = await FetchPublicIp();
        if (result?.error) {
          setPublicIp("");
          setPublicIpError(String(result.error));
        } else if (result?.ip) {
          setPublicIp(String(result.ip));
          setPublicIpError("");
        } else {
          setPublicIp("");
          setPublicIpError("Aniqlanmadi");
        }
      } else {
        const endpoints = [
          "https://checkip.amazonaws.com",
          "https://api.ipify.org?format=json",
          "https://ifconfig.me/ip",
          "https://ipinfo.io/ip",
        ];
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 5000);
        try {
          const detected = await Promise.any(
            endpoints.map(async (ep) => {
              const res = await fetch(ep, { signal: controller.signal });
              if (!res.ok) throw new Error("HTTP " + res.status);
              const text = (await res.text()).trim();
              if (text.startsWith("{")) {
                const parsed = JSON.parse(text);
                if (typeof parsed?.ip === "string" && parsed.ip.trim()) {
                  return parsed.ip.trim();
                }
                throw new Error("Invalid JSON");
              }
              if (/^([0-9]{1,3}\.){3}[0-9]{1,3}$|^[0-9a-fA-F:]+$/.test(text)) {
                return text;
              }
              throw new Error("Invalid IP");
            }),
          );
          controller.abort();
          setPublicIp(detected);
          setPublicIpError("");
        } finally {
          window.clearTimeout(timer);
        }
      }
    } catch {
      setPublicIp("");
      setPublicIpError("Aniqlanmadi");
    } finally {
      setIpLoading(false);
    }
  };

  // Proxy state
  const [proxyLoaded, setProxyLoaded] = useState(false);
  const [proxyEnabled, setProxyEnabled] = useState(false);
  const [proxyType, setProxyType] = useState<string>("socks5");
  const [proxyHost, setProxyHost] = useState("");
  const [proxyPort, setProxyPort] = useState("");
  const [proxySaving, setProxySaving] = useState(false);

  // File input refs
  const ringtoneFileInputRef = useRef<HTMLInputElement>(null);
  const dialToneFileInputRef = useRef<HTMLInputElement>(null);
  const themeProfileImportInputRef = useRef<HTMLInputElement>(null);

  // ICE Probing state
  const [iceProbing, setIceProbing] = useState(false);

  if (!isOpen) return null;

  const initPlatformSettings = (el: HTMLDivElement | null) => {
    if (el && !proxyLoaded && isWails) {
      setProxyLoaded(true);
      void fetchPublicIp();
      void fetchZeroTier();
      GetProxyConfig()
        .then((cfg: any) => {
          setProxyEnabled(!!cfg.enabled);
          setProxyType(cfg.type || "socks5");
          setProxyHost(cfg.host || "");
          setProxyPort(cfg.port || "");
        })
        .catch(() => { });
      GetToastPosition()
        .then((pos) => {
          const raw = (pos || "bottom-right") as
            | "top-left"
            | "top-right"
            | "bottom-left"
            | "bottom-right";
          const p =
            raw === "top-left"
              ? "bottom-left"
              : raw === "top-right"
                ? "bottom-right"
                : raw;
          setToastPositionState(p);
        })
        .catch(() => { });
    }
  };

  const content = (
    <>
      <div className={isInline ? "mobile-tab-header" : "settings-header"}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Setting2 size="22" variant="Bold" color="currentColor" />
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Settings</h3>
        </div>
        {!isInline && (
          <button
            className="settings-close"
            onClick={() => {
              onClose();
              setProxyLoaded(false);
            }}
            aria-label="Close"
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}
          >
            <CloseCircle size="20" variant="Linear" color="currentColor" />
          </button>
        )}
      </div>

      <div className="settings-tabs">
        <button
          className={`settings-tab-btn${settingsCategory === "general" ? " active" : ""}`}
          onClick={() => setSettingsCategory("general")}
          type="button"
        >
          General
        </button>
        <button
          className={`settings-tab-btn${settingsCategory === "design" ? " active" : ""}`}
          onClick={() => setSettingsCategory("design")}
          type="button"
        >
          Design
        </button>
        <button
          className={`settings-tab-btn${settingsCategory === "call" ? " active" : ""}`}
          onClick={() => setSettingsCategory("call")}
          type="button"
        >
          Call
        </button>
        <button
          className={`settings-tab-btn${settingsCategory === "security" ? " active" : ""}`}
          onClick={() => setSettingsCategory("security")}
          type="button"
        >
          Security
        </button>
        <button
          className={`settings-tab-btn${settingsCategory === "mobile" ? " active" : ""}`}
          onClick={() => setSettingsCategory("mobile")}
          type="button"
        >
          Mobile
        </button>
        {developerUnlocked && (
          <button
            className={`settings-tab-btn${settingsCategory === "developer" ? " active" : ""}`}
            onClick={() => setSettingsCategory("developer")}
            type="button"
          >
            Developer
          </button>
        )}
      </div>

      <div className="settings-section">
        {settingsCategory === "general" && (
          <>
            {/* Startup on Windows */}
            {isWails && (
              <div className="settings-row">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Monitor size="16" variant="Linear" /> Launch at startup
                </span>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={startupEnabled}
                    onChange={toggleStartup}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
            )}

            {isWails && (
              <div className="settings-row">
                <span>Start minimized to tray</span>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={launchMinimizedOnStartup}
                    onChange={() => {
                      void toggleLaunchMinimizedOnStartup();
                    }}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
            )}

            {isWails && <ActivityMonitorSection />}

            {/* Close to tray / Pin to taskbar */}
            {isWails && (
              <div className="settings-row">
                <span>Close to tray</span>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={closeToTray}
                    onChange={async () => {
                      const next = !closeToTray;
                      setCloseToTray(next);
                      localStorage.setItem("close_to_tray", String(next));
                      await SetCloseToTray(next);
                      toast.success(
                        next
                          ? "Close to tray enabled"
                          : "App will fully close",
                      );
                    }}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
            )}

            {isWails && (
              <div className="settings-row">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Notification size="16" variant="Linear" /> Notification corner
                </span>
                <select
                  value={toastPosition}
                  onChange={async (e) => {
                    const next = e.target.value as
                      | "bottom-left"
                      | "bottom-right";
                    setToastPositionState(next);
                    const ok = await SetToastPosition(next);
                    if (ok) {
                      toast.success("Notification corner saved");
                    } else {
                      toast.error("Could not save corner");
                    }
                  }}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: "1px solid var(--line)",
                    background: "var(--panel-hover)",
                    color: "var(--text)",
                    fontSize: 13,
                  }}
                >
                  <option value="bottom-left">Bottom left</option>
                  <option value="bottom-right">Bottom right</option>
                </select>
              </div>
            )}

            {/* Smooth Caret Animation */}
            <div className="settings-row">
              <span>Smooth caret animation</span>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={smoothCaret}
                  onChange={() => {
                    const next = !smoothCaret;
                    setSmoothCaret(next);
                    localStorage.setItem("smooth_caret", String(next));
                  }}
                />
                <span className="toggle-slider" />
              </label>
            </div>

            {/* Cursor Blinking */}
            <div className="settings-row">
              <span>Cursor blinking</span>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={cursorBlink}
                  onChange={() => {
                    const next = !cursorBlink;
                    setCursorBlink(next);
                    localStorage.setItem("cursor_blink", String(next));
                  }}
                />
                <span className="toggle-slider" />
              </label>
            </div>

            {/* Send Sound */}
            <div className="settings-row">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <VolumeHigh size="16" variant="Linear" /> Message send sound
              </span>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={sendSound}
                  onChange={() => {
                    const next = !sendSound;
                    setSendSound(next);
                    localStorage.setItem("send_sound", String(next));
                  }}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </>
        )}

        {settingsCategory === "call" && (
          <>
            <div
              className="settings-row"
              style={{
                alignItems: "flex-start",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <Music size="16" variant="Linear" /> Incoming call ringtone
              </span>
              <small
                style={{
                  color: "var(--text)",
                  opacity: 0.72,
                  lineHeight: 1.5,
                }}
              >
                Server ringtone: {ringtoneLabel || "Server ringtone"}
              </small>
              <small
                style={{
                  color: "var(--text)",
                  opacity: 0.72,
                  lineHeight: 1.5,
                }}
              >
                Active source:{" "}
                {ringtoneUrl === DEFAULT_RINGTONE_URL
                  ? "server default"
                  : ringtoneUrl}
              </small>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  className="settings-btn primary"
                  type="button"
                  onClick={() => {
                    void useServerRingtone();
                  }}
                  disabled={ringtoneUploading}
                >
                  Download server ringtone
                </button>
                <button
                  className="settings-btn"
                  type="button"
                  onClick={() => ringtoneFileInputRef.current?.click()}
                  disabled={ringtoneUploading}
                >
                  {ringtoneUploading
                    ? "Uploading..."
                    : "Upload own ringtone"}
                </button>
                <button
                  className="settings-btn"
                  type="button"
                  onClick={previewRingtone}
                >
                  Preview
                </button>
                <button
                  className="settings-btn danger"
                  type="button"
                  onClick={resetCustomRingtone}
                >
                  Reset
                </button>
              </div>
              <input
                ref={ringtoneFileInputRef}
                type="file"
                accept="audio/*"
                style={{ display: "none" }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  await handleRingtoneUpload(file);
                }}
              />
            </div>

            <div
              className="settings-row"
              style={{
                alignItems: "flex-start",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <CallCalling size="16" variant="Linear" /> Outgoing call tone
              </span>
              <small
                style={{
                  color: "var(--text)",
                  opacity: 0.72,
                  lineHeight: 1.5,
                }}
              >
                Active source:{" "}
                {dialToneUrl
                  ? dialToneLabel || dialToneUrl
                  : "Default dial tone"}
              </small>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  className="settings-btn"
                  type="button"
                  onClick={() => dialToneFileInputRef.current?.click()}
                  disabled={dialToneUploading}
                >
                  {dialToneUploading
                    ? "Uploading..."
                    : "Upload own outgoing tone"}
                </button>
                <button
                  className="settings-btn"
                  type="button"
                  onClick={previewDialTone}
                >
                  Preview
                </button>
                <button
                  className="settings-btn danger"
                  type="button"
                  onClick={resetCustomDialTone}
                >
                  Reset
                </button>
              </div>
              <input
                ref={dialToneFileInputRef}
                type="file"
                accept="audio/*"
                style={{ display: "none" }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  await handleDialToneUpload(file);
                }}
              />
            </div>

            {/* ── AVTO-JAVOBGICH SECTION ── */}
            <div
              className="settings-row"
              style={{
                alignItems: "flex-start",
                flexDirection: "column",
                gap: 10,
                borderTop: "1px solid rgba(255,255,255,0.08)",
                paddingTop: 16,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  width: "100%",
                }}
              >
                <div>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                    <Call size="16" variant="Linear" /> Avto-javobgich (Kutish rejimi)
                  </span>
                  <div
                    style={{
                      fontSize: 12,
                      opacity: 0.72,
                      marginTop: 2,
                      lineHeight: 1.4,
                    }}
                  >
                    Zarur ish bilan uzoqlashganingizda, kutayotgan do'stlaringizga Microsoft O'zbekcha Sardor ovozi bilan avto javob beradi
                  </div>
                </div>
                {autoAnswerConfig?.enabled && (
                  <span
                    style={{
                      fontSize: 11,
                      background: "#22c55e",
                      color: "#fff",
                      padding: "2px 8px",
                      borderRadius: 10,
                      fontWeight: 700,
                    }}
                  >
                    FAOL
                  </span>
                )}
              </div>
              <button
                className="settings-btn primary"
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAutoAnswer?.();
                }}
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <Setting2 size="15" variant="Linear" /> Avto-javobgich sozlamalarini ochish
              </button>
            </div>
          </>
        )}

        {settingsCategory === "design" && (
          <>
            {/* ── TELEGRAM-STYLE CHAT SETTINGS & THEMES ── */}
            <div
              className="settings-row"
              style={{
                alignItems: "flex-start",
                flexDirection: "column",
                gap: 14,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                }}
              >
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: "var(--text-primary, #f8fafc)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Colorfilter size="16" variant="Linear" /> Mavzular (Themes)
                </span>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>
                  Jonli ko'rinish
                </span>
              </div>

              {/* 4 Telegram Theme Cards */}
              <div className="tg-theme-cards-grid">
                {TELEGRAM_THEMES.map((theme) => {
                  const isSelected =
                    themeBackgroundColor.toLowerCase() ===
                    theme.backgroundColor.toLowerCase() &&
                    themeLayoutColor.toLowerCase() ===
                    theme.layoutColor.toLowerCase();
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      className={`tg-theme-card${isSelected ? " active" : ""}`}
                      onClick={() => {
                        setThemeBackgroundColor(theme.backgroundColor);
                        setThemeLayoutColor(theme.layoutColor);
                        setThemeTextColor(theme.textColor);
                        setThemeInputColor(theme.inputColor);
                        setThemeAccentColor(theme.accentColor);
                        toast.success(`${theme.name} mavzusi tanlandi!`);
                      }}
                    >
                      <div
                        className="tg-theme-preview-box"
                        style={{ background: theme.previewBg }}
                      >
                        <div
                          className="tg-mini-bubble tg-mini-incoming"
                          style={{ background: theme.previewIncoming }}
                        />
                        <div
                          className="tg-mini-bubble tg-mini-outgoing"
                          style={{ background: theme.previewOutgoing }}
                        />
                        <div className="tg-mini-radio" />
                      </div>
                      <span className="tg-theme-card-name">
                        {theme.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Accent Color Swatches Row */}
              <div style={{ width: "100%", marginTop: 4 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--muted)",
                    marginBottom: 8,
                  }}
                >
                  Aksent ranglari (Accent colors):
                </div>
                <div className="tg-accent-swatches-row">
                  {TELEGRAM_ACCENTS.map((color) => (
                    <button
                      key={`accent-${color}`}
                      type="button"
                      className={`tg-accent-swatch${themeAccentColor.toLowerCase() === color.toLowerCase() ? " active" : ""}`}
                      style={{ background: color }}
                      onClick={() => setThemeAccentColor(color)}
                      title={color}
                    />
                  ))}
                  <label
                    className="tg-accent-swatch"
                    style={{
                      background: themeAccentColor,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                    }}
                    title="Boshqa rang tanlash"
                  >
                    <Colorfilter size={14} variant="Linear" color="#ffffff" />
                    <input
                      type="color"
                      value={themeAccentColor}
                      onChange={(e) =>
                        setThemeAccentColor(
                          normalizeHexColor(e.target.value, "#0088cc"),
                        )
                      }
                      style={{
                        opacity: 0,
                        position: "absolute",
                        inset: 0,
                        pointerEvents: "none",
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Live Chat Example Box (Interactive Real-time Preview) */}
              <div
                className="tg-live-chat-preview"
                style={{
                  backgroundColor: themeBackgroundColor,
                  backgroundImage: chatBackgroundImage
                    ? `url(${chatBackgroundImage})`
                    : "none",
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              >
                <div
                  className="tg-preview-bubble tg-preview-incoming"
                  style={{
                    background: themeLayoutColor,
                    color: themeTextColor,
                  }}
                >
                  <span>Salom! Telegram dizayniga o'tdikmi?</span>
                  <span
                    className="tg-preview-time"
                    style={{ color: themeTextColor }}
                  >
                    17:15
                  </span>
                </div>

                <div
                  className="tg-preview-bubble tg-preview-outgoing"
                  style={{
                    background: computeDarkBubbleMine(themeAccentColor, themeLayoutColor),
                    color: themeTextColor,
                  }}
                >
                  <span>
                    Ha! Ranglar va fonlar real vaqtda jonli o'zgaryapti 🚀
                  </span>
                  <span
                    className="tg-preview-time"
                    style={{ color: "rgba(212, 212, 216, 0.75)" }}
                  >
                    17:16 ✓✓
                  </span>
                </div>
              </div>

              {/* Collapsible custom color adjustments */}
              <details style={{ width: "100%", marginTop: 4 }}>
                <summary
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: "var(--muted)",
                    cursor: "pointer",
                    userSelect: "none",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Setting2 size={14} variant="Linear" />
                  Boshqa ranglarni sozlash (Kengaytirilgan)...
                </summary>
                <div
                  style={{
                    marginTop: 10,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div className="settings-color-inline-pickers">
                    <label className="settings-color-picker-wrap">
                      <span>Panellar (Layout)</span>
                      <input
                        type="color"
                        value={themeLayoutColor}
                        onChange={(e) =>
                          setThemeLayoutColor(
                            normalizeHexColor(e.target.value, "#1e2c3a"),
                          )
                        }
                      />
                    </label>
                    <label className="settings-color-picker-wrap">
                      <span>Asosiy fon</span>
                      <input
                        type="color"
                        value={themeBackgroundColor}
                        onChange={(e) =>
                          setThemeBackgroundColor(
                            normalizeHexColor(e.target.value, "#17212b"),
                          )
                        }
                      />
                    </label>
                    <label className="settings-color-picker-wrap">
                      <span>Matn rangi</span>
                      <input
                        type="color"
                        value={themeTextColor}
                        onChange={(e) =>
                          setThemeTextColor(
                            normalizeHexColor(e.target.value, "#d4d4d8"),
                          )
                        }
                      />
                    </label>
                    <label className="settings-color-picker-wrap">
                      <span>Qidiruv/xabar maydoni</span>
                      <input
                        type="color"
                        value={themeInputColor}
                        onChange={(e) =>
                          setThemeInputColor(
                            normalizeHexColor(e.target.value, "#17212b"),
                          )
                        }
                      />
                    </label>
                  </div>
                </div>
              </details>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  className="settings-btn"
                  type="button"
                  onClick={() => {
                    setThemeAccentColor("#0e7c66");
                    setThemeLayoutColor("#1e2c3a");
                    setThemeTextColor("#d4d4d8");
                    setThemeBackgroundColor("#17212b");
                    setThemeInputColor("#17212b");
                    toast.success(
                      "Theme ranglari default holatga qaytdi",
                    );
                  }}
                >
                  Reset theme colors
                </button>
                <input
                  type="text"
                  className="theme-profile-name-input"
                  placeholder="Profile name (masalan: Night Ocean)"
                  value={themeProfileName}
                  onChange={(e) =>
                    setThemeProfileName(e.target.value.slice(0, 60))
                  }
                />
                <button
                  className="settings-btn primary"
                  type="button"
                  onClick={saveCurrentThemeProfileLocally}
                >
                  Save local
                </button>
                <button
                  className="settings-btn"
                  type="button"
                  onClick={exportThemeProfilesToFile}
                >
                  Export JSON
                </button>
                <button
                  className="settings-btn"
                  type="button"
                  onClick={() =>
                    themeProfileImportInputRef.current?.click()
                  }
                >
                  Import JSON
                </button>
                <button
                  className="settings-btn primary"
                  type="button"
                  onClick={shareCurrentThemeProfile}
                  disabled={themeProfilesSharing}
                >
                  {themeProfilesSharing
                    ? "Sharing..."
                    : "Share community"}
                </button>
              </div>

              <input
                ref={themeProfileImportInputRef}
                type="file"
                accept="application/json,.json"
                style={{ display: "none" }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  await importThemeProfilesFromFile(file);
                  e.currentTarget.value = "";
                }}
              />

              {localThemeProfiles.length > 0 && (
                <div className="theme-profile-list-wrap">
                  <span className="settings-color-label">
                    Saved local profiles ({localThemeProfiles.length})
                  </span>
                  <div className="theme-profile-list">
                    {localThemeProfiles.slice(0, 20).map((profile) => (
                      <div
                        className="theme-profile-card"
                        key={profile.id}
                      >
                        <div className="theme-profile-main">
                          <strong>{profile.name}</strong>
                          <small>
                            {new Date(profile.createdAt).toLocaleString()}
                          </small>
                          <div className="theme-profile-swatches">
                            {Object.values(profile.palette).map(
                              (color, idx) => (
                                <span
                                  key={`${profile.id}-${idx}`}
                                  style={{ background: color }}
                                />
                              ),
                            )}
                          </div>
                        </div>
                        <div className="theme-profile-actions">
                          <button
                            className="settings-btn"
                            type="button"
                            onClick={() => {
                              applyThemePalette(profile.palette);
                              toast.success(`Applied: ${profile.name}`);
                            }}
                          >
                            Apply
                          </button>
                          <button
                            className="settings-btn danger"
                            type="button"
                            onClick={() => {
                              setLocalThemeProfiles((prev) =>
                                prev.filter((p) => p.id !== profile.id),
                              );
                              toast.success("Profile o'chirildi");
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="theme-profile-list-wrap">
                <span className="settings-color-label">
                  Community profiles{" "}
                  {themeProfilesLoading
                    ? "(loading...)"
                    : `(${communityThemeProfiles.length})`}
                </span>
                <div className="theme-profile-list">
                  {communityThemeProfiles.slice(0, 30).map((profile) => (
                    <div className="theme-profile-card" key={profile.id}>
                      <div className="theme-profile-main">
                        <strong>{profile.name}</strong>
                        <small>
                          by {profile.author.displayName}
                          {profile.author.username
                            ? ` (@${profile.author.username})`
                            : ""}
                        </small>
                        <div className="theme-profile-swatches">
                          {[
                            profile.accentColor,
                            profile.layoutColor,
                            profile.textColor,
                            profile.backgroundColor,
                            profile.inputColor,
                          ].map((color, idx) => (
                            <span
                              key={`${profile.id}-c-${idx}`}
                              style={{ background: color }}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="theme-profile-actions">
                        <button
                          className="settings-btn"
                          type="button"
                          onClick={() => {
                            applyThemePalette({
                              accentColor: profile.accentColor,
                              layoutColor: profile.layoutColor,
                              textColor: profile.textColor,
                              backgroundColor: profile.backgroundColor,
                              inputColor: profile.inputColor,
                            });
                            toast.success(
                              `Applied community: ${profile.name}`,
                            );
                          }}
                        >
                          Apply
                        </button>
                      </div>
                    </div>
                  ))}
                  {!themeProfilesLoading &&
                    communityThemeProfiles.length === 0 && (
                      <small style={{ color: "var(--muted)" }}>
                        Hozircha community profile yo'q.
                      </small>
                    )}
                </div>
              </div>

              <small style={{ color: "var(--muted)", fontSize: 12 }}>
                Ranglarni local saqlash, JSON import/export va community
                share/apply qilish mumkin.
              </small>
            </div>

            <div
              className="settings-row"
              style={{
                alignItems: "flex-start",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <ImageIcon size="16" variant="Linear" /> Chat background image
              </span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <label
                  className="settings-btn primary"
                  style={{ cursor: "pointer" }}
                >
                  Choose image
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const rawDataUrl = await readFileAsDataUrl(file);
                        const optimizedDataUrl =
                          await compressImageDataUrl(rawDataUrl);
                        setChatBackgroundImage(optimizedDataUrl);
                        toast.success("Chat background updated");
                      } catch {
                        toast.error("Could not set background image");
                      } finally {
                        e.currentTarget.value = "";
                      }
                    }}
                  />
                </label>
                <button
                  className="settings-btn"
                  disabled={!chatBackgroundImage}
                  onClick={() => {
                    setChatBackgroundImage("");
                    toast.success("Chat background removed");
                  }}
                >
                  Remove image
                </button>
              </div>
              <small style={{ color: "var(--muted)", fontSize: 12 }}>
                Rasm tanlansa chat oynasi fonida ko'rinadi.
              </small>
            </div>
          </>
        )}
      </div>

      {/* App Lock */}
      {settingsCategory === "security" && (
        <div className="settings-section">
          <h4 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Lock size="16" variant="Linear" /> App Passcode
          </h4>
          {appLockEnabled ? (
            <div className="settings-row">
              <span>Passcode is set</span>
              <button
                className="settings-btn danger"
                onClick={handleRemovePasscode}
              >
                Remove
              </button>
            </div>
          ) : (
            <>
              {!showSetPasscode ? (
                <button
                  className="settings-btn primary"
                  onClick={() => setShowSetPasscode(true)}
                >
                  Set Passcode
                </button>
              ) : (
                <div className="settings-passcode-form">
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={PASSCODE_MAX_LENGTH}
                    placeholder="New passcode (min 4 digits)"
                    value={newPasscode}
                    onChange={(e) =>
                      setNewPasscode(
                        sanitizePasscodeInput(e.target.value),
                      )
                    }
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={PASSCODE_MAX_LENGTH}
                    placeholder="Confirm passcode"
                    value={confirmPasscode}
                    onChange={(e) =>
                      setConfirmPasscode(
                        sanitizePasscodeInput(e.target.value),
                      )
                    }
                  />
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      className="settings-btn primary"
                      onClick={handleSetPasscode}
                    >
                      Save
                    </button>
                    <button
                      className="settings-btn"
                      onClick={() => {
                        setShowSetPasscode(false);
                        setNewPasscode("");
                        setConfirmPasscode("");
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Auto-lock */}
          {appLockEnabled && (
            <>
              <div className="settings-row" style={{ marginTop: 12 }}>
                <span>⏱️ Auto-lock when idle</span>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={autoLockEnabled}
                    onChange={() => {
                      const next = !autoLockEnabled;
                      setAutoLockEnabled(next);
                      localStorage.setItem("auto_lock", String(next));
                    }}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
              {autoLockEnabled && (
                <div className="settings-row">
                  <span style={{ fontSize: 13, color: "var(--muted)" }}>
                    Lock after (minutes)
                  </span>
                  <select
                    value={autoLockMinutes}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setAutoLockMinutes(val);
                      localStorage.setItem(
                        "auto_lock_minutes",
                        String(val),
                      );
                    }}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--line)",
                      background: "var(--panel-hover)",
                      color: "var(--text)",
                      fontSize: 13,
                    }}
                  >
                    <option value={1}>1 min</option>
                    <option value={2}>2 min</option>
                    <option value={5}>5 min</option>
                    <option value={10}>10 min</option>
                    <option value={15}>15 min</option>
                    <option value={30}>30 min</option>
                  </select>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 2FA */}
      <div className="settings-section">
        {settingsCategory === "security" && (
          <>
            <h4 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <ShieldSecurity size="16" variant="Linear" /> Two-Factor Authentication (2FA)
            </h4>
            <div className="settings-row">
              <span>Status</span>
              {currentUser?.isTwoFAEnabled ? (
                <span className="badge-on">Enabled</span>
              ) : (
                <span className="badge-off">Disabled</span>
              )}
            </div>
            {!currentUser?.isTwoFAEnabled && (
              <>
                <button
                  className="settings-btn primary"
                  onClick={startTwoFASetup}
                >
                  Setup 2FA
                </button>
                {twoFAQrDataUrl && (
                  <img
                    src={twoFAQrDataUrl}
                    alt="2FA QR"
                    className="qr-image"
                  />
                )}
                {twoFAQrDataUrl && (
                  <div className="settings-passcode-form">
                    <input
                      type="text"
                      placeholder="Authenticator code"
                      value={twoFASetupCode}
                      onChange={(e) => setTwoFASetupCode(e.target.value)}
                    />
                    <button
                      className="settings-btn primary"
                      onClick={enableTwoFA}
                    >
                      Enable 2FA
                    </button>
                  </div>
                )}
              </>
            )}
            {currentUser?.isTwoFAEnabled && (
              <div className="settings-passcode-form">
                <input
                  type="text"
                  placeholder="Enter 2FA code"
                  value={twoFADisableCode}
                  onChange={(e) => setTwoFADisableCode(e.target.value)}
                />
                <button
                  className="settings-btn danger"
                  onClick={disableTwoFA}
                >
                  Disable 2FA
                </button>
              </div>
            )}
          </>
        )}

        {/* ── NETWORK INFO ── */}
        {settingsCategory === "general" && (
          <>
            <div
              style={{
                borderTop: "1px solid var(--border)",
                marginTop: 18,
                paddingTop: 14,
              }}
            >
              <h4 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <Global size="16" variant="Linear" /> Network
              </h4>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  marginTop: 6,
                }}
              >
                <span
                  style={{
                    fontSize: 13,
                    color: "var(--muted)",
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  Public IP:{" "}
                  {ipLoading ? (
                    <span style={{ color: "var(--muted)", fontStyle: "italic" }}>
                      Tekshirilmoqda...
                    </span>
                  ) : publicIp ? (
                    <strong
                      style={{
                        color: "var(--text)",
                        fontFamily: "monospace",
                      }}
                    >
                      {publicIp}
                    </strong>
                  ) : publicIpError ? (
                    <span
                      title={publicIpError}
                      style={{ color: "#f59e0b", fontWeight: 500 }}
                    >
                      Aniqlanmadi
                    </span>
                  ) : (
                    <strong style={{ color: "var(--text)" }}>—</strong>
                  )}
                </span>
                <button
                  className="settings-btn primary"
                  onClick={() => {
                    void fetchPublicIp();
                    void fetchZeroTier();
                  }}
                  disabled={ipLoading || ztLoading}
                  title="Qayta tekshirish"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    minWidth: 36,
                    padding: "4px 10px",
                  }}
                >
                  {ipLoading || ztLoading ? "..." : <Refresh size="14" variant="Linear" />}
                </button>
              </div>

              {/* ZeroTier in Network settings */}
              <div
                style={{
                  marginTop: 12,
                  padding: "10px 12px",
                  background: "var(--bg-card, rgba(255,255,255,0.03))",
                  borderRadius: 10,
                  border: "1px solid var(--border, rgba(255,255,255,0.06))",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 8,
                  }}
                >
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: "var(--text)",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Global size="15" variant="Linear" /> ZeroTier IP(lar)
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      color:
                        zerotierNetworks.length > 0
                          ? "var(--success, #22c55e)"
                          : "var(--muted)",
                    }}
                  >
                    {zerotierNetworks.length > 0
                      ? `${zerotierNetworks.length} ta tarmoq ulangan`
                      : "Ulanmagan"}
                  </span>
                </div>
                {zerotierNetworks.length > 0 ? (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    {zerotierNetworks.map((net) => (
                      <div
                        key={net.id || net.ip}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          background: "rgba(0,0,0,0.18)",
                          padding: "6px 10px",
                          borderRadius: 8,
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            minWidth: 0,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              color: "#38bdf8",
                            }}
                          >
                            {net.name || "ZeroTier"}{" "}
                            <small
                              style={{ opacity: 0.6, fontWeight: 400 }}
                            >
                              ({net.id})
                            </small>
                          </span>
                          <code
                            style={{
                              fontSize: 13,
                              color: "var(--text)",
                              fontFamily: "monospace",
                            }}
                          >
                            {net.ip || "IP kutilmoqda..."}
                          </code>
                        </div>
                        {net.ip && (
                          <button
                            type="button"
                            className="settings-btn"
                            onClick={() => {
                              navigator.clipboard.writeText(net.ip);
                              toast.success(`${net.ip} nusxalandi!`);
                            }}
                            title="IP nusxalash"
                            style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "3px 8px", fontSize: 12 }}
                          >
                            <Copy size="13" variant="Linear" /> Nusxa
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <span
                    style={{
                      fontSize: 12,
                      color: "var(--muted)",
                      fontStyle: "italic",
                    }}
                  >
                    Hozirda faol ZeroTier tarmog'i topilmadi.
                  </span>
                )}
              </div>
            </div>

            {/* ── PROXY SETTINGS ── */}
            {isWails && (
              <div
                style={{
                  borderTop: "1px solid var(--border)",
                  marginTop: 18,
                  paddingTop: 14,
                }}
              >
                <h4 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Shield size="16" variant="Linear" /> Proxy
                </h4>
                <div className="settings-row">
                  <span>Enable Proxy</span>
                  <label className="toggle-switch">
                    <input
                      type="checkbox"
                      checked={proxyEnabled}
                      onChange={() => setProxyEnabled(!proxyEnabled)}
                    />
                    <span className="toggle-slider" />
                  </label>
                </div>
                {proxyEnabled && (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      marginTop: 8,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 13,
                          color: "var(--muted)",
                          minWidth: 50,
                        }}
                      >
                        Type:
                      </span>
                      <select
                        value={proxyType}
                        onChange={(e) => setProxyType(e.target.value)}
                        style={{
                          padding: "4px 8px",
                          borderRadius: 6,
                          background: "var(--surface-2)",
                          color: "var(--text)",
                          border: "1px solid var(--border)",
                        }}
                      >
                        <option value="socks5">SOCKS5</option>
                        <option value="http">HTTP</option>
                        <option value="https">HTTPS</option>
                      </select>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 13,
                          color: "var(--muted)",
                          minWidth: 50,
                        }}
                      >
                        Host:
                      </span>
                      <input
                        type="text"
                        placeholder="127.0.0.1 or proxy.example.com"
                        value={proxyHost}
                        onChange={(e) => setProxyHost(e.target.value)}
                        style={{
                          flex: 1,
                          padding: "4px 8px",
                          borderRadius: 6,
                          background: "var(--surface-2)",
                          color: "var(--text)",
                          border: "1px solid var(--border)",
                        }}
                      />
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 13,
                          color: "var(--muted)",
                          minWidth: 50,
                        }}
                      >
                        Port:
                      </span>
                      <input
                        type="text"
                        placeholder="1080"
                        value={proxyPort}
                        onChange={(e) =>
                          setProxyPort(
                            e.target.value.replace(/\D/g, "").slice(0, 5),
                          )
                        }
                        style={{
                          width: 80,
                          padding: "4px 8px",
                          borderRadius: 6,
                          background: "var(--surface-2)",
                          color: "var(--text)",
                          border: "1px solid var(--border)",
                        }}
                      />
                    </div>
                    <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                      <button
                        className="settings-btn primary"
                        disabled={proxySaving || !proxyHost.trim()}
                        onClick={async () => {
                          setProxySaving(true);
                          try {
                            await SaveProxyConfig({
                              enabled: proxyEnabled,
                              type: proxyType,
                              host: proxyHost.trim(),
                              port: proxyPort.trim(),
                            });
                            toast.success(
                              "Proxy saved. Restart app to apply.",
                            );
                          } catch {
                            toast.error("Failed to save proxy config");
                          } finally {
                            setProxySaving(false);
                          }
                        }}
                      >
                        {proxySaving ? "Saving..." : "Save Proxy"}
                      </button>
                      <button
                        className="settings-btn"
                        disabled={proxySaving}
                        onClick={async () => {
                          setProxySaving(true);
                          try {
                            await SaveProxyConfig({
                              enabled: proxyEnabled,
                              type: proxyType,
                              host: proxyHost.trim(),
                              port: proxyPort.trim(),
                            });
                            toast.success(
                              "Proxy config saved! Restarting app...",
                            );
                            setTimeout(async () => {
                              try {
                                await (window as any).go?.main?.App?.RestartApp?.();
                              } catch { }
                            }, 600);
                          } catch {
                            toast.error("Failed to save proxy config");
                          } finally {
                            setProxySaving(false);
                          }
                        }}
                      >
                        Save & Restart App
                      </button>
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        color: "var(--muted)",
                        opacity: 0.7,
                      }}
                    >
                      Proxy applies after app restart
                    </span>
                  </div>
                )}
                {!proxyEnabled && proxyHost && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button
                      className="settings-btn"
                      onClick={async () => {
                        setProxyHost("");
                        setProxyPort("");
                        await SaveProxyConfig({
                          enabled: false,
                          type: "socks5",
                          host: "",
                          port: "",
                        });
                        toast.success(
                          "Proxy cleared. Restart app to apply.",
                        );
                      }}
                    >
                      Clear Proxy
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ── UPDATE SECTION ── */}
            <div
              style={{
                borderTop: "1px solid var(--border)",
                marginTop: 18,
                paddingTop: 14,
              }}
            >
              <h4 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <RefreshCircle size="16" variant="Linear" /> Update
              </h4>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginTop: 6,
                }}
              >
                <span style={{ fontSize: 13, color: "var(--muted)" }}>
                  Current version:{" "}
                  <strong style={{ color: "var(--text)" }}>
                    v{appVersion}
                  </strong>
                </span>
                <button
                  className="settings-btn primary"
                  onClick={async () => {
                    try {
                      const result: any = await CheckForUpdate();
                      void loadUpdateHistory();
                      if (result.available) {
                        setUpdateAvailable({
                          newVersion: result.newVersion,
                          notes: result.notes || "",
                        });
                        onClose();
                      } else {
                        toast.success("You are on the latest version!");
                      }
                    } catch {
                      toast.error("Could not check for updates");
                    }
                  }}
                >
                  Check for updates
                </button>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginTop: 10,
                }}
              >
                <label
                  style={{
                    fontSize: 13,
                    color: "var(--muted)",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={autoUpdateEnabled}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setAutoUpdateEnabled(val);
                      localStorage.setItem(
                        "auto_update",
                        val ? "true" : "false",
                      );
                    }}
                  />
                  Auto-check for updates
                </label>
              </div>
              <div style={{ marginTop: 8 }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={silentAutoUpdateEnabled}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setSilentAutoUpdateEnabled?.(val);
                      localStorage.setItem(
                        "silent_auto_update",
                        val ? "true" : "false",
                      );
                    }}
                  />
                  Fonda (trayda yoki bo'sh vaqtda) avtomatik yangilash
                </label>
                <small
                  style={{
                    color: "var(--muted, #94a3b8)",
                    marginLeft: 24,
                    display: "block",
                    marginTop: 2,
                    fontSize: 11,
                  }}
                >
                  Dastur trayda turganda yoki foydalanilmayotganda yangilanishni fonda avtomatik o'rnatadi.
                </small>
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  marginTop: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <select
                    value={selectedUpdateVersion}
                    onChange={(e) =>
                      setSelectedUpdateVersion(e.target.value)
                    }
                    disabled={
                      isLoadingUpdateHistory ||
                      updateHistory.length === 0 ||
                      isUpdating
                    }
                    style={{ minWidth: 260, flex: "1 1 260px" }}
                  >
                    {updateHistory.length === 0 && (
                      <option value="">No stored versions yet</option>
                    )}
                    {updateHistory.map((item) => (
                      <option key={item.version} value={item.version}>
                        {item.version}
                        {item.isLatest ? " (latest)" : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    className="settings-btn primary"
                    onClick={() => {
                      if (!selectedUpdateVersion) {
                        return;
                      }
                      void handleUpdateInstall(
                        selectedUpdateVersion,
                        true,
                      );
                    }}
                    disabled={!selectedUpdateVersion || isUpdating}
                  >
                    Install selected version
                  </button>
                </div>
                <span
                  style={{
                    fontSize: 11,
                    color: "var(--muted)",
                    opacity: 0.8,
                  }}
                >
                  Choose a stored AWS build to rollback or repair.
                </span>
                {selectedUpdateHistoryItem ? (
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>
                    {selectedUpdateHistoryItem.notes ||
                      `Stored build ${selectedUpdateHistoryItem.version} is ready.`}
                  </span>
                ) : !isLoadingUpdateHistory ? (
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>
                    No stored builds found yet.
                  </span>
                ) : null}
              </div>
            </div>
          </>
        )}

        {/* ── MOBILE APP SECTION ── */}
        {settingsCategory === "mobile" && (
          <div style={{ padding: "6px 0", display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ textAlign: "center" }}>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 46,
                  height: 46,
                  borderRadius: "50%",
                  background: "rgba(14, 124, 102, 0.15)",
                  color: "var(--accent)",
                  marginBottom: 8,
                }}
              >
                <Mobile size={26} color="currentColor" variant="Bold" />
              </div>
              <h3 style={{ margin: "0 0 6px 0", fontSize: 17, fontWeight: 700 }}>Chat Mobile (Android)</h3>
              <p style={{ margin: 0, fontSize: 12.5, color: "var(--muted)", maxWidth: 360, marginInline: "auto" }}>
                Kamerangiz orqali QR kodni skanerlang yoki APK faylni to'g'ridan-to'g'ri yuklab oling.
              </p>
            </div>

            {/* QR Card */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: 18,
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid var(--border)",
                borderRadius: 16,
                margin: "0 auto",
                maxWidth: 320,
                width: "100%",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  background: "#ffffff",
                  padding: 12,
                  borderRadius: 12,
                  boxShadow: "0 6px 20px rgba(0, 0, 0, 0.25)",
                  display: "inline-block",
                  marginBottom: 12,
                }}
              >
                {mobileQrUrl ? (
                  <img
                    src={mobileQrUrl}
                    alt="Android Download QR Code"
                    style={{ width: 180, height: 180, display: "block" }}
                  />
                ) : (
                  <div
                    style={{
                      width: 180,
                      height: 180,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#333",
                      fontSize: 12,
                    }}
                  >
                    QR kod tayyorlanmoqda...
                  </div>
                )}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 11.5,
                  color: "var(--muted)",
                  marginBottom: 14,
                }}
              >
                <ScanBarcode size={15} color="currentColor" />
                <span>Kamerangizni QR kodga qarating</span>
              </div>

              {/* Action buttons */}
              <div style={{ display: "flex", gap: 8, width: "100%" }}>
                <button
                  type="button"
                  style={{
                    flex: 1,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    padding: "8px 12px",
                    borderRadius: 8,
                    fontSize: 12.5,
                    fontWeight: 600,
                    background: "var(--accent)",
                    color: "#ffffff",
                    border: "none",
                    cursor: "pointer",
                    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.2)",
                  }}
                  onClick={() => {
                    BrowserOpenURL(mobileApkUrl);
                  }}
                >
                  <Android size={16} color="#ffffff" variant="Bold" />
                  <span>APK Yuklab olish</span>
                </button>

                <button
                  type="button"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    padding: "8px 12px",
                    borderRadius: 8,
                    fontSize: 12.5,
                    fontWeight: 500,
                    background: "rgba(255, 255, 255, 0.08)",
                    color: "var(--text)",
                    border: "1px solid var(--border)",
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    navigator.clipboard.writeText(mobileApkUrl);
                    toast.success("Yuklab olish havolasi nusxalandi!");
                  }}
                  title="Havolani nusxalash"
                >
                  <Copy size={16} color="currentColor" />
                  <span>Nusxalash</span>
                </button>
              </div>
            </div>

            {/* Instructions */}
            <div
              style={{
                background: "rgba(255, 255, 255, 0.02)",
                border: "1px solid var(--border)",
                borderRadius: 12,
                padding: "12px 16px",
                fontSize: 12,
                color: "var(--muted)",
              }}
            >
              <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600, color: "var(--text)", marginBottom: 6 }}>
                <Mobile size="16" variant="Linear" /> O'rnatish yo'riqnomasi
              </div>
              <ol style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>
                <li>Telefoningiz kamerasi orqali yuqoridagi QR kodni skanerlang;</li>
                <li>Yuklab olingan <b>ChatMobile.apk</b> faylni oching;</li>
                <li>"Noma'lum manbalardan o'rnatish" (Allow from this source) ni tasdiqlang;</li>
                <li>O'rnatilgach ilovani oching va o'z hisobingizga kiring.</li>
              </ol>
            </div>
          </div>
        )}

        {/* ── DEBUG SECTION ── */}
        {settingsCategory === "developer" && developerUnlocked && (
          <div
            style={{
              borderTop: "1px solid var(--border)",
              marginTop: 18,
              paddingTop: 14,
            }}
          >
            <h4 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Code size="16" variant="Linear" /> Debug
            </h4>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginTop: 6,
                flexWrap: "wrap",
              }}
            >
              <button
                className="settings-btn primary"
                onClick={async () => {
                  try {
                    const ok = await OpenDevTools();
                    if (!ok)
                      toast(
                        "DevTools faqat debug-build da mavjud (F12 / Ctrl+Shift+I).",
                      );
                  } catch {
                    toast.error("DevTools ochib bo'lmadi.");
                  }
                }}
              >
                Open DevTools
              </button>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>
                Yoki: F12 / Ctrl+Shift+I / o'ng-klik → Inspect
              </span>
            </div>
            <div style={{ marginTop: 12 }}>
              <button
                className="settings-btn"
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                onClick={async () => {
                  const ok = await runLoopbackCallTest();
                  if (ok)
                    toast.success(
                      "Loopback test ishladi — siz o'z ovozingizni eshitishingiz kerak. Console'da [Loopback] log'larni tekshiring.",
                    );
                  else
                    toast.error(
                      "Loopback test muvaffaqiyatsiz. Console'ni tekshiring.",
                    );
                }}
              >
                <Play size="14" variant="Linear" /> Run Loopback Call Test (E2E)
              </button>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--muted)",
                  marginTop: 6,
                }}
              >
                Mic → RNNoise → RTCPeerConnection → audio element. 5
                soniya o'zingizni eshitsangiz audio-pipeline OK.
              </div>
            </div>

            {/* ── ICE PROBE ── */}
            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: "1px dashed var(--border)",
              }}
            >
              {/* P2P toggle */}
              <div
                style={{
                  marginBottom: 10,
                  padding: 10,
                  background: "var(--surface-2)",
                  borderRadius: 6,
                }}
              >
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: "pointer",
                    fontSize: 13,
                  }}
                >
                  <input
                    type="checkbox"
                    defaultChecked={(() => {
                      try {
                        return (
                          localStorage.getItem("webrtc_force_relay") !==
                          "true"
                        );
                      } catch {
                        return true;
                      }
                    })()}
                    onChange={(e) => {
                      const preferP2P = e.target.checked;
                      try {
                        localStorage.setItem(
                          "webrtc_force_relay",
                          preferP2P ? "false" : "true",
                        );
                        toast.success(
                          preferP2P
                            ? "P2P afzal: keyingi callda direct ulanish sinaladi (past ms)"
                            : "TURN-only: barcha calllar relay orqali (ishonchli, yuqori ms)",
                        );
                      } catch { }
                    }}
                  />
                  <span>
                    <strong>Prefer P2P (lower latency)</strong>
                  </span>
                </label>
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--muted)",
                    marginTop: 4,
                    marginLeft: 24,
                  }}
                >
                  Yoqilgan: ICE avval direct (host/srflx) sinaydi →
                  ishlasa 30-100ms, ishlamasa avtomatik TURN'ga o'tadi.
                  <br />
                  O'chirilgan: faqat TURN (relay) — ishonchli lekin
                  150-300ms.
                </div>
              </div>

              <button
                className="settings-btn"
                disabled={iceProbing}
                onClick={async () => {
                  setIceProbing(true);
                  try {
                    const res = await probeAllIceServers();
                    setIceProbeResults(res);
                    localStorage.setItem(
                      "ice_probe_at",
                      String(Date.now()),
                    );
                    const okCount = res.filter((r) => r.ok).length;
                    if (okCount === 0)
                      toast.error("Hech qaysi server ishlamadi!");
                    else
                      toast.success(
                        `${okCount}/${res.length} ICE server ishlaydi`,
                      );
                  } finally {
                    setIceProbing(false);
                  }
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <RefreshCircle size={14} variant="Linear" />
                  {iceProbing
                    ? "Probing..."
                    : "Run ICE Probe (test STUN/TURN)"}
                </span>
              </button>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--muted)",
                  marginTop: 6,
                }}
              >
                Har bir STUN/TURN serverni alohida sinaydi. Ishlaydiganlar
                call paytida birinchi ishlatiladi.
              </div>
              {iceProbeResults.length > 0 && (
                <div
                  style={{
                    marginTop: 10,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                    fontFamily: "monospace",
                    fontSize: 11,
                  }}
                >
                  {iceProbeResults.map((r) => (
                    <div
                      key={r.url}
                      style={{
                        padding: "4px 8px",
                        borderRadius: 4,
                        background: r.ok
                          ? "rgba(76,175,80,0.12)"
                          : "rgba(244,67,54,0.12)",
                        color: r.ok ? "#4caf50" : "#f44336",
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        {r.ok ? (
                          <TickCircle size="14" variant="Bold" color="#4caf50" />
                        ) : (
                          <CloseCircle size="14" variant="Bold" color="#f44336" />
                        )}
                        <span>{r.url}</span>
                      </span>
                      <span style={{ flexShrink: 0 }}>
                        [{r.candidateTypes.join(",") || "none"}] {r.rttMs}
                        ms
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="settings-developer-unlock-row">
          <button
            className="settings-btn"
            type="button"
            onClick={handleDeveloperTap}
          >
            {developerUnlocked
              ? "I am developer"
              : `I am developer (${developerTapCount}/3)`}
          </button>
        </div>
      </div>
    </>
  );

  if (isInline) {
    return (
      <div
        className="mobile-standalone-tab-view mobile-settings-view"
        ref={initPlatformSettings}
      >
        {content}
      </div>
    );
  }

  return (
    <div
      className="lightbox-overlay"
      onClick={() => {
        onClose();
        setProxyLoaded(false);
      }}
    >
      <div
        className="settings-dialog"
        onClick={(e) => e.stopPropagation()}
        ref={initPlatformSettings}
      >
        {content}
      </div>
    </div>
  );
}
