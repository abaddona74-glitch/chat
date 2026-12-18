import React, { useState, useRef, useCallback, useEffect } from "react";
import toast from "react-hot-toast";
import QRCode from "qrcode";
import {
  Android,
  Call,
  CloseCircle,
  Code,
  Colorfilter,
  Global,
  Mobile,
  Play,
  Refresh,
  RefreshCircle,
  Setting2,
  ShieldSecurity,
  TickCircle,
} from "iconsax-react";
import { api, API_URL } from "../../lib/api";
import { DEFAULT_RINGTONE_URL, getRingtoneVolume, setRingtoneVolume } from "../../lib/callSounds";
import { RangeBar } from "../media/MediaControls";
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
import { Group, Row, SwitchRow } from "./SettingsParts";

type SettingsTab =
  | "general"
  | "design"
  | "call"
  | "security"
  | "network"
  | "updates"
  | "mobile"
  | "developer";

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
  const [settingsCategory, setSettingsCategory] = useState<SettingsTab>(() => props.initialCategory || "general");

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
    if (developerTapCount + 1 < 3) {
      setDeveloperTapCount(developerTapCount + 1);
      return;
    }
    setDeveloperTapCount(0);
    setDeveloperUnlocked(true);
    localStorage.setItem("dev_unlocked", "true");
    setSettingsCategory("developer");
    toast.success(
      "Developer mode faollashdi! Endi istalgan joyda Alt+Shift+D yoki Ctrl+Shift+D bosib element tanlashingiz mumkin.",
      { duration: 5000 },
    );
  }, [developerUnlocked, developerTapCount]);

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
  const [ringVolume, setRingVolume] = useState(getRingtoneVolume);
  const dialToneFileInputRef = useRef<HTMLInputElement>(null);
  const themeProfileImportInputRef = useRef<HTMLInputElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);

  // ICE Probing state
  const [iceProbing, setIceProbing] = useState(false);
  const [preferP2P, setPreferP2P] = useState(
    () => localStorage.getItem("webrtc_force_relay") !== "true",
  );

  useEffect(() => {
    if (!isOpen || isInline) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onClose();
      setProxyLoaded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, isInline, onClose]);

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

  const closeWindow = () => {
    onClose();
    setProxyLoaded(false);
  };

  const saveProxy = async (message: string) => {
    setProxySaving(true);
    try {
      await SaveProxyConfig({
        enabled: proxyEnabled,
        type: proxyType,
        host: proxyHost.trim(),
        port: proxyPort.trim(),
      });
      toast.success(message);
      return true;
    } catch {
      toast.error("Failed to save proxy config");
      return false;
    } finally {
      setProxySaving(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: typeof Setting2 }[] = [
    { id: "general", label: "General", icon: Setting2 },
    { id: "design", label: "Design", icon: Colorfilter },
    { id: "call", label: "Calls", icon: Call },
    { id: "security", label: "Security", icon: ShieldSecurity },
    { id: "network", label: "Network", icon: Global },
    { id: "updates", label: "Updates", icon: RefreshCircle },
    { id: "mobile", label: "Mobile app", icon: Mobile },
  ];
  if (developerUnlocked) tabs.push({ id: "developer", label: "Developer", icon: Code });
  const activeTab = tabs.find((t) => t.id === settingsCategory) ?? tabs[0];

  const colorPickers: [string, string, (val: string) => void, string][] = [
    ["Panellar", themeLayoutColor, setThemeLayoutColor, "#1e2c3a"],
    ["Asosiy fon", themeBackgroundColor, setThemeBackgroundColor, "#17212b"],
    ["Matn", themeTextColor, setThemeTextColor, "#d4d4d8"],
    ["Qidiruv va xabar maydoni", themeInputColor, setThemeInputColor, "#17212b"],
  ];

  const general = (
    <>
      {isWails && (
        <Group title="Startup">
          <SwitchRow
            label="Launch at startup"
            checked={startupEnabled}
            onChange={() => void toggleStartup()}
          />
          <SwitchRow
            label="Start minimized to tray"
            checked={launchMinimizedOnStartup}
            onChange={() => void toggleLaunchMinimizedOnStartup()}
          />
          <SwitchRow
            label="Close to tray"
            hint="Closing the window keeps the app running"
            checked={closeToTray}
            onChange={async () => {
              const next = !closeToTray;
              setCloseToTray(next);
              localStorage.setItem("close_to_tray", String(next));
              await SetCloseToTray(next);
              toast.success(next ? "Close to tray enabled" : "App will fully close");
            }}
          />
        </Group>
      )}

      <Group title="Messages">
        <SwitchRow
          label="Message send sound"
          checked={sendSound}
          onChange={() => {
            setSendSound(!sendSound);
            localStorage.setItem("send_sound", String(!sendSound));
          }}
        />
        <SwitchRow
          label="Smooth caret animation"
          checked={smoothCaret}
          onChange={() => {
            setSmoothCaret(!smoothCaret);
            localStorage.setItem("smooth_caret", String(!smoothCaret));
          }}
        />
        <SwitchRow
          label="Cursor blinking"
          checked={cursorBlink}
          onChange={() => {
            setCursorBlink(!cursorBlink);
            localStorage.setItem("cursor_blink", String(!cursorBlink));
          }}
        />
        {isWails && (
          <Row label="Notification corner">
            <select
              aria-label="Notification corner"
              value={toastPosition}
              onChange={async (e) => {
                const next = e.target.value as "bottom-left" | "bottom-right";
                setToastPositionState(next);
                const ok = await SetToastPosition(next);
                if (ok) toast.success("Notification corner saved");
                else toast.error("Could not save corner");
              }}
            >
              <option value="bottom-left">Bottom left</option>
              <option value="bottom-right">Bottom right</option>
            </select>
          </Row>
        )}
      </Group>

      {isWails && <ActivityMonitorSection />}
    </>
  );

  const calls = (
    <>
      <Group title="Avto-javobgich">
        <Row
          label={autoAnswerConfig?.enabled ? "Yoqilgan" : "O'chirilgan"}
          hint="Siz band bo'lganda qo'ng'iroqqa o'zi javob beradi"
        >
          <button
            type="button"
            className="st-btn"
            onClick={() => {
              closeWindow();
              onOpenAutoAnswer?.();
            }}
          >
            Sozlash
          </button>
        </Row>
      </Group>

      <Group title="Incoming call ringtone">
        <Row
          label={ringtoneUrl === DEFAULT_RINGTONE_URL ? "Default ringtone" : ringtoneLabel || "Own ringtone"}
        >
          <button type="button" className="st-btn" onClick={previewRingtone}>
            <Play size={15} variant="Linear" color="currentColor" /> Preview
          </button>
        </Row>
        <Row label="Volume">
          <RangeBar
            className="st-volume"
            label="Ringtone volume"
            value={ringVolume}
            onChange={(v) => {
              setRingVolume(v);
              setRingtoneVolume(v);
            }}
          />
          <span className="st-volume-value">{Math.round(ringVolume * 100)}%</span>
        </Row>
        <div className="st-actions">
          <button
            type="button"
            className="st-btn"
            disabled={ringtoneUploading}
            onClick={() => ringtoneFileInputRef.current?.click()}
          >
            {ringtoneUploading ? "Uploading..." : "Upload own"}
          </button>
          <button
            type="button"
            className="st-btn"
            disabled={ringtoneUploading}
            onClick={() => void useServerRingtone()}
          >
            Use server ringtone
          </button>
          <button type="button" className="st-btn quiet" onClick={resetCustomRingtone}>
            Reset
          </button>
        </div>
      </Group>
      <input
        ref={ringtoneFileInputRef}
        type="file"
        accept="audio/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) await handleRingtoneUpload(file);
        }}
      />

      <Group title="Outgoing call tone">
        <Row label={dialToneUrl ? dialToneLabel || "Own tone" : "Default dial tone"}>
          <button type="button" className="st-btn" onClick={previewDialTone}>
            <Play size={15} variant="Linear" color="currentColor" /> Preview
          </button>
        </Row>
        <div className="st-actions">
          <button
            type="button"
            className="st-btn"
            disabled={dialToneUploading}
            onClick={() => dialToneFileInputRef.current?.click()}
          >
            {dialToneUploading ? "Uploading..." : "Upload own"}
          </button>
          <button type="button" className="st-btn quiet" onClick={resetCustomDialTone}>
            Reset
          </button>
        </div>
      </Group>
      <input
        ref={dialToneFileInputRef}
        type="file"
        accept="audio/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) await handleDialToneUpload(file);
        }}
      />
    </>
  );

  const design = (
    <>
      <div
        className="tg-live-chat-preview"
        style={{
          backgroundColor: themeBackgroundColor,
          backgroundImage: chatBackgroundImage ? `url(${chatBackgroundImage})` : "none",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div
          className="tg-preview-bubble tg-preview-outgoing"
          style={{
            background: computeDarkBubbleMine(themeAccentColor, themeLayoutColor),
            color: themeTextColor,
          }}
        >
          Bugun soat 8 da kiramizmi?
          <span className="tg-preview-time">17:15</span>
        </div>
        <div
          className="tg-preview-bubble tg-preview-incoming"
          style={{ background: themeLayoutColor, color: themeTextColor }}
        >
          Ha, kelishdik
          <span className="tg-preview-time">17:16</span>
        </div>
      </div>

      <Group title="Mavzu">
        <div className="st-pad">
          <div className="tg-theme-cards-grid">
            {TELEGRAM_THEMES.map((theme) => {
              const isSelected =
                themeBackgroundColor.toLowerCase() === theme.backgroundColor.toLowerCase() &&
                themeLayoutColor.toLowerCase() === theme.layoutColor.toLowerCase();
              return (
                <button
                  key={theme.id}
                  type="button"
                  className={`tg-theme-card${isSelected ? " active" : ""}`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setThemeBackgroundColor(theme.backgroundColor);
                    setThemeLayoutColor(theme.layoutColor);
                    setThemeTextColor(theme.textColor);
                    setThemeInputColor(theme.inputColor);
                    setThemeAccentColor(theme.accentColor);
                  }}
                >
                  <span className="tg-theme-preview-box" style={{ background: theme.previewBg }}>
                    <span
                      className="tg-mini-bubble tg-mini-outgoing"
                      style={{ background: theme.previewOutgoing }}
                    />
                    <span
                      className="tg-mini-bubble tg-mini-incoming"
                      style={{ background: theme.previewIncoming }}
                    />
                  </span>
                  <span className="tg-theme-card-name">{theme.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Group>

      <Group title="Ranglar">
        <div className="st-pad tg-accent-swatches-row">
          {TELEGRAM_ACCENTS.map((color) => (
            <button
              key={color}
              type="button"
              className={`tg-accent-swatch${themeAccentColor.toLowerCase() === color ? " active" : ""}`}
              style={{ background: color }}
              onClick={() => setThemeAccentColor(color)}
              aria-label={`Accent ${color}`}
              title={color}
            />
          ))}
        </div>
        <Row label="Boshqa aksent rang">
          <input
            type="color"
            aria-label="Aksent rang"
            value={themeAccentColor}
            onChange={(e) => setThemeAccentColor(normalizeHexColor(e.target.value, "#0088cc"))}
          />
        </Row>
        {colorPickers.map(([label, value, set, fallback]) => (
          <Row key={label} label={label}>
            <input
              type="color"
              aria-label={label}
              value={value}
              onChange={(e) => set(normalizeHexColor(e.target.value, fallback))}
            />
          </Row>
        ))}
        <div className="st-actions">
          <button
            type="button"
            className="st-btn quiet"
            onClick={() => {
              setThemeAccentColor("#0e7c66");
              setThemeLayoutColor("#1e2c3a");
              setThemeTextColor("#d4d4d8");
              setThemeBackgroundColor("#17212b");
              setThemeInputColor("#17212b");
              toast.success("Theme ranglari default holatga qaytdi");
            }}
          >
            Reset theme colors
          </button>
        </div>
      </Group>

      <Group title="Chat background">
        <Row label={chatBackgroundImage ? "Own image" : "No image"}>
          {chatBackgroundImage && (
            <button
              type="button"
              className="st-btn quiet"
              onClick={() => {
                setChatBackgroundImage("");
                toast.success("Chat background removed");
              }}
            >
              Remove
            </button>
          )}
          <button
            type="button"
            className="st-btn"
            onClick={() => backgroundInputRef.current?.click()}
          >
            Choose image
          </button>
        </Row>
      </Group>
      <input
        ref={backgroundInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            setChatBackgroundImage(await compressImageDataUrl(await readFileAsDataUrl(file)));
            toast.success("Chat background updated");
          } catch {
            toast.error("Could not set background image");
          }
        }}
      />

      <Group title="Saved themes">
        <div className="st-actions">
          <input
            type="text"
            placeholder="Nomi, masalan Night Ocean"
            aria-label="Theme name"
            value={themeProfileName}
            onChange={(e) => setThemeProfileName(e.target.value.slice(0, 60))}
          />
          <button
            type="button"
            className="st-btn primary"
            onClick={saveCurrentThemeProfileLocally}
          >
            Save
          </button>
          <button
            type="button"
            className="st-btn"
            onClick={() => void shareCurrentThemeProfile()}
            disabled={themeProfilesSharing}
          >
            {themeProfilesSharing ? "Sharing..." : "Share with everyone"}
          </button>
        </div>
        {localThemeProfiles.slice(0, 20).map((profile) => (
          <Row
            key={profile.id}
            label={profile.name}
            hint={<Swatches colors={Object.values(profile.palette)} />}
          >
            <button
              type="button"
              className="st-btn quiet"
              onClick={() => {
                setLocalThemeProfiles((prev) => prev.filter((p) => p.id !== profile.id));
                toast.success("Profile o'chirildi");
              }}
            >
              Delete
            </button>
            <button
              type="button"
              className="st-btn"
              onClick={() => {
                applyThemePalette(profile.palette);
                toast.success(`Applied: ${profile.name}`);
              }}
            >
              Apply
            </button>
          </Row>
        ))}
        <div className="st-actions">
          <button type="button" className="st-btn quiet" onClick={exportThemeProfilesToFile}>
            Export JSON
          </button>
          <button
            type="button"
            className="st-btn quiet"
            onClick={() => themeProfileImportInputRef.current?.click()}
          >
            Import JSON
          </button>
        </div>
      </Group>
      <input
        ref={themeProfileImportInputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          if (!file) return;
          await importThemeProfilesFromFile(file);
          input.value = "";
        }}
      />

      <Group title="Community themes">
        {communityThemeProfiles.slice(0, 30).map((profile) => {
          const palette = {
            accentColor: profile.accentColor,
            layoutColor: profile.layoutColor,
            textColor: profile.textColor,
            backgroundColor: profile.backgroundColor,
            inputColor: profile.inputColor,
          };
          return (
            <Row
              key={profile.id}
              label={profile.name}
              hint={
                <>
                  {profile.author.displayName}
                  <Swatches colors={Object.values(palette)} />
                </>
              }
            >
              <button
                type="button"
                className="st-btn"
                onClick={() => {
                  applyThemePalette(palette);
                  toast.success(`Applied community: ${profile.name}`);
                }}
              >
                Apply
              </button>
            </Row>
          );
        })}
        {communityThemeProfiles.length === 0 && (
          <Row
            label={
              <span className="st-muted">
                {themeProfilesLoading ? "Loading..." : "Hozircha hech kim mavzu ulashmagan"}
              </span>
            }
          />
        )}
      </Group>
    </>
  );

  const security = (
    <>
      <Group title="App passcode">
        {appLockEnabled ? (
          <>
            <Row label="Passcode is set">
              <button type="button" className="st-btn danger" onClick={handleRemovePasscode}>
                Remove
              </button>
            </Row>
            <SwitchRow
              label="Auto-lock when idle"
              checked={autoLockEnabled}
              onChange={() => {
                setAutoLockEnabled(!autoLockEnabled);
                localStorage.setItem("auto_lock", String(!autoLockEnabled));
              }}
            />
            {autoLockEnabled && (
              <Row label="Lock after">
                <select
                  aria-label="Lock after"
                  value={autoLockMinutes}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setAutoLockMinutes(val);
                    localStorage.setItem("auto_lock_minutes", String(val));
                  }}
                >
                  {[1, 2, 5, 10, 15, 30].map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </Row>
            )}
          </>
        ) : showSetPasscode ? (
          <form
            className="st-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSetPasscode();
            }}
          >
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              autoComplete="new-password"
              maxLength={PASSCODE_MAX_LENGTH}
              placeholder="New passcode (min 4 digits)"
              value={newPasscode}
              onChange={(e) => setNewPasscode(sanitizePasscodeInput(e.target.value))}
            />
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={PASSCODE_MAX_LENGTH}
              placeholder="Confirm passcode"
              value={confirmPasscode}
              onChange={(e) => setConfirmPasscode(sanitizePasscodeInput(e.target.value))}
            />
            <div className="st-form-actions">
              <button
                type="button"
                className="st-btn quiet"
                onClick={() => {
                  setShowSetPasscode(false);
                  setNewPasscode("");
                  setConfirmPasscode("");
                }}
              >
                Cancel
              </button>
              <button type="submit" className="st-btn primary">
                Save
              </button>
            </div>
          </form>
        ) : (
          <Row label="No passcode" hint="Locks the app on this device">
            <button
              type="button"
              className="st-btn primary"
              onClick={() => setShowSetPasscode(true)}
            >
              Set passcode
            </button>
          </Row>
        )}
      </Group>

      <Group title="Two-factor authentication">
        {currentUser?.isTwoFAEnabled ? (
          <>
            <Row label="Enabled" hint="Sign-in asks for a code from your authenticator app" />
            <form
              className="st-form inline"
              onSubmit={(e) => {
                e.preventDefault();
                void disableTwoFA();
              }}
            >
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="Enter 2FA code"
                value={twoFADisableCode}
                onChange={(e) => setTwoFADisableCode(e.target.value)}
              />
              <button
                type="submit"
                className="st-btn danger"
                disabled={!twoFADisableCode.trim()}
              >
                Disable 2FA
              </button>
            </form>
          </>
        ) : (
          <>
            <Row label="Disabled" hint="Ask for a code from an authenticator app at sign-in">
              {!twoFAQrDataUrl && (
                <button type="button" className="st-btn primary" onClick={startTwoFASetup}>
                  Set up
                </button>
              )}
            </Row>
            {twoFAQrDataUrl && (
              <form
                className="st-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void enableTwoFA();
                }}
              >
                <img src={twoFAQrDataUrl} alt="2FA QR" className="st-qr" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="Authenticator code"
                  value={twoFASetupCode}
                  onChange={(e) => setTwoFASetupCode(e.target.value)}
                />
                <div className="st-form-actions">
                  <button
                    type="submit"
                    className="st-btn primary"
                    disabled={!twoFASetupCode.trim()}
                  >
                    Enable 2FA
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </Group>
    </>
  );

  const copyIp = (ip: string) => {
    void navigator.clipboard.writeText(ip);
    toast.success(`${ip} nusxalandi!`);
  };

  const network = (
    <>
      <Group title="IP addresses">
        <Row
          label="Public IP"
          hint={
            ipLoading ? "Tekshirilmoqda..." : publicIp || (publicIpError ? "Aniqlanmadi" : "—")
          }
        >
          {publicIp && (
            <button type="button" className="st-btn" onClick={() => copyIp(publicIp)}>
              Copy
            </button>
          )}
        </Row>
        {zerotierNetworks.map((net) => (
          <Row
            key={net.id || net.ip}
            label={net.name || "ZeroTier"}
            hint={net.ip || "IP kutilmoqda..."}
          >
            {net.ip && (
              <button
                type="button"
                className="st-btn"
                title={net.id}
                onClick={() => copyIp(net.ip)}
              >
                Copy
              </button>
            )}
          </Row>
        ))}
        {zerotierNetworks.length === 0 && (
          <Row label="ZeroTier" hint="Hozirda faol ZeroTier tarmog'i topilmadi" />
        )}
        <div className="st-actions">
          <button
            type="button"
            className="st-btn quiet"
            disabled={ipLoading || ztLoading}
            onClick={() => {
              void fetchPublicIp();
              void fetchZeroTier();
            }}
          >
            <Refresh size={15} variant="Linear" color="currentColor" /> Qayta tekshirish
          </button>
        </div>
      </Group>

      {isWails && (
        <Group
          title="Proxy"
          note={proxyEnabled ? "Proxy applies after the app restarts." : undefined}
        >
          <SwitchRow
            label="Use a proxy"
            checked={proxyEnabled}
            onChange={() => setProxyEnabled(!proxyEnabled)}
          />
          {proxyEnabled && (
            <>
              <Row label="Type">
                <select
                  aria-label="Proxy type"
                  value={proxyType}
                  onChange={(e) => setProxyType(e.target.value)}
                >
                  <option value="socks5">SOCKS5</option>
                  <option value="http">HTTP</option>
                  <option value="https">HTTPS</option>
                </select>
              </Row>
              <Row label="Host">
                <input
                  type="text"
                  aria-label="Proxy host"
                  placeholder="127.0.0.1"
                  value={proxyHost}
                  onChange={(e) => setProxyHost(e.target.value)}
                />
              </Row>
              <Row label="Port">
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Proxy port"
                  placeholder="1080"
                  value={proxyPort}
                  onChange={(e) =>
                    setProxyPort(e.target.value.replace(/\D/g, "").slice(0, 5))
                  }
                />
              </Row>
              <div className="st-actions">
                <button
                  type="button"
                  className="st-btn primary"
                  disabled={proxySaving || !proxyHost.trim()}
                  onClick={async () => {
                    if (!(await saveProxy("Proxy config saved! Restarting app..."))) return;
                    setTimeout(() => {
                      void (window as any).go?.main?.App?.RestartApp?.()?.catch?.(() => {});
                    }, 600);
                  }}
                >
                  Save and restart
                </button>
                <button
                  type="button"
                  className="st-btn"
                  disabled={proxySaving || !proxyHost.trim()}
                  onClick={() => void saveProxy("Proxy saved. Restart app to apply.")}
                >
                  {proxySaving ? "Saving..." : "Save"}
                </button>
              </div>
            </>
          )}
          {!proxyEnabled && proxyHost && (
            <Row label={`${proxyHost}${proxyPort ? `:${proxyPort}` : ""}`} hint="Saved proxy">
              <button
                type="button"
                className="st-btn"
                onClick={async () => {
                  setProxyHost("");
                  setProxyPort("");
                  await SaveProxyConfig({ enabled: false, type: "socks5", host: "", port: "" });
                  toast.success("Proxy cleared. Restart app to apply.");
                }}
              >
                Clear
              </button>
            </Row>
          )}
        </Group>
      )}
    </>
  );

  const updates = (
    <>
      <Group>
        <Row
          label={
            <button type="button" className="st-version" onClick={handleDeveloperTap}>
              Version {appVersion}
            </button>
          }
          hint={
            !developerUnlocked && developerTapCount > 0
              ? `Developer mode: ${developerTapCount}/3`
              : undefined
          }
        >
          <button
            type="button"
            className="st-btn primary"
            onClick={async () => {
              try {
                const result: any = await CheckForUpdate();
                void loadUpdateHistory();
                if (result.available) {
                  setUpdateAvailable({
                    newVersion: result.newVersion,
                    notes: result.notes || "",
                  });
                  closeWindow();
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
        </Row>
        <SwitchRow
          label="Check automatically"
          checked={autoUpdateEnabled}
          onChange={() => {
            setAutoUpdateEnabled(!autoUpdateEnabled);
            localStorage.setItem("auto_update", String(!autoUpdateEnabled));
          }}
        />
        <SwitchRow
          label="Install in the background"
          hint="Dastur trayda turganda yoki foydalanilmayotganda o'zi yangilanadi"
          checked={silentAutoUpdateEnabled}
          onChange={() => {
            setSilentAutoUpdateEnabled?.(!silentAutoUpdateEnabled);
            localStorage.setItem("silent_auto_update", String(!silentAutoUpdateEnabled));
          }}
        />
      </Group>

      <Group title="Install another version">
        <div className="st-actions">
          <select
            aria-label="Version"
            value={selectedUpdateVersion}
            onChange={(e) => setSelectedUpdateVersion(e.target.value)}
            disabled={isLoadingUpdateHistory || updateHistory.length === 0 || isUpdating}
          >
            {updateHistory.length === 0 && <option value="">No stored versions yet</option>}
            {updateHistory.map((item) => (
              <option key={item.version} value={item.version}>
                {item.version}
                {item.isLatest ? " (latest)" : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="st-btn"
            disabled={!selectedUpdateVersion || isUpdating}
            onClick={() => void handleUpdateInstall(selectedUpdateVersion, true)}
          >
            Install
          </button>
        </div>
        {selectedUpdateHistoryItem?.notes && (
          <p className="st-pad st-muted">{selectedUpdateHistoryItem.notes}</p>
        )}
      </Group>
    </>
  );

  const mobile = (
    <>
      <Group title="Chat Mobile (Android)">
        <div className="st-mobile">
          {mobileQrUrl ? (
            <img src={mobileQrUrl} alt="Android download QR code" className="st-qr" />
          ) : (
            <div className="st-qr" />
          )}
          <ol>
            <li>Telefon kamerasi bilan QR kodni skanerlang</li>
            <li>Yuklab olingan faylni oching</li>
            <li>"Noma'lum manbalardan o'rnatish"ga ruxsat bering</li>
            <li>Ilovani ochib, hisobingizga kiring</li>
          </ol>
        </div>
        <div className="st-actions">
          <button
            type="button"
            className="st-btn primary"
            onClick={() => BrowserOpenURL(mobileApkUrl)}
          >
            <Android size={16} color="currentColor" variant="Bold" /> APK yuklab olish
          </button>
          <button
            type="button"
            className="st-btn"
            onClick={() => {
              void navigator.clipboard.writeText(mobileApkUrl);
              toast.success("Yuklab olish havolasi nusxalandi!");
            }}
          >
            Havolani nusxalash
          </button>
        </div>
      </Group>
    </>
  );

  const developer = (
    <>
      <Group title="Debug">
        <Row label="DevTools" hint="F12 yoki Ctrl+Shift+I">
          <button
            type="button"
            className="st-btn"
            onClick={async () => {
              try {
                if (!(await OpenDevTools()))
                  toast("DevTools faqat debug-build da mavjud (F12 / Ctrl+Shift+I).");
              } catch {
                toast.error("DevTools ochib bo'lmadi.");
              }
            }}
          >
            Open
          </button>
        </Row>
        <Row
          label="Loopback call test"
          hint="5 soniya o'zingizni eshitsangiz, mikrofon va ovoz yo'li ishlayapti"
        >
          <button
            type="button"
            className="st-btn"
            onClick={async () => {
              if (await runLoopbackCallTest())
                toast.success("Loopback test ishladi: siz o'z ovozingizni eshitishingiz kerak.");
              else toast.error("Loopback test muvaffaqiyatsiz. Console'ni tekshiring.");
            }}
          >
            Run
          </button>
        </Row>
      </Group>

      <Group title="Connection">
        <SwitchRow
          label="Prefer P2P"
          hint="Yoqilgan: avval to'g'ridan-to'g'ri ulanadi, bo'lmasa TURN. O'chirilgan: faqat TURN, kechikish kattaroq"
          checked={preferP2P}
          onChange={() => {
            const next = !preferP2P;
            setPreferP2P(next);
            localStorage.setItem("webrtc_force_relay", next ? "false" : "true");
            toast.success(
              next
                ? "Keyingi qo'ng'iroqda to'g'ridan-to'g'ri ulanish sinaladi"
                : "Barcha qo'ng'iroqlar TURN orqali o'tadi",
            );
          }}
        />
        <Row
          label="STUN/TURN servers"
          hint="Har bir serverni sinaydi, ishlaydiganlari qo'ng'iroqda birinchi ishlatiladi"
        >
          <button
            type="button"
            className="st-btn"
            disabled={iceProbing}
            onClick={async () => {
              setIceProbing(true);
              try {
                const res = await probeAllIceServers();
                setIceProbeResults(res);
                localStorage.setItem("ice_probe_at", String(Date.now()));
                const okCount = res.filter((r) => r.ok).length;
                if (okCount === 0) toast.error("Hech qaysi server ishlamadi!");
                else toast.success(`${okCount}/${res.length} ICE server ishlaydi`);
              } finally {
                setIceProbing(false);
              }
            }}
          >
            {iceProbing ? "Testing..." : "Test"}
          </button>
        </Row>
        {iceProbeResults.map((r, idx) => (
          <div key={idx} className={`st-probe${r.ok ? " ok" : ""}`}>
            {r.ok ? (
              <TickCircle size={15} variant="Bold" color="currentColor" />
            ) : (
              <CloseCircle size={15} variant="Bold" color="currentColor" />
            )}
            <span title={r.error || r.url}>{r.url}</span>
            <small>
              {r.candidateTypes.join(", ") || "none"}, {r.rttMs} ms
            </small>
          </div>
        ))}
      </Group>
    </>
  );

  const panes: Record<SettingsTab, React.ReactNode> = {
    general,
    design,
    call: calls,
    security,
    network,
    updates,
    mobile,
    developer,
  };

  const nav = (
    <nav className="st-nav" aria-label="Settings sections">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={id === activeTab.id ? "active" : undefined}
          aria-current={id === activeTab.id ? "page" : undefined}
          onClick={(e) => {
            setSettingsCategory(id);
            e.currentTarget.scrollIntoView({ block: "nearest", inline: "center" });
          }}
        >
          <Icon size={19} variant="Linear" color="currentColor" />
          {label}
        </button>
      ))}
    </nav>
  );

  // Keyed by section so each one opens scrolled to the top.
  const body = (
    <div className="st-body" key={activeTab.id}>
      {panes[activeTab.id]}
    </div>
  );

  if (isInline) {
    return (
      <div
        className="mobile-standalone-tab-view mobile-settings-view"
        ref={initPlatformSettings}
      >
        <div className="mobile-tab-header">
          <h3>Settings</h3>
        </div>
        {nav}
        {body}
      </div>
    );
  }

  return (
    <div className="lightbox-overlay st-overlay" onClick={closeWindow}>
      <div
        className="st-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        onClick={(e) => e.stopPropagation()}
        ref={initPlatformSettings}
      >
        <div className="st-side">
          <h3>Settings</h3>
          {nav}
        </div>
        <div className="st-main">
          <header>
            <h3>{activeTab.label}</h3>
            <button type="button" className="st-close" onClick={closeWindow} aria-label="Close">
              <CloseCircle size={21} variant="Linear" color="currentColor" />
            </button>
          </header>
          {body}
        </div>
      </div>
    </div>
  );
}

function Swatches({ colors }: { colors: string[] }) {
  return (
    <span className="st-swatches">
      {colors.map((color, idx) => (
        <i key={idx} style={{ background: color }} />
      ))}
    </span>
  );
}
