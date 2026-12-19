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
  MessageProgramming,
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
import { BotsSection } from "./BotsSection";
import { SendSoundRow } from "./SendSoundRow";
import { Group, Row, SwitchRow } from "./SettingsParts";

type SettingsTab =
  | "general"
  | "design"
  | "call"
  | "security"
  | "bots"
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
    reader.onerror = () => reject(new Error("Rasm faylini o'qib bo'lmadi."));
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
    name: "Klassik",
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
    name: "Kunduzgi",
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
    name: "Tusli",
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
    name: "Tungi",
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
  onOpenBot: (bot: PublicUser) => void;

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
    onOpenBot,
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
      "Dasturchi rejimi yoqildi! Endi istalgan joyda Alt+Shift+D yoki Ctrl+Shift+D bosib element tanlashingiz mumkin.",
      { duration: 5000 },
    );
  }, [developerUnlocked, developerTapCount]);

  const [newPasscode, setNewPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");

  const handleSetPasscode = () => {
    if (newPasscode.length < 4) {
      toast.error("Kod kamida 4 belgidan iborat bo'lsin.");
      return;
    }
    if (newPasscode !== confirmPasscode) {
      toast.error("Kodlar bir xil emas.");
      return;
    }
    localStorage.setItem("app_lock_hash", hashPasscode(newPasscode));
    setAppLockEnabled(true);
    setShowSetPasscode(false);
    setNewPasscode("");
    setConfirmPasscode("");
    toast.success("Ilova kodi o'rnatildi!");
  };

  const handleRemovePasscode = () => {
    localStorage.removeItem("app_lock_hash");
    setAppLockEnabled(false);
    setAppLocked(false);
    toast.success("Ilova kodi olib tashlandi.");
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
      toast.error("2FA sozlashni boshlab bo'lmadi");
    }
  };

  const enableTwoFA = async () => {
    try {
      await api.post("/auth/2fa/enable", { code: twoFASetupCode.trim() });
      setTwoFAQrDataUrl("");
      setTwoFASetupCode("");
      setCurrentUser((prev) => (prev ? { ...prev, isTwoFAEnabled: true } : null));
      toast.success("2FA yoqildi");
    } catch {
      toast.error("2FA ni yoqib bo'lmadi");
    }
  };

  const disableTwoFA = async () => {
    try {
      await api.post("/auth/2fa/disable", { code: twoFADisableCode.trim() });
      setTwoFADisableCode("");
      setCurrentUser((prev) => (prev ? { ...prev, isTwoFAEnabled: false } : null));
      toast.success("2FA o'chirildi");
    } catch {
      toast.error("2FA ni o'chirib bo'lmadi");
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
      toast.error("Proksi sozlamasini saqlab bo'lmadi");
      return false;
    } finally {
      setProxySaving(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: typeof Setting2 }[] = [
    { id: "general", label: "Umumiy", icon: Setting2 },
    { id: "design", label: "Dizayn", icon: Colorfilter },
    { id: "call", label: "Qo'ng'iroqlar", icon: Call },
    { id: "security", label: "Xavfsizlik", icon: ShieldSecurity },
    { id: "bots", label: "Botlarim", icon: MessageProgramming },
    { id: "network", label: "Tarmoq", icon: Global },
    { id: "updates", label: "Yangilanishlar", icon: RefreshCircle },
    { id: "mobile", label: "Mobil ilova", icon: Mobile },
  ];
  if (developerUnlocked) tabs.push({ id: "developer", label: "Dasturchi", icon: Code });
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
        <Group title="Ishga tushish">
          <SwitchRow
            label="Kompyuter yonganda ishga tushsin"
            checked={startupEnabled}
            onChange={() => void toggleStartup()}
          />
          <SwitchRow
            label="Trayga yig'ilgan holda ochilsin"
            checked={launchMinimizedOnStartup}
            onChange={() => void toggleLaunchMinimizedOnStartup()}
          />
          <SwitchRow
            label="Yopilganda trayda qolsin"
            hint="Oyna yopilsa ham ilova ishlab turadi"
            checked={closeToTray}
            onChange={async () => {
              const next = !closeToTray;
              setCloseToTray(next);
              localStorage.setItem("close_to_tray", String(next));
              await SetCloseToTray(next);
              toast.success(next ? "Yopilganda trayda qoladi" : "Yopilganda ilova to'liq to'xtaydi");
            }}
          />
        </Group>
      )}

      <Group title="Xabarlar">
        <SwitchRow
          label="Xabar yuborilganda ovoz"
          checked={sendSound}
          onChange={() => {
            setSendSound(!sendSound);
            localStorage.setItem("send_sound", String(!sendSound));
          }}
        />
        {sendSound && <SendSoundRow />}
        <SwitchRow
          label="Kursor silliq harakatlansin"
          checked={smoothCaret}
          onChange={() => {
            setSmoothCaret(!smoothCaret);
            localStorage.setItem("smooth_caret", String(!smoothCaret));
          }}
        />
        <SwitchRow
          label="Kursor miltillasin"
          checked={cursorBlink}
          onChange={() => {
            setCursorBlink(!cursorBlink);
            localStorage.setItem("cursor_blink", String(!cursorBlink));
          }}
        />
        {isWails && (
          <Row label="Bildirishnoma burchagi">
            <select
              aria-label="Bildirishnoma burchagi"
              value={toastPosition}
              onChange={async (e) => {
                const next = e.target.value as "bottom-left" | "bottom-right";
                setToastPositionState(next);
                const ok = await SetToastPosition(next);
                if (ok) toast.success("Bildirishnoma burchagi saqlandi");
                else toast.error("Burchakni saqlab bo'lmadi");
              }}
            >
              <option value="bottom-left">Pastda chapda</option>
              <option value="bottom-right">Pastda o'ngda</option>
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

      <Group title="Kiruvchi qo'ng'iroq ovozi">
        <Row
          label={ringtoneUrl === DEFAULT_RINGTONE_URL ? "Standart ovoz" : ringtoneLabel || "O'z ovozingiz"}
        >
          <button type="button" className="st-btn" onClick={previewRingtone}>
            <Play size={15} variant="Linear" color="currentColor" /> Eshitish
          </button>
        </Row>
        <Row label="Balandligi">
          <RangeBar
            className="st-volume"
            label="Qo'ng'iroq ovozi balandligi"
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
            {ringtoneUploading ? "Yuklanmoqda..." : "O'zingiznikini yuklash"}
          </button>
          <button
            type="button"
            className="st-btn"
            disabled={ringtoneUploading}
            onClick={() => void useServerRingtone()}
          >
            Serverdagini qo'yish
          </button>
          <button type="button" className="st-btn quiet" onClick={resetCustomRingtone}>
            Asliga qaytarish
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

      <Group title="Chiquvchi qo'ng'iroq ovozi">
        <Row label={dialToneUrl ? dialToneLabel || "O'z ovozingiz" : "Standart ovoz"}>
          <button type="button" className="st-btn" onClick={previewDialTone}>
            <Play size={15} variant="Linear" color="currentColor" /> Eshitish
          </button>
        </Row>
        <div className="st-actions">
          <button
            type="button"
            className="st-btn"
            disabled={dialToneUploading}
            onClick={() => dialToneFileInputRef.current?.click()}
          >
            {dialToneUploading ? "Yuklanmoqda..." : "O'zingiznikini yuklash"}
          </button>
          <button type="button" className="st-btn quiet" onClick={resetCustomDialTone}>
            Asliga qaytarish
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
              aria-label={`Asosiy rang ${color}`}
              title={color}
            />
          ))}
        </div>
        <Row label="Boshqa asosiy rang">
          <input
            type="color"
            aria-label="Asosiy rang"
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
              toast.success("Mavzu ranglari asliga qaytdi");
            }}
          >
            Ranglarni asliga qaytarish
          </button>
        </div>
      </Group>

      <Group title="Suhbat foni">
        <Row label={chatBackgroundImage ? "O'z rasmingiz" : "Rasm yo'q"}>
          {chatBackgroundImage && (
            <button
              type="button"
              className="st-btn quiet"
              onClick={() => {
                setChatBackgroundImage("");
                toast.success("Suhbat foni olib tashlandi");
              }}
            >
              Olib tashlash
            </button>
          )}
          <button
            type="button"
            className="st-btn"
            onClick={() => backgroundInputRef.current?.click()}
          >
            Rasm tanlash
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
            toast.success("Suhbat foni yangilandi");
          } catch {
            toast.error("Fon rasmini qo'yib bo'lmadi");
          }
        }}
      />

      <Group title="Saqlangan mavzular">
        <div className="st-actions">
          <input
            type="text"
            placeholder="Nomi, masalan Tungi dengiz"
            aria-label="Mavzu nomi"
            value={themeProfileName}
            onChange={(e) => setThemeProfileName(e.target.value.slice(0, 60))}
          />
          <button
            type="button"
            className="st-btn primary"
            onClick={saveCurrentThemeProfileLocally}
          >
            Saqlash
          </button>
          <button
            type="button"
            className="st-btn"
            onClick={() => void shareCurrentThemeProfile()}
            disabled={themeProfilesSharing}
          >
            {themeProfilesSharing ? "Ulashilmoqda..." : "Hammaga ulashish"}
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
                toast.success("Mavzu o'chirildi");
              }}
            >
              O'chirish
            </button>
            <button
              type="button"
              className="st-btn"
              onClick={() => {
                applyThemePalette(profile.palette);
                toast.success(`Qo'llandi: ${profile.name}`);
              }}
            >
              Qo'llash
            </button>
          </Row>
        ))}
        <div className="st-actions">
          <button type="button" className="st-btn quiet" onClick={exportThemeProfilesToFile}>
            JSON ga saqlash
          </button>
          <button
            type="button"
            className="st-btn quiet"
            onClick={() => themeProfileImportInputRef.current?.click()}
          >
            JSON dan yuklash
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

      <Group title="Hamjamiyat mavzulari">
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
                  toast.success(`Qo'llandi: ${profile.name}`);
                }}
              >
                Qo'llash
              </button>
            </Row>
          );
        })}
        {communityThemeProfiles.length === 0 && (
          <Row
            label={
              <span className="st-muted">
                {themeProfilesLoading ? "Yuklanmoqda..." : "Hozircha hech kim mavzu ulashmagan"}
              </span>
            }
          />
        )}
      </Group>
    </>
  );

  const security = (
    <>
      <Group title="Ilova kodi">
        {appLockEnabled ? (
          <>
            <Row label="Kod o'rnatilgan">
              <button type="button" className="st-btn danger" onClick={handleRemovePasscode}>
                Olib tashlash
              </button>
            </Row>
            <SwitchRow
              label="Harakatsiz turganda qulflansin"
              checked={autoLockEnabled}
              onChange={() => {
                setAutoLockEnabled(!autoLockEnabled);
                localStorage.setItem("auto_lock", String(!autoLockEnabled));
              }}
            />
            {autoLockEnabled && (
              <Row label="Qulflash vaqti">
                <select
                  aria-label="Qulflash vaqti"
                  value={autoLockMinutes}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setAutoLockMinutes(val);
                    localStorage.setItem("auto_lock_minutes", String(val));
                  }}
                >
                  {[1, 2, 5, 10, 15, 30].map((m) => (
                    <option key={m} value={m}>
                      {m} daqiqa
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
              placeholder="Yangi kod (kamida 4 raqam)"
              value={newPasscode}
              onChange={(e) => setNewPasscode(sanitizePasscodeInput(e.target.value))}
            />
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={PASSCODE_MAX_LENGTH}
              placeholder="Kodni takrorlang"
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
                Bekor qilish
              </button>
              <button type="submit" className="st-btn primary">
                Saqlash
              </button>
            </div>
          </form>
        ) : (
          <Row label="Kod yo'q" hint="Ilovani shu qurilmada qulflaydi">
            <button
              type="button"
              className="st-btn primary"
              onClick={() => setShowSetPasscode(true)}
            >
              Kod o'rnatish
            </button>
          </Row>
        )}
      </Group>

      <Group title="Ikki bosqichli himoya (2FA)">
        {currentUser?.isTwoFAEnabled ? (
          <>
            <Row label="Yoqilgan" hint="Kirishda autentifikator ilovasidagi kod so'raladi" />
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
                placeholder="2FA kodini kiriting"
                value={twoFADisableCode}
                onChange={(e) => setTwoFADisableCode(e.target.value)}
              />
              <button
                type="submit"
                className="st-btn danger"
                disabled={!twoFADisableCode.trim()}
              >
                2FA ni o'chirish
              </button>
            </form>
          </>
        ) : (
          <>
            <Row label="O'chirilgan" hint="Kirishda autentifikator ilovasidan kod so'ralsin">
              {!twoFAQrDataUrl && (
                <button type="button" className="st-btn primary" onClick={startTwoFASetup}>
                  Sozlash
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
                <img src={twoFAQrDataUrl} alt="2FA QR kodi" className="st-qr" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="Autentifikator kodi"
                  value={twoFASetupCode}
                  onChange={(e) => setTwoFASetupCode(e.target.value)}
                />
                <div className="st-form-actions">
                  <button
                    type="submit"
                    className="st-btn primary"
                    disabled={!twoFASetupCode.trim()}
                  >
                    2FA ni yoqish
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
      <Group title="IP manzillar">
        <Row
          label="Tashqi IP"
          hint={
            ipLoading ? "Tekshirilmoqda..." : publicIp || (publicIpError ? "Aniqlanmadi" : "—")
          }
        >
          {publicIp && (
            <button type="button" className="st-btn" onClick={() => copyIp(publicIp)}>
              Nusxalash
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
                Nusxalash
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
          title="Proksi"
          note={proxyEnabled ? "Proksi ilova qayta ishga tushgach ishlaydi." : undefined}
        >
          <SwitchRow
            label="Proksidan foydalanish"
            checked={proxyEnabled}
            onChange={() => setProxyEnabled(!proxyEnabled)}
          />
          {proxyEnabled && (
            <>
              <Row label="Turi">
                <select
                  aria-label="Proksi turi"
                  value={proxyType}
                  onChange={(e) => setProxyType(e.target.value)}
                >
                  <option value="socks5">SOCKS5</option>
                  <option value="http">HTTP</option>
                  <option value="https">HTTPS</option>
                </select>
              </Row>
              <Row label="Manzil">
                <input
                  type="text"
                  aria-label="Proksi manzili"
                  placeholder="127.0.0.1"
                  value={proxyHost}
                  onChange={(e) => setProxyHost(e.target.value)}
                />
              </Row>
              <Row label="Port">
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Proksi porti"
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
                  Saqlash va qayta ishga tushirish
                </button>
                <button
                  type="button"
                  className="st-btn"
                  disabled={proxySaving || !proxyHost.trim()}
                  onClick={() => void saveProxy("Proxy saved. Restart app to apply.")}
                >
                  {proxySaving ? "Saqlanmoqda..." : "Saqlash"}
                </button>
              </div>
            </>
          )}
          {!proxyEnabled && proxyHost && (
            <Row label={`${proxyHost}${proxyPort ? `:${proxyPort}` : ""}`} hint="Saqlangan proksi">
              <button
                type="button"
                className="st-btn"
                onClick={async () => {
                  setProxyHost("");
                  setProxyPort("");
                  await SaveProxyConfig({ enabled: false, type: "socks5", host: "", port: "" });
                  toast.success("Proksi olib tashlandi. Ilovani qayta ishga tushiring.");
                }}
              >
                Tozalash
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
              Versiya {appVersion}
            </button>
          }
          hint={
            !developerUnlocked && developerTapCount > 0
              ? `Dasturchi rejimi: ${developerTapCount}/3`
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
                  toast.success("Eng so'nggi versiyadasiz!");
                }
              } catch {
                toast.error("Yangilanishni tekshirib bo'lmadi");
              }
            }}
          >
            Yangilanishni tekshirish
          </button>
        </Row>
        <SwitchRow
          label="Avtomatik tekshirilsin"
          checked={autoUpdateEnabled}
          onChange={() => {
            setAutoUpdateEnabled(!autoUpdateEnabled);
            localStorage.setItem("auto_update", String(!autoUpdateEnabled));
          }}
        />
        <SwitchRow
          label="Fonda o'rnatilsin"
          hint="Dastur trayda turganda yoki foydalanilmayotganda o'zi yangilanadi"
          checked={silentAutoUpdateEnabled}
          onChange={() => {
            setSilentAutoUpdateEnabled?.(!silentAutoUpdateEnabled);
            localStorage.setItem("silent_auto_update", String(!silentAutoUpdateEnabled));
          }}
        />
      </Group>

      <Group title="Boshqa versiyani o'rnatish">
        <div className="st-actions">
          <select
            aria-label="Versiya"
            value={selectedUpdateVersion}
            onChange={(e) => setSelectedUpdateVersion(e.target.value)}
            disabled={isLoadingUpdateHistory || updateHistory.length === 0 || isUpdating}
          >
            {updateHistory.length === 0 && <option value="">Saqlangan versiya yo'q</option>}
            {updateHistory.map((item) => (
              <option key={item.version} value={item.version}>
                {item.version}
                {item.isLatest ? " (eng yangi)" : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="st-btn"
            disabled={!selectedUpdateVersion || isUpdating}
            onClick={() => void handleUpdateInstall(selectedUpdateVersion, true)}
          >
            O'rnatish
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
            <img src={mobileQrUrl} alt="Android ilovasi uchun QR kod" className="st-qr" />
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
      <Group title="Nosozlikni tekshirish">
        <Row label="DevTools" hint="F12 yoki Ctrl+Shift+I">
          <button
            type="button"
            className="st-btn"
            onClick={async () => {
              try {
                if (!(await OpenDevTools()))
                  toast("DevTools faqat sinov versiyasida ochiladi (F12 / Ctrl+Shift+I).");
              } catch {
                toast.error("DevTools ochib bo'lmadi.");
              }
            }}
          >
            Ochish
          </button>
        </Row>
        <Row
          label="O'zingizga sinov qo'ng'irog'i"
          hint="5 soniya o'zingizni eshitsangiz, mikrofon va ovoz yo'li ishlayapti"
        >
          <button
            type="button"
            className="st-btn"
            onClick={async () => {
              if (await runLoopbackCallTest())
                toast.success("Sinov ishladi: o'z ovozingizni eshitishingiz kerak.");
              else toast.error("Sinov o'tmadi. Mikrofon va ovoz qurilmasini tekshiring.");
            }}
          >
            Boshlash
          </button>
        </Row>
      </Group>

      <Group title="Ulanish">
        <SwitchRow
          label="P2P afzal ko'rilsin"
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
          label="STUN/TURN serverlar"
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
            {iceProbing ? "Tekshirilmoqda..." : "Tekshirish"}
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
              {r.candidateTypes.join(", ") || "yo'q"}, {r.rttMs} ms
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
    bots: <BotsSection onOpenBot={onOpenBot} />,
    network,
    updates,
    mobile,
    developer,
  };

  const nav = (
    <nav className="st-nav" aria-label="Sozlama bo'limlari">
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
          <h3>Sozlamalar</h3>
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
        aria-label="Sozlamalar"
        onClick={(e) => e.stopPropagation()}
        ref={initPlatformSettings}
      >
        <div className="st-side">
          <h3>Sozlamalar</h3>
          {nav}
        </div>
        <div className="st-main">
          <header>
            <h3>{activeTab.label}</h3>
            <button type="button" className="st-close" onClick={closeWindow} aria-label="Yopish">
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
