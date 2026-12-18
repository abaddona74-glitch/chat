import {
  FormEvent,
  Fragment,
  MutableRefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import type { PluginListenerHandle } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { PushNotifications } from "@capacitor/push-notifications";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import {
  Send2,
  Paperclip2,
  Microphone2,
  VolumeHigh,
  Location,
  DocumentUpload,
  Clock,
  TickCircle,
  SearchNormal1,
  SidebarRight,
  Archive,
  Call,
  CallSlash,
  Video,
  VideoSlash,
  DirectInbox,
  MessageText,
  People,
  Setting2,
  User,
  HambergerMenu,
  ArrowLeft,
  Headphone,
  CloseCircle,
  EmojiNormal,
  Back,
  Edit2,
  Bookmark2,
  DirectNormal,
  Flash,
  StopCircle,
  Microphone,
  QuoteUp,
  EyeSlash,
  Trash,
  VolumeCross,
  Copy,
  Setting4,
  MagicStar,
} from "iconsax-react";
import { api, API_URL, persistToken, readPersistedToken } from "./lib/api";
import {
  DEFAULT_RINGTONE_URL,
  getDialToneSourceInfo,
  getRingtoneSourceInfo,
  resetDialToneSource,
  resetRingtoneSource,
  setDialToneSource,
  setRingtoneSource,
  startRingtone,
  stopRingtone,
  startDialTone,
  stopAllCallSounds,
  playEndCallSound,
  playMessageSentSound,
} from "./lib/callSounds";
import { createSocket } from "./lib/socket";
import {
  Message,
  MessageType,
  PublicUser,
  Group,
  GroupMessage,
  GroupRole,
  ZeroTierNetwork,
  AutoAnswerConfig,
  FriendRequestItem,
} from "./types";
import { AutoAnswerModal, DEFAULT_AUTO_ANSWER_CONFIG } from "./components/modals/AutoAnswerModal";
import { RNNoiseNode } from "simple-rnnoise-wasm";
// @ts-ignore
import rnnoiseWasmUrl from "simple-rnnoise-wasm/rnnoise.wasm?url";
import {
  GetStartupEnabled,
  SetStartupEnabled,
  SetStartupLaunchMinimized,
  MinimizeToTray,
  ShowWindow,
  SetCloseToTray,
  GetSystemIdleTimeMs,
  ShowCallNotif,
  HideCallNotif,
  CallNotifRespond,
  GetToastPosition,
  SetToastPosition,
  ShowCustomToast,
  ShowOSNotification,
  CheckForUpdate,
  DownloadAndUpdate,
  DownloadAndUpdateSilent,
  GetAppVersionInfo,
  GetUpdateHistory,
  ShowInExplorer,
  SaveFileFromURL,
  FileExistsInDownloads,
  GetDownloadPath,
  GetGeoLocation,
  RestoreNormalWindow,
  RestartApp,
  GetAppliedProxy,
  EventsOn,
  EventsOff,
  BrowserOpenURL,
  ConsumePendingNotificationTarget,
  GetZeroTierNetworks,
  OpenInstagramWindow,
  SelectFileForP2P,
  SelectSaveFileForP2P,
  StartP2PReceiver,
  StartP2PSender,
  CancelP2PTransfer,
  OpenFolderAndSelect,
  SaveMonitorAuth,
  ClearMonitorAuth,
  isWailsRuntime,
  isNativeMobileRuntime,
} from "./platform/bridge";
import { DeleteConfirmModal } from "./components/DeleteConfirmModal";
import { UserProfileModal } from "./components/UserProfileModal";
import { AppLockScreen } from "./components/AppLockScreen";
import { UpdateModal } from "./components/UpdateModal";
import { CreateGroupModal } from "./components/modals/CreateGroupModal";
import { EditGroupModal } from "./components/modals/EditGroupModal";
import { AddMembersModal } from "./components/modals/AddMembersModal";
import { MyProfileModal } from "./components/modals/MyProfileModal";
import { ForwardModal } from "./components/modals/ForwardModal";
import { ScheduleModal } from "./components/modals/ScheduleModal";
import { AddFriendModal } from "./components/modals/AddFriendModal";
import { AuthScreen } from "./components/auth/AuthScreen";
import { CallOverlay, CallCaptionItem } from "./components/call/CallOverlay";
import { IncomingCallBanner } from "./components/call/IncomingCallBanner";
import { IncomingCall, hasNativeIncomingCall } from "./platform/incomingCall";
import { SettingsModal } from "./components/settings/SettingsModal";
import { DevBridge } from "./components/dev/DevBridge";
import { RightPanel } from "./components/chat/RightPanel";
import { BurgerMenu } from "./components/navigation/BurgerMenu";
import {
  ChatContextMenu,
  MessageContextMenu,
} from "./components/chat/ContextMenus";
import { EmojiPicker } from "./components/chat/EmojiPicker";
import {
  normalizeFileUrl,
  getInitialLetter,
  hasUsableAvatar,
  mentionInsertText,
  normalizeVolumeLevel,
  toMediaElementVolume,
  formatCallDuration,
  formatCallLogDuration,
  normalizeLegacyCallLogText,
  formatLastSeen,
  daySeparatorLabel,
  avatarTint,
  formatReadReceiptTime,
  readAxiosMessage,
  getAxiosStatus,
} from "./utils/formatters";
import {
  URL_REGEX,
  MENTION_REGEX,
  getSiteName,
  getYouTubeVideoId,
  isYouTubeShortsUrl,
  getInstagramEmbedUrl,
  requestInlineLinkOpen,
} from "./utils/linkUtils";
import {
  buildMessagePreview,
  isImageFile,
  isVideoFile,
  isMusicFile,
  extractMusicTitle,
  parseMarkdownFormatting,
  renderTextWithLinks,
  renderMessage,
  bubbleClass,
  ReadTicks,
} from "./utils/messageUtils";
import {
  GlobalMusicController,
  MusicMessagePlayer,
  useMusicPlaybackState,
  sendMusicCommand,
} from "./components/media/MusicMessagePlayer";
import { MediaViewerHost } from "./components/media/MediaViewer";
import { AudioWaveformPlayer } from "./components/media/AudioWaveformPlayer";
import { FileMessageBubble } from "./components/media/FileMessageBubble";
import { MicLevelMeter } from "./components/media/MicLevelMeter";
import { useThemeSettings } from "./hooks/useThemeSettings";
import { useAppLock } from "./hooks/useAppLock";
import { useChatBackground } from "./hooks/useChatBackground";
import {
  FORCE_WEBRTC_RELAY,
  getRtcConfiguration,
  loadIceProbeResults,
  probeAllIceServers,
} from "./lib/webrtc";
import type { IceProbeResult } from "./lib/webrtc";
import {
  ACTIVE_CALL_RESUME_WINDOW_MS,
  clearActiveCallState,
  loadActiveCallState,
  saveActiveCallState,
} from "./lib/callState";
import { messageMentionsUser } from "./lib/mentions";
import { getCallEndToastText } from "./lib/callEvents";
import type {
  DirectCallEndPayload,
  IncomingCallPayload,
  PresencePayload,
} from "./lib/callEvents";
import { readNotificationTarget } from "./lib/notificationTarget";
import type {
  DesktopInlineNotification,
  NotificationTarget,
} from "./lib/notificationTarget";
import { PASSCODE_MAX_LENGTH, sanitizeUnlockInput } from "./lib/passcode";
import { formatFileSize } from "./lib/p2p";
import type { P2PTransferItem } from "./lib/p2p";

const RNNOISE_WORKLET_PUBLIC_URL = "/rnnoise.worklet.js";

type AuthStep =
  | "login"
  | "register"
  | "verify"
  | "forgot"
  | "reset"
  | "login2fa";
type CallStatus = "idle" | "calling" | "ringing" | "in-call";
type ChatMode = "user" | "group" | "saved";
type SidebarTab = "all" | "contacts" | "groups" | "unread";
type MobileBottomTab = "chats" | "groups" | "settings" | "profile";

type UploadResponse = {
  url: string;
  fileName: string;
  fileMime: string;
  fileSize: number;
};

type PendingAttachment = {
  id: string;
  file: File;
  previewUrl: string | null;
};

type UpdateHistoryEntry = {
  version: string;
  notes: string;
  releasedAt: string;
  isLatest: boolean;
};

const copyImageToClipboard = async (url: string) => {
  try {
    const res = await fetch(url);
    const blob = await res.blob();

    let pngBlob: Blob = blob;
    if (blob.type !== "image/png") {
      const img = new Image();
      img.crossOrigin = "anonymous";
      const loadPromise = new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = reject;
      });
      img.src = URL.createObjectURL(blob);
      await loadPromise;

      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0);
      URL.revokeObjectURL(img.src);

      pngBlob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b || blob), "image/png")
      );
    }

    if (window.ClipboardItem) {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": pngBlob }),
      ]);
      toast.success("Rasm nusxalandi", { icon: "📋" });
      return;
    }
    throw new Error("ClipboardItem not supported");
  } catch {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Rasm havolasi nusxalandi", { icon: "📋" });
    } catch {
      toast.error("Nusxalash amalga oshmadi");
    }
  }
};

const MOBILE_GOOGLE_AUTH_RETURN_TO =
  import.meta.env.VITE_MOBILE_DEEP_LINK_URL ?? "chatmobile://auth/google";
const GOOGLE_AUTH_STATE_STARTED_AT_KEY = "pending_google_auth_started_at";
const GOOGLE_AUTH_STATE_TTL_MS = 2 * 60 * 1000;
const MOBILE_CALL_NOTIFICATION_ID = 7001;
const MOBILE_CALL_ACTION_TYPE_ID = "incoming-call-actions-v1";
const MOBILE_CALL_ACCEPT_ACTION_ID = "accept-call";
const MOBILE_CALL_DECLINE_ACTION_ID = "decline-call";
const MOBILE_CALL_CHANNEL_ID = "incoming-calls-v1";
const MOBILE_MESSAGE_CHANNEL_ID = "messages-v1";
const MOBILE_UPDATE_CHANNEL_ID = "updates-v1";
const MOBILE_PUSH_TOKEN_KEY = "mobile_push_token_v1";
const MAX_LOCATION_ACCURACY_M = 500;

function App() {
  const [token, setToken] = useState<string | null>(() => readPersistedToken());
  const [p2pTransfers, setP2pTransfers] = useState<Record<string, P2PTransferItem>>({});
  const [isSessionBootstrapping, setIsSessionBootstrapping] = useState(() =>
    Boolean(readPersistedToken()),
  );
  const [sessionBootstrapError, setSessionBootstrapError] = useState<
    string | null
  >(null);
  const [sessionBootstrapNonce, setSessionBootstrapNonce] = useState(0);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);

  const [messageType, setMessageType] = useState<MessageType>("TEXT");
  const [messageText, setMessageText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<
    PendingAttachment[]
  >([]);
  const [composerDragActive, setComposerDragActive] = useState(false);
  const [locationLat, setLocationLat] = useState("");
  const [locationLng, setLocationLng] = useState("");
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [typingFromUserId, setTypingFromUserId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [networkOnline, setNetworkOnline] = useState(() => navigator.onLine);
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const hasSocketConnectedOnceRef = useRef(false);

  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpenState] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);

  // ── SCHEDULED / DELAY SEND & CONTEXT MENU ──
  const [showSendMenu, setShowSendMenu] = useState(false);
  const [sendMenuPos, setSendMenuPos] = useState({ x: 0, y: 0 });
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduledMessage, setScheduledMessage] = useState<{
    id: string;
    chatMode: ChatMode;
    targetId: string;
    targetName: string;
    messageText: string;
    messageType: MessageType;
    selectedFile: File | null;
    pendingAttachments: Array<{ id: string; file: File; previewUrl: string | null }>;
    voiceBlob: Blob | null;
    voiceDurationSec: number | null;
    locationLat: string;
    locationLng: string;
    locationAccuracy: number | null;
    totalSec: number;
    remainingSec: number;
    silent?: boolean;
  } | null>(null);
  const scheduledTimerRef = useRef<any>(null);

  // ── APP LOCK / PASSCODE ──
  const {
    appLockEnabled,
    setAppLockEnabled,
    appLocked,
    setAppLocked,
    lockPasscodeInput,
    setLockPasscodeInput,
    unlockKeyboardMode,
    setUnlockKeyboardMode,
    autoLockEnabled,
    setAutoLockEnabled,
    autoLockMinutes,
    setAutoLockMinutes,
    autoLockTimerRef,
    lockPasscodeInputRef,
    hashPasscode,
    handleUnlock,
  } = useAppLock();

  // ── SETTINGS / NIGHT MODE ──
  const [showSettings, setShowSettings] = useState(false);
  const [settingsCategory, setSettingsCategory] = useState<
    "general" | "call" | "design" | "security" | "developer"
  >("general");
  const [settingsShowPasscode, setSettingsShowPasscode] = useState(false);
  const {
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
  } = useThemeSettings({ token, currentUser, showSettings });
  const [brokenAvatarIds, setBrokenAvatarIds] = useState<Record<string, true>>(
    {},
  );
  const [startupEnabled, setStartupEnabledState] = useState(false);
  const [closeToTray, setCloseToTray] = useState(
    () => localStorage.getItem("close_to_tray") !== "false",
  );
  const [launchMinimizedOnStartup, setLaunchMinimizedOnStartup] = useState(
    () => localStorage.getItem("launch_minimized_on_startup") === "true",
  );
  const [toastPosition, setToastPositionState] = useState<
    "bottom-left" | "bottom-right"
  >("bottom-right");
  const { chatBackgroundImage, setChatBackgroundImage } = useChatBackground();
  const [ringtoneUrl, setRingtoneUrl] = useState(
    () => getRingtoneSourceInfo().url,
  );
  const [ringtoneLabel, setRingtoneLabel] = useState(
    () => getRingtoneSourceInfo().label,
  );
  const [dialToneUrl, setDialToneUrl] = useState(
    () => getDialToneSourceInfo().url,
  );
  const [dialToneLabel, setDialToneLabel] = useState(
    () => getDialToneSourceInfo().label,
  );
  const [ringtoneUploading, setRingtoneUploading] = useState(false);
  const [dialToneUploading, setDialToneUploading] = useState(false);

  // ── CURSOR SETTINGS ──
  const [smoothCaret, setSmoothCaret] = useState(
    () => localStorage.getItem("smooth_caret") === "true",
  );
  const [cursorBlink, setCursorBlink] = useState(
    () => localStorage.getItem("cursor_blink") !== "false",
  );
  const [sendSound, setSendSound] = useState(
    () => localStorage.getItem("send_sound") !== "false",
  );

  // ── SAVED MESSAGES (now handled via self-chat) ──

  // ── CHAT ORDER & PIN/ARCHIVE ──
  const [chatOrder, setChatOrder] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("chat_order") ?? "[]");
    } catch {
      return [];
    }
  });
  const [pinnedChats, setPinnedChats] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("pinned_chats") ?? "[]"));
    } catch {
      return new Set();
    }
  });
  const [archivedChats, setArchivedChats] = useState<Set<string>>(() => {
    try {
      return new Set(
        JSON.parse(localStorage.getItem("archived_chats") ?? "[]"),
      );
    } catch {
      return new Set();
    }
  });
  const [showArchived, setShowArchived] = useState(false);
  const [chatActivity, setChatActivity] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem("chat_activity") ?? "{}");
    } catch {
      return {};
    }
  });

  const updateChatActivity = useCallback(
    (chatId: string, timestamp?: number | string) => {
      if (!chatId) return;
      const t = timestamp
        ? typeof timestamp === "string"
          ? new Date(timestamp).getTime()
          : timestamp
        : Date.now();
      if (isNaN(t) || t <= 0) return;
      setChatActivity((prev) => {
        if (prev[chatId] && prev[chatId] >= t) return prev;
        const next = { ...prev, [chatId]: t };
        try {
          localStorage.setItem("chat_activity", JSON.stringify(next));
        } catch { }
        return next;
      });
    },
    [],
  );
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    chatId: string;
    type: "user" | "group";
  } | null>(null);
  const [msgContextMenu, setMsgContextMenu] = useState<{
    x: number;
    y: number;
    message: Message | GroupMessage;
    isGroup: boolean;
  } | null>(null);
  const [messageReactions, setMessageReactions] = useState<
    Record<string, Record<string, string[]>>
  >(() => {
    try {
      const raw = localStorage.getItem("chat_message_reactions");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [draggedChatId, setDraggedChatId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [mentionCounts, setMentionCounts] = useState<Record<string, number>>(
    {},
  );
  const [showMyProfile, setShowMyProfile] = useState(false);

  // ── CHAT SEARCH ──
  const [chatSearch, setChatSearch] = useState("");

  // ── MENTION STATE ──
  const [showMentionDropdown, setShowMentionDropdown] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionStartIndex, setMentionStartIndex] = useState<number>(-1);
  const [mentionSelectedIdx, setMentionSelectedIdx] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composerFileInputRef = useRef<HTMLInputElement>(null);
  const pendingAttachmentsRef = useRef<PendingAttachment[]>([]);
  const groupAvatarInputRef = useRef<HTMLInputElement>(null);
  const ringtoneFileInputRef = useRef<HTMLInputElement>(null);
  const dialToneFileInputRef = useRef<HTMLInputElement>(null);

  // ── TEXT FORMATTING TOOLBAR STATE ──
  const [showFormatBar, setShowFormatBar] = useState(false);
  const [showFormatDropdown, setShowFormatDropdown] = useState(false);
  const [showLinkPrompt, setShowLinkPrompt] = useState(false);
  const [linkInputUrl, setLinkInputUrl] = useState("https://");

  // ── USER PROFILE VIEW (popup for any user) ──
  const [profileViewUser, setProfileViewUser] = useState<PublicUser | null>(
    null,
  );
  const [myZeroTierNetworks, setMyZeroTierNetworks] = useState<ZeroTierNetwork[]>([]);

  // ── SHIFT+CLICK SELECTION ──
  const lastSelectedIndexRef = useRef<number | null>(null);


  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingDurationSec, setRecordingDurationSec] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceDurationSec, setVoiceDurationSec] = useState<number | null>(null);
  const [recordingWaveform, setRecordingWaveform] = useState<number[]>([]);

  const shouldSendVoiceOnStopRef = useRef(false);
  const recordMouseDownTimeRef = useRef(0);
  const isHoldRecordingRef = useRef(false);
  const isRecordingVoiceRef = useRef(false);
  isRecordingVoiceRef.current = isRecordingVoice;
  const recordTimerIntervalRef = useRef<number | null>(null);
  const sendVoiceBlobRef = useRef<((blob: Blob, duration: number) => Promise<void>) | null>(null);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<Set<string>>(
    new Set(),
  );
  const [deleteModalState, setDeleteModalState] = useState<{
    isOpen: boolean;
    messageIds: string[];
    canDeleteForEveryone: boolean;
    recipientName: string;
    isGroup: boolean;
  } | null>(null);
  const [showForwardModal, setShowForwardModal] = useState(false);

  // ── REPLY & EDIT STATE ──
  const [replyingToMessage, setReplyingToMessage] = useState<{
    id: string;
    senderName: string;
    text: string;
    isGroup: boolean;
  } | null>(null);

  const [editingMessage, setEditingMessage] = useState<{
    id: string;
    text: string;
    isGroup: boolean;
  } | null>(null);

  const scrollToMessage = (msgId?: string | null) => {
    if (!msgId) return;
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("msg-highlighted");
      setTimeout(() => el.classList.remove("msg-highlighted"), 2000);
    }
  };

  const handleStartReply = (msg: Message | GroupMessage, isGroup: boolean) => {
    let senderName = "Suhbatdosh";
    if (msg.senderId === currentUser?.id) {
      senderName = "Siz";
    } else if (isGroup) {
      const gMsg = msg as GroupMessage;
      senderName =
        gMsg.sender?.displayName ||
        users.find((u) => u.id === msg.senderId)?.displayName ||
        "Foydalanuvchi";
    } else {
      senderName =
        users.find((u) => u.id === msg.senderId)?.displayName || "Suhbatdosh";
    }

    let previewText = msg.text || "";
    if (msg.type === "FILE")
      previewText = msg.fileName ? `Fayl: ${msg.fileName}` : "Fayl";
    else if (msg.type === "VOICE") previewText = "Ovozli xabar";
    else if (msg.type === "LOCATION") previewText = "Geolokatsiya";

    setEditingMessage(null);
    setReplyingToMessage({
      id: msg.id,
      senderName,
      text: previewText,
      isGroup,
    });
    textareaRef.current?.focus();
  };

  const handleStartEdit = (msg: Message | GroupMessage, isGroup: boolean) => {
    if (msg.senderId !== currentUser?.id || msg.type !== "TEXT") return;
    setReplyingToMessage(null);
    setEditingMessage({
      id: msg.id,
      text: msg.text || "",
      isGroup,
    });
    setMessageText(msg.text || "");
    textareaRef.current?.focus();
  };

  const handleCancelEdit = () => {
    setEditingMessage(null);
    setMessageText("");
  };

  const [callStatus, setCallStatus] = useState<CallStatus>("idle");
  const [callPeerId, setCallPeerId] = useState<string | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isRemoteScreenSharing, setIsRemoteScreenSharing] = useState(false);
  const [screenFullscreen, setScreenFullscreen] = useState(false);
  const [localScreenFullscreen, setLocalScreenFullscreen] = useState(false);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callMicMuted, setCallMicMuted] = useState(false);
  const [iceProbeResults, setIceProbeResults] = useState<IceProbeResult[]>(() =>
    loadIceProbeResults(),
  );
  const [iceProbing, setIceProbing] = useState(false);
  const [callStats, setCallStats] = useState<{
    upKbps: number;
    downKbps: number;
    rttMs: number | null;
    lossPct: number | null;
    durationSec: number;
    jitterMs: number | null;
    codec: string | null;
    iceState: string;
    connState: string;
    bytesSentTotal: number;
    bytesRecvTotal: number;
    isReconnecting: boolean;
    reconnectCountdown?: number | null;
    peerReconnecting?: boolean;
  }>({
    upKbps: 0,
    downKbps: 0,
    rttMs: null,
    lossPct: null,
    durationSec: 0,
    jitterMs: null,
    codec: null,
    iceState: "new",
    connState: "new",
    bytesSentTotal: 0,
    bytesRecvTotal: 0,
    isReconnecting: false,
    reconnectCountdown: null,
    peerReconnecting: false,
  });
  const [callEvents, setCallEvents] = useState<
    { t: number; msg: string; level: "info" | "warn" | "ok" | "err" }[]
  >([]);
  const callEventsRef = useRef<
    { t: number; msg: string; level: "info" | "warn" | "ok" | "err" }[]
  >([]);
  const pushCallEvent = useCallback(
    (msg: string, level: "info" | "warn" | "ok" | "err" = "info") => {
      const next = [
        ...callEventsRef.current,
        { t: Date.now(), msg, level },
      ].slice(-40);
      callEventsRef.current = next;
      setCallEvents(next);
      console.info(`[CallEvent][${level}] ${msg}`);
    },
    [],
  );
  const [incomingCall, setIncomingCall] = useState<IncomingCallPayload | null>(
    null,
  );
  const [desktopInlineNotifications, setDesktopInlineNotifications] = useState<
    DesktopInlineNotification[]
  >([]);

  // ── AUDIO DEVICE SELECTION ──
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>(
    [],
  );
  const [audioOutputDevices, setAudioOutputDevices] = useState<
    MediaDeviceInfo[]
  >([]);
  const [selectedAudioInput, setSelectedAudioInput] = useState<string>(
    () => localStorage.getItem("audio_input") ?? "",
  );
  const [selectedAudioOutput, setSelectedAudioOutput] = useState<string>(
    () => localStorage.getItem("audio_output") ?? "",
  );
  const [showDeviceSettings, setShowDeviceSettings] = useState(false);
  const deviceSettingsRef = useRef<HTMLDivElement>(null);
  const deviceSettingsBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showDeviceSettings) return;

    const handleOutsideClick = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        deviceSettingsRef.current &&
        !deviceSettingsRef.current.contains(target) &&
        deviceSettingsBtnRef.current &&
        !deviceSettingsBtnRef.current.contains(target)
      ) {
        setShowDeviceSettings(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowDeviceSettings(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showDeviceSettings]);
  const [noiseReduction, setNoiseReduction] = useState<boolean>(() => {
    const saved = localStorage.getItem("noise_reduction");
    return saved ? saved === "true" : true;
  });
  const noiseReductionRef = useRef<boolean>(noiseReduction);
  noiseReductionRef.current = noiseReduction;
  const [micVolume, setMicVolume] = useState<number>(() =>
    normalizeVolumeLevel(parseFloat(localStorage.getItem("mic_volume") ?? "1")),
  );
  const [speakerVolume, setSpeakerVolume] = useState<number>(() =>
    normalizeVolumeLevel(
      parseFloat(localStorage.getItem("speaker_volume") ?? "1"),
    ),
  );
  const [isMicTesting, setIsMicTesting] = useState(false);
  const rnnoiseAssetsRef = useRef<any>(null);
  const rnnoiseInitPromiseRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const initPurify = async () => {
      try {
        const response = await fetch(rnnoiseWasmUrl);
        const buffer = await response.arrayBuffer();
        const wasmModule = await WebAssembly.compile(buffer);
        rnnoiseAssetsRef.current = [
          RNNOISE_WORKLET_PUBLIC_URL,
          Promise.resolve(wasmModule),
        ];
        console.log("RNNoise (WASM Wrapper) Initialized!");
      } catch (err: any) {
        console.error("RNNoise init error:", err);
      }
    };
    rnnoiseInitPromiseRef.current = initPurify();
  }, []);

  // ── GROUP STATE ──
  const [chatMode, setChatMode] = useState<ChatMode>("user");
  const chatModeRef = useRef(chatMode);
  chatModeRef.current = chatMode;
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("all");
  const [mobileBottomTab, setMobileBottomTab] =
    useState<MobileBottomTab>("chats");
  const [isMobileChatOpen, setIsMobileChatOpen] = useState(false);
  const isMobileChatOpenRef = useRef(isMobileChatOpen);
  isMobileChatOpenRef.current = isMobileChatOpen;
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 768 : false,
  );
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");

  useEffect(() => {
    setShowEmojiPicker(false);
    setReplyingToMessage(null);
    setEditingMessage(null);
  }, [selectedUserId, selectedGroupId, chatMode]);
  const [groupMessages, setGroupMessages] = useState<GroupMessage[]>([]);
  const [isLoadingGroupMessages, setIsLoadingGroupMessages] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupMembers, setNewGroupMembers] = useState<string[]>([]);
  const [showAddGroupMembers, setShowAddGroupMembers] = useState(false);
  const [addMemberIds, setAddMemberIds] = useState<string[]>([]);
  const [showEditGroup, setShowEditGroup] = useState(false);
  const [editGroupName, setEditGroupName] = useState("");
  const [groupTypingUserId, setGroupTypingUserId] = useState<string | null>(
    null,
  );

  // ── GROUP CALL PARTICIPANTS ──
  const [groupCallParticipants, setGroupCallParticipants] = useState<
    { userId: string; speaking: boolean }[]
  >([]);
  const [groupActiveCallUsers, setGroupActiveCallUsers] = useState<
    Record<string, string[]>
  >({});
  const [participantVolumes, setParticipantVolumes] = useState<
    Record<string, number>
  >(() => {
    try {
      return JSON.parse(localStorage.getItem("participant_volumes") ?? "{}");
    } catch {
      return {};
    }
  });
  const participantVolumesRef = useRef<Record<string, number>>(participantVolumes);
  participantVolumesRef.current = participantVolumes;
  const [participantLatencyMs, setParticipantLatencyMs] = useState<
    Record<string, number>
  >({});
  const vadIntervalRef = useRef<number | null>(null);
  const wasSpeakingRef = useRef(false);
  // ── AUTO-ANSWER (AVTO-JAVOBGICH) STATE ──
  const [autoAnswerConfig, setAutoAnswerConfig] = useState<AutoAnswerConfig>(() => {
    try {
      const raw = localStorage.getItem("chat_auto_answer_config");
      if (raw) return { ...DEFAULT_AUTO_ANSWER_CONFIG, ...JSON.parse(raw) };
    } catch { }
    return DEFAULT_AUTO_ANSWER_CONFIG;
  });
  const autoAnswerConfigRef = useRef<AutoAnswerConfig>(autoAnswerConfig);
  autoAnswerConfigRef.current = autoAnswerConfig;
  const [isAutoAnswerModalOpen, setIsAutoAnswerModalOpen] = useState(false);
  const [autoAnswerAnchor, setAutoAnswerAnchor] = useState<{ top: number; right: number } | null>(null);
  const [isAddFriendOpen, setIsAddFriendOpen] = useState(false);
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<FriendRequestItem[]>([]);
  const [outgoingFriendRequests, setOutgoingFriendRequests] = useState<FriendRequestItem[]>([]);
  const autoAnswerTimerRef = useRef<number | null>(null);
  const isAutoAnsweringRef = useRef(false);

  // ── PROFILE PANEL: sits beside the chat when there is room, otherwise slides over it ──
  const [canDockPanel, setCanDockPanel] = useState(false);
  const setRightOpen = (open: boolean) => {
    setRightOpenState(open);
    if (canDockPanel) {
      try {
        localStorage.setItem("chat_profile_panel", open ? "1" : "0");
      } catch { }
    }
  };
  useEffect(() => {
    if (!canDockPanel) {
      setRightOpenState(false);
      return;
    }
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("chat_profile_panel");
    } catch { }
    setRightOpenState(saved !== "0");
  }, [canDockPanel]);

  const updateAutoAnswerConfig = useCallback((next: AutoAnswerConfig) => {
    setAutoAnswerConfig(next);
    autoAnswerConfigRef.current = next;
    try {
      localStorage.setItem("chat_auto_answer_config", JSON.stringify(next));
    } catch { }
  }, []);

  // ── AUTO-UPDATE STATE ──
  const [updateAvailable, setUpdateAvailable] = useState<{
    newVersion: string;
    notes: string;
  } | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateProgress, setUpdateProgress] = useState(0);
  const [updateSpeedMbps, setUpdateSpeedMbps] = useState<number | null>(null);
  const [appVersion, setAppVersion] = useState("...");
  const appVersionRef = useRef("...");
  const [autoUpdateEnabled, setAutoUpdateEnabled] = useState(
    () => localStorage.getItem("auto_update") !== "false",
  );
  const [silentAutoUpdateEnabled, setSilentAutoUpdateEnabled] = useState(
    () => localStorage.getItem("silent_auto_update") !== "false",
  );
  const [updateHistory, setUpdateHistory] = useState<UpdateHistoryEntry[]>([]);
  const [selectedUpdateVersion, setSelectedUpdateVersion] = useState("");
  const [isLoadingUpdateHistory, setIsLoadingUpdateHistory] = useState(false);
  const selectedUpdateHistoryItem = useMemo(
    () =>
      updateHistory.find((item) => item.version === selectedUpdateVersion) ??
      null,
    [selectedUpdateVersion, updateHistory],
  );

  const loadUpdateHistory = useCallback(async () => {
    setIsLoadingUpdateHistory(true);
    try {
      const result: any = await GetUpdateHistory();
      const versions: UpdateHistoryEntry[] = Array.isArray(result?.versions)
        ? result.versions
          .filter((item: any) => item && typeof item.version === "string")
          .map((item: any) => ({
            version: String(item.version),
            notes: typeof item.notes === "string" ? item.notes : "",
            releasedAt:
              typeof item.releasedAt === "string" ? item.releasedAt : "",
            isLatest: Boolean(item.isLatest),
          }))
        : [];

      setUpdateHistory(versions);
      setSelectedUpdateVersion((current) => {
        if (
          current &&
          versions.some((item: UpdateHistoryEntry) => item.version === current)
        ) {
          return current;
        }
        return versions[0]?.version ?? "";
      });
    } catch {
      setUpdateHistory([]);
      setSelectedUpdateVersion("");
    } finally {
      setIsLoadingUpdateHistory(false);
    }
  }, []);

  // ── RESIZABLE SIDEBAR ──
  const [sidebarWidth, setSidebarWidth] = useState<number>(() =>
    parseInt(localStorage.getItem("sidebar_width") ?? "340", 10),
  );
  useEffect(() => {
    // 300px panel + 4px handle, leaving at least 420px for the chat.
    const check = () =>
      setCanDockPanel(window.innerWidth > 768 && window.innerWidth - sidebarWidth - 304 >= 420);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [sidebarWidth]);
  const sidebarDragging = useRef(false);

  const socketRef = useRef<Socket | null>(null);
  const selectedUserIdRef = useRef("");
  const currentUserIdRef = useRef("");
  const selectedGroupIdRef = useRef("");
  const messagesRef = useRef<Message[]>([]);
  const groupMessagesRef = useRef<GroupMessage[]>([]);
  const usersRef = useRef<PublicUser[]>([]);
  const typingTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recordStartedAtRef = useRef<number>(0);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const waveformAnimRef = useRef<number>(0);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const callAnswerTimeoutRef = useRef<number | null>(null);
  const localCallStreamRef = useRef<MediaStream | null>(null);
  const localScreenStreamRef = useRef<MediaStream | null>(null);
  const remoteScreenStreamRef = useRef<MediaStream | null>(null);
  const isScreenSharingInFlightRef = useRef(false);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (callStatus !== "in-call") return;
    const localEl = localVideoRef.current;
    const localStream = isScreenSharing ? localScreenStreamRef.current : null;
    if (localEl && localEl.srcObject !== localStream) {
      localEl.srcObject = localStream;
      if (localStream) localEl.play().catch(() => { });
    }
    const remoteEl = remoteVideoRef.current;
    const remoteStream = isRemoteScreenSharing ? remoteScreenStreamRef.current : null;
    if (remoteEl && remoteEl.srcObject !== remoteStream) {
      remoteEl.srcObject = remoteStream;
      if (remoteStream) remoteEl.play().catch(() => { });
    }
  }, [callStatus, isScreenSharing, isRemoteScreenSharing]);

  // ── CALL RECORDING STATE & REFS ──
  const [isRecordingCall, setIsRecordingCall] = useState(false);
  const [callRecordDurationSec, setCallRecordDurationSec] = useState(0);
  const callRecorderRef = useRef<MediaRecorder | null>(null);
  const callRecordAudioCtxRef = useRef<AudioContext | null>(null);
  const callRecordStartedAtRef = useRef<number>(0);
  const callRecordTimerRef = useRef<number | null>(null);
  const isRecordingCallRef = useRef<boolean>(false);
  isRecordingCallRef.current = isRecordingCall;

  // ── LIVE CALL CAPTIONS (SUBTITLES) STATE & REFS ──
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [captionLang, setCaptionLang] = useState<"uz-UZ" | "ru-RU" | "en-US">("uz-UZ");
  const [activeCaptions, setActiveCaptions] = useState<CallCaptionItem[]>([]);
  const captionsEnabledRef = useRef(false);
  captionsEnabledRef.current = captionsEnabled;
  const captionLangRef = useRef<"uz-UZ" | "ru-RU" | "en-US">("uz-UZ");
  captionLangRef.current = captionLang;
  const peerWantsCaptionsRef = useRef(false);
  const speechRecognitionRef = useRef<any>(null);
  const isSpeechListeningRef = useRef(false);
  const captionsMapRef = useRef<Map<string, CallCaptionItem>>(new Map());

  const micGainNodeRef = useRef<GainNode | null>(null);
  const micAudioContextRef = useRef<AudioContext | null>(null);
  const micTestStreamRef = useRef<MediaStream | null>(null);
  const micTestAudioCtxRef = useRef<AudioContext | null>(null);
  const callStatusRef = useRef<CallStatus>("idle");
  const callMicMutedRef = useRef(false);
  const callPeerIdRef = useRef<string | null>(null);
  const callGroupIdRef = useRef<string | null>(null);
  const groupPeerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(
    new Map(),
  );
  const groupPeerStatsTimersRef = useRef<Map<string, number>>(new Map());
  const groupRemoteDescriptionSetRef = useRef<Map<string, boolean>>(new Map());
  const groupRemoteIceCandidatesBufferRef = useRef<
    Map<string, RTCIceCandidateInit[]>
  >(new Map());
  const groupRemoteAudioTracksRef = useRef<Map<string, MediaStreamTrack>>(
    new Map(),
  );
  const groupRemoteAudioStreamRef = useRef<MediaStream | null>(null);
  const groupParticipantAudiosRef = useRef<Map<string, HTMLAudioElement>>(
    new Map(),
  );
  const groupAudioContextRef = useRef<AudioContext | null>(null);
  const groupAudioDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(
    null,
  );
  const groupAudioMasterGainRef = useRef<GainNode | null>(null);
  const groupAudioSilentGainRef = useRef<GainNode | null>(null);
  const groupAudioNodesRef = useRef<
    Map<
      string,
      {
        source: MediaStreamAudioSourceNode;
        gain: GainNode;
        stream: MediaStream;
        track: MediaStreamTrack;
      }
    >
  >(new Map());
  const callDisconnectedTimerRef = useRef<number | null>(null);
  const callDisconnectDeadlineRef = useRef<number | null>(null);
  const peerReconnectingRef = useRef<boolean>(false);
  const [peerReconnecting, setPeerReconnecting] = useState<boolean>(false);
  const callStartTsRef = useRef<number>(0);
  const updatingPeerResumeRef = useRef<{ peerId: string; timestamp: number } | null>(null);
  const startCallRef = useRef<
    ((overridePeerId?: string, isUpdateResume?: boolean) => Promise<void>) | null
  >(null);
  const forceReconnectCallRef = useRef<(() => Promise<void>) | null>(null);
  const lastAutoReconnectAttemptRef = useRef<number>(0);
  // Last time THIS device had no internet / no socket during a call. Used to decide which side redials.
  const localNetLostAtRef = useRef<number>(0);
  const stopCallRef = useRef<
    ((keepRemoteState?: boolean, keepPersistentState?: boolean) => void) | null
  >(null);
  const autoResumeAttemptedRef = useRef<boolean>(false);
  const callStatsPrevRef = useRef<{
    ts: number;
    bytesSent: number;
    bytesRecv: number;
    packetsLost: number;
    packetsRecv: number;
  } | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const triggerDirectIceRestartRef = useRef<(() => Promise<void>) | null>(null);
  const iceRestartNeededRef = useRef<boolean>(false);
  const lastIceRestartTsRef = useRef<number>(0);
  const remoteIceCandidatesBufferRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteDescriptionSetRef = useRef<boolean>(false);
  const pendingOutboxQueueRef = useRef<
    Array<{
      id: string;
      chatMode: "user" | "group";
      targetId: string;
      event: string;
      payload: any;
    }>
  >([]);
  const isFlushingOutboxRef = useRef(false);
  const flushOutboxQueueRef = useRef<(() => Promise<void>) | null>(null);
  const googleAuthStateRef = useRef<string | null>(
    localStorage.getItem("pending_google_auth_state"),
  );
  const themeProfileImportInputRef = useRef<HTMLInputElement | null>(null);
  const googleAuthPollIntervalRef = useRef<number | null>(null);
  const googleAuthTimeoutRef = useRef<number | null>(null);
  const googleAuthPollInFlightRef = useRef(false);
  const stopGoogleLoginPollingFnRef = useRef<(clearState?: boolean) => void>(
    () => { },
  );
  const startGoogleLoginPollingFnRef = useRef<(state: string) => void>(
    () => { },
  );
  const pollGoogleLoginOnceFnRef = useRef<
    (stateOverride?: string) => Promise<boolean>
  >(async () => false);
  const isAppActiveRef = useRef(true);
  // Incoming-call notification waiting to be shown if the app goes to background while ringing.
  const pendingCallNotificationRef = useRef<{
    title: string;
    body: string;
    callerName: string;
  } | null>(null);
  // "Answer" pressed on the call notification while the app was closed: the offer arrives only after
  // the socket connects (server re-sends it), so answer it automatically then.
  const pendingNativeAnswerRef = useRef<{ callerId?: string; at: number } | null>(null);
  const mobileCallNotificationsReadyRef = useRef(false);
  const mobileMessageNotificationIdRef = useRef(300000);
  const mobileUpdateNotificationIdRef = useRef(910000);
  const autoUpdateTriggeredVersionRef = useRef<string | null>(null);
  const scrollHideTimerRef = useRef<number | null>(null);
  const notificationAudioCtxRef = useRef<AudioContext | null>(null);
  const lastDesktopNotifSoundAtRef = useRef(0);
  const desktopNotifTimersRef = useRef<number[]>([]);
  const pendingCallActionHandlerRef = useRef<
    (action: "accept" | "decline", userId?: string) => void
  >(() => { });

  selectedUserIdRef.current = selectedUserId;
  currentUserIdRef.current = currentUser?.id ?? "";
  callMicMutedRef.current = callMicMuted;
  selectedGroupIdRef.current = selectedGroupId;
  messagesRef.current = messages;
  groupMessagesRef.current = groupMessages;
  usersRef.current = users;
  callStatusRef.current = callStatus;
  callPeerIdRef.current = callPeerId;

  // ── Enumerate audio devices ──
  const enumerateAudioDevices = useCallback(async () => {
    try {
      // Stay passive here: just list devices.
      // Mic permission is requested only when a call or mic test actually needs it.
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((d) => d.kind === "audioinput");
      const outputs = devices.filter((d) => d.kind === "audiooutput");
      setAudioInputDevices(inputs);
      setAudioOutputDevices(outputs);

      // Selected output can become stale (USB/Bluetooth unplugged). Reset to default when missing.
      if (
        selectedAudioOutput &&
        !outputs.some((d) => d.deviceId === selectedAudioOutput)
      ) {
        setSelectedAudioOutput("");
        localStorage.removeItem("audio_output");
      }

      // Set defaults if not yet selected
      if (!selectedAudioInput && inputs.length > 0) {
        setSelectedAudioInput(inputs[0].deviceId);
      }
      if (!selectedAudioOutput && outputs.length > 0) {
        setSelectedAudioOutput(outputs[0].deviceId);
      }
    } catch (err) {
      console.error("Cannot enumerate audio devices:", err);
    }
  }, [selectedAudioInput, selectedAudioOutput]);

  // Listen for device changes
  useEffect(() => {
    navigator.mediaDevices.addEventListener(
      "devicechange",
      enumerateAudioDevices,
    );
    return () => {
      navigator.mediaDevices.removeEventListener(
        "devicechange",
        enumerateAudioDevices,
      );
    };
  }, [enumerateAudioDevices]);

  // Apply output device to <audio> elements
  useEffect(() => {
    const audio = remoteAudioRef.current;
    if (
      audio &&
      selectedAudioOutput &&
      typeof (audio as any).setSinkId === "function"
    ) {
      (audio as any).setSinkId(selectedAudioOutput).catch((err: Error) => {
        console.error("Cannot set audio output device:", err);
        setSelectedAudioOutput("");
        localStorage.removeItem("audio_output");
      });
    }
    groupParticipantAudiosRef.current.forEach((participantAudio) => {
      if (
        selectedAudioOutput &&
        typeof (participantAudio as any).setSinkId === "function"
      ) {
        (participantAudio as any)
          .setSinkId(selectedAudioOutput)
          .catch(() => { });
      }
    });
    const testAudio = document.getElementById("mic-test-audio") as HTMLAudioElement | null;
    if (testAudio && selectedAudioOutput && typeof (testAudio as any).setSinkId === "function") {
      (testAudio as any).setSinkId(selectedAudioOutput).catch(() => { });
    }
  }, [selectedAudioOutput]);

  // Apply speaker volume to remote audio elements (direct and group participants)
  useEffect(() => {
    const nextVolume = toMediaElementVolume(speakerVolume);
    const audio = remoteAudioRef.current;
    if (audio) audio.volume = nextVolume;
    const testAudio = document.getElementById("mic-test-audio") as HTMLAudioElement | null;
    if (testAudio) testAudio.volume = nextVolume;
    groupParticipantAudiosRef.current.forEach((participantAudio, uid) => {
      const userVol = (participantVolumes[uid] ?? 100) / 100;
      participantAudio.volume = Math.max(0, Math.min(1, userVol * nextVolume));
    });
  }, [speakerVolume, participantVolumes]);

  // ── Sidebar resize handler ──
  const handleSidebarMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      sidebarDragging.current = true;
      const startX = e.clientX;
      const startW = sidebarWidth;
      let lastW = startW;
      const onMove = (ev: MouseEvent) => {
        if (!sidebarDragging.current) return;
        lastW = Math.max(200, Math.min(600, startW + (ev.clientX - startX)));
        setSidebarWidth(lastW);
      };
      const onUp = () => {
        sidebarDragging.current = false;
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        localStorage.setItem("sidebar_width", String(lastW));
      };
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    },
    [sidebarWidth],
  );

  // Play call sounds based on status
  useEffect(() => {
    if (callStatus === "ringing") {
      startRingtone();
    } else if (callStatus === "calling") {
      startDialTone();
    } else {
      stopAllCallSounds();
    }
    return () => {
      stopAllCallSounds();
    };
  }, [callStatus]);

  // ── Call stats polling: bitrate up/down, RTT, packet loss, duration ──
  useEffect(() => {
    if (callStatus !== "in-call") {
      callStartTsRef.current = 0;
      callStatsPrevRef.current = null;
      setCallStats({
        upKbps: 0,
        downKbps: 0,
        rttMs: null,
        lossPct: null,
        durationSec: 0,
        jitterMs: null,
        codec: null,
        iceState: "new",
        connState: "new",
        bytesSentTotal: 0,
        bytesRecvTotal: 0,
        isReconnecting: false,
      });
      return;
    }
    if (!callStartTsRef.current) callStartTsRef.current = Date.now();

    const tick = async () => {
      try {
        const peers: RTCPeerConnection[] = [];
        if (peerConnectionRef.current) peers.push(peerConnectionRef.current);
        groupPeerConnectionsRef.current.forEach((pc) => peers.push(pc));
        if (peers.length === 0) {
          if (callGroupIdRef.current) {
            setCallStats((prev) => ({
              ...prev,
              upKbps: 0,
              downKbps: 0,
              rttMs: null,
              lossPct: null,
              jitterMs: null,
              iceState: "new",
              connState: "new",
              isReconnecting: false,
            }));
          }
          return;
        }

        let bytesSent = 0;
        let bytesRecv = 0;
        let packetsLost = 0;
        let packetsRecv = 0;
        let rttSec: number | null = null;
        let jitterSec: number | null = null;
        const codecHolder: { mime: string | null } = { mime: null };
        const codecMap = new Map<string, string>();

        for (const pc of peers) {
          const stats = await pc.getStats();
          stats.forEach((r: any) => {
            if (r.type === "codec" && r.mimeType)
              codecMap.set(r.id, r.mimeType);
          });
          stats.forEach((r: any) => {
            if (r.type === "outbound-rtp" && r.kind === "audio") {
              if (typeof r.bytesSent === "number") bytesSent += r.bytesSent;
            }
            if (r.type === "inbound-rtp" && r.kind === "audio") {
              if (typeof r.bytesReceived === "number")
                bytesRecv += r.bytesReceived;
              if (typeof r.packetsLost === "number")
                packetsLost += r.packetsLost;
              if (typeof r.packetsReceived === "number")
                packetsRecv += r.packetsReceived;
              if (
                typeof r.jitter === "number" &&
                (jitterSec == null || r.jitter > jitterSec)
              )
                jitterSec = r.jitter;
              if (!codecHolder.mime && r.codecId && codecMap.has(r.codecId))
                codecHolder.mime = codecMap.get(r.codecId) ?? null;
            }
            if (
              r.type === "candidate-pair" &&
              r.state === "succeeded" &&
              (r.nominated || r.selected)
            ) {
              if (typeof r.currentRoundTripTime === "number")
                rttSec = r.currentRoundTripTime;
            }
            if (
              rttSec == null &&
              r.type === "remote-inbound-rtp" &&
              typeof r.roundTripTime === "number"
            ) {
              rttSec = r.roundTripTime;
            }
          });
        }

        const now = Date.now();
        const prev = callStatsPrevRef.current;
        let upKbps = 0;
        let downKbps = 0;
        if (prev) {
          const dt = (now - prev.ts) / 1000;
          if (dt > 0) {
            upKbps = Math.max(
              0,
              ((bytesSent - prev.bytesSent) * 8) / 1000 / dt,
            );
            downKbps = Math.max(
              0,
              ((bytesRecv - prev.bytesRecv) * 8) / 1000 / dt,
            );
          }
        }
        callStatsPrevRef.current = {
          ts: now,
          bytesSent,
          bytesRecv,
          packetsLost,
          packetsRecv,
        };

        const totalRecv = packetsRecv + packetsLost;
        const lossPct = totalRecv > 0 ? (packetsLost / totalRecv) * 100 : null;
        const durationSec = Math.floor((now - callStartTsRef.current) / 1000);

        const isGroupCall = Boolean(callGroupIdRef.current);
        const primaryIceState = peers[0]?.iceConnectionState ?? "new";
        const primaryConnState = peers[0]?.connectionState ?? "new";

        const isIceConnected = peers.some(
          (pc) =>
            pc.iceConnectionState === "connected" ||
            pc.iceConnectionState === "completed",
        );
        const isConnDisconnected =
          primaryIceState === "disconnected" ||
          primaryIceState === "failed" ||
          primaryConnState === "disconnected" ||
          primaryConnState === "failed";
        const isSocketOk = socketRef.current ? socketRef.current.connected : true;
        const isOnline = navigator.onLine;
        if (!isSocketOk || !isOnline) {
          localNetLostAtRef.current = Date.now();
        }

        // Aniq uzilish holati (internet yo'q, socket uzilgan, ICE uzilgan yoki suhbatdosh uzilgan)
        const hasActiveDisconnection =
          !isSocketOk ||
          !isOnline ||
          (!isGroupCall && isConnDisconnected) ||
          peerReconnectingRef.current;

        // In-call paytida 2 daqiqalik (120 soniya) qat'iy muhlat (deadline) tizimi:
        // Internet yoki aloqa uzilib qolsa, cheksiz aylanib turmaydi, 2 daqiqadan so'ng to'xtatiladi.
        if (callStatusRef.current === "in-call" && !isGroupCall) {
          if (hasActiveDisconnection) {
            if (callDisconnectDeadlineRef.current === null) {
              callDisconnectDeadlineRef.current = Date.now() + 120000;
              console.warn(
                "[WebRTC Watchdog] Disconnection detected — started 120s deadline timer",
              );
            }
            const remaining = Math.max(
              0,
              Math.ceil((callDisconnectDeadlineRef.current - Date.now()) / 1000),
            );
            if (remaining <= 0) {
              console.error(
                "[WebRTC Watchdog] 120s deadline expired without reconnection — terminating call",
              );
              callDisconnectDeadlineRef.current = null;
              peerReconnectingRef.current = false;
              setPeerReconnecting(false);
              stopCall(false);
              toast.error(
                "Aloqa 2 daqiqa ichida tiklanmadi. Qo'ng'iroq tugatildi.",
                { id: "call-timeout", duration: 6000 },
              );
              return;
            }

            // AUTO-RECONNECT FALLBACK:
            // Agar internet bor bo'lsa (isSocketOk && isOnline), lekin ICE hali ham disconnected/failed bo'lsa
            // va 8 soniyadan ortiq vaqt o'tgan bo'lsa, o'lik peer'ni kutib o'tirmasdan avtomatik yangidan ulaymiz!
            const elapsedDisconnected = 120 - remaining;
            // Faqat bitta taraf qayta qo'ng'iroq qiladi (aks holda ikkala taraf bir vaqtda redial qilib,
            // offline odamga befoyda "calling" yuboradi va 30s dan keyin qo'ng'iroqni butunlay o'ldiradi):
            //  - o'zi internetini yo'qotgan taraf → 8s dan keyin redial qiladi (u qaytganini biladi);
            //  - internet doim bor bo'lgan taraf → suhbatdosh o'zi qaytib redial qilishini kutadi.
            //    Ikkala taraf ham online bo'lsa (faqat ICE uzilgan), kichik userId'li taraf 25s dan keyin redial qiladi.
            //  - server "peer-reconnecting" desa (suhbatdosh socket'i uzilgan) → umuman redial qilmaymiz.
            const disconnectStartedAt = Date.now() - elapsedDisconnected * 1000;
            const lostOwnNetwork = localNetLostAtRef.current >= disconnectStartedAt - 5000;
            const myId = currentUserIdRef.current;
            const peerId = callPeerIdRef.current;
            const isTieBreaker = !myId || !peerId || myId < peerId;
            const mayRedial =
              !peerReconnectingRef.current && (lostOwnNetwork || isTieBreaker);
            const redialAfterSec = lostOwnNetwork ? 8 : 25;
            if (
              isSocketOk &&
              isOnline &&
              mayRedial &&
              elapsedDisconnected >= redialAfterSec &&
              Date.now() - lastAutoReconnectAttemptRef.current > 15000
            ) {
              lastAutoReconnectAttemptRef.current = Date.now();
              console.warn(
                `[WebRTC Watchdog] Internet is connected but ICE remains ${primaryIceState} after ${elapsedDisconnected}s. Triggering clean auto-reconnect!`,
              );
              void forceReconnectCallRef.current?.();
            }
          } else {
            // Aloqa to'liq tiklangan: ICE connected/completed va socket connected va peer uzilmagan
            if (callDisconnectDeadlineRef.current !== null) {
              console.info(
                "[WebRTC Watchdog] Connection fully restored — cancelled deadline timer",
              );
              callDisconnectDeadlineRef.current = null;
              peerReconnectingRef.current = false;
              setPeerReconnecting(false);
              toast.success("Aloqa tiklandi!", {
                id: "call-reconnected",
                duration: 3000,
              });
            }
          }
        } else {
          callDisconnectDeadlineRef.current = null;
        }

        const reconnectCountdown = callDisconnectDeadlineRef.current
          ? Math.max(
            0,
            Math.ceil((callDisconnectDeadlineRef.current - Date.now()) / 1000),
          )
          : null;

        // In a group call: reconnection is ONLY relevant if the user's socket or internet is down.
        // In a direct call: reconnection is when socket/net is down, or an established connection disconnected/failed.
        const isReconnecting = isGroupCall
          ? !isSocketOk || !isOnline
          : hasActiveDisconnection;

        // When internet or socket is down, or direct call connection actually dropped
        if (!isSocketOk || !isOnline || (!isGroupCall && isConnDisconnected)) {
          upKbps = 0;
          downKbps = 0;
          rttSec = null;
        }

        // WebRTC Auto-Heal Watchdog: if traffic stalled (down=0 or disconnected) during active call
        if (
          !isGroupCall &&
          callStatusRef.current === "in-call" &&
          durationSec > 6 &&
          isSocketOk &&
          isOnline &&
          // Suhbatdosh offline bo'lsa ICE restart befoyda — u qaytganda "peer-reconnected" restart qiladi.
          !peerReconnectingRef.current
        ) {
          const isStalled = isConnDisconnected || (downKbps === 0 && durationSec > 8);
          const timeSinceRestart = now - lastIceRestartTsRef.current;
          if (isStalled && timeSinceRestart > 10000) {
            console.warn(
              "[WebRTC Auto-Heal] Traffic stalled (down=0 or ICE disconnected). Triggering auto ICE restart...",
            );
            void triggerDirectIceRestartRef.current?.();
            const audio = remoteAudioRef.current;
            if (audio && (audio.paused || audio.readyState < 2)) {
              audio.play().catch(() => { });
            }
          }
        }

        setCallStats({
          upKbps: Math.round(upKbps * 10) / 10,
          downKbps: Math.round(downKbps * 10) / 10,
          rttMs: rttSec != null ? Math.round(rttSec * 1000) : null,
          lossPct: lossPct != null ? Math.round(lossPct * 100) / 100 : null,
          durationSec,
          jitterMs:
            jitterSec != null ? Math.round((jitterSec as number) * 1000) : null,
          codec: codecHolder.mime
            ? codecHolder.mime.replace(/^audio\//, "")
            : null,
          iceState: primaryIceState,
          connState: primaryConnState,
          bytesSentTotal: bytesSent,
          bytesRecvTotal: bytesRecv,
          isReconnecting,
          reconnectCountdown,
          peerReconnecting: peerReconnectingRef.current,
        });
      } catch {
        // ignore transient getStats errors
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [callStatus]);

  // ── Auto ICE probe on app start (once per session, cached in localStorage) ──
  useEffect(() => {
    const cached = loadIceProbeResults();
    const cachedAt = Number(localStorage.getItem("ice_probe_at") || "0");
    const ageMs = Date.now() - cachedAt;
    if (cached.length > 0 && ageMs < 6 * 60 * 60 * 1000) {
      console.info(
        `[ICE-Probe] Cached natija ishlatildi (${Math.round(ageMs / 60000)}m oldin)`,
        cached,
      );
      return;
    }
    setIceProbing(true);
    probeAllIceServers()
      .then((res) => {
        setIceProbeResults(res);
        localStorage.setItem("ice_probe_at", String(Date.now()));
        const okCount = res.filter((r) => r.ok).length;
        if (okCount === 0) {
          toast.error(
            "Hech qaysi ICE server ishlamadi! Internet/firewall tekshiring.",
          );
        } else {
          console.info(`[ICE-Probe] ${okCount}/${res.length} server ishlaydi`);
        }
      })
      .finally(() => setIceProbing(false));
  }, []);

  const activeUser = useMemo(
    () => (users ?? []).find((item) => item.id === selectedUserId) ?? null,
    [users, selectedUserId],
  );

  const activeGroup = useMemo(
    () => (groups ?? []).find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId],
  );

  const activeUsersInSelectedGroupCall = useMemo(() => {
    if (!selectedGroupId) return [] as string[];
    return groupActiveCallUsers[selectedGroupId] ?? [];
  }, [groupActiveCallUsers, selectedGroupId]);

  const joinableActiveGroupUserIds = useMemo(() => {
    const me = currentUser?.id;
    return activeUsersInSelectedGroupCall.filter((userId) => userId !== me);
  }, [activeUsersInSelectedGroupCall, currentUser?.id]);

  const myGroupRole = useMemo<GroupRole | null>(() => {
    if (!activeGroup || !currentUser) return null;
    return (
      activeGroup.members?.find((member) => member.userId === currentUser.id)
        ?.role ?? null
    );
  }, [activeGroup, currentUser]);

  const canManageGroupMembers =
    myGroupRole === "OWNER" || myGroupRole === "ADMIN";
  const canAssignGroupAdmins = myGroupRole === "OWNER";

  useEffect(() => {
    setEditGroupName(activeGroup?.name ?? "");
  }, [activeGroup?.id, activeGroup?.name]);

  const isWails = isWailsRuntime;
  const updateActionLabel = isNativeMobileRuntime ? "Install Update" : "Update";

  // ── AUTO-SCROLL TO BOTTOM ──
  const scrollToBottom = useCallback((smooth = false) => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView(
        smooth ? { behavior: "smooth" } : undefined,
      );
    }, 50);
  }, []);

  // Scroll when messages change (new message received/sent)
  useEffect(() => {
    if (messages.length > 0) scrollToBottom(true);
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (groupMessages.length > 0) scrollToBottom(true);
  }, [groupMessages, scrollToBottom]);

  // Scroll when switching to a different chat
  useEffect(() => {
    scrollToBottom();
  }, [selectedUserId, scrollToBottom]);
  useEffect(() => {
    scrollToBottom();
  }, [selectedGroupId, scrollToBottom]);

  // Desktop UX: focus composer after chat selection.
  useEffect(() => {
    if (isMobileViewport || !token || appLocked) return;
    const hasSelectedChat =
      chatMode === "group" ? Boolean(selectedGroupId) : Boolean(selectedUserId);
    if (!hasSelectedChat) return;

    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [
    selectedUserId,
    selectedGroupId,
    chatMode,
    isMobileViewport,
    token,
    appLocked,
  ]);

  useEffect(() => {
    let browserFinishedHandle: PluginListenerHandle | undefined;
    let appResumeHandle: PluginListenerHandle | undefined;
    let appUrlOpenHandle: PluginListenerHandle | undefined;

    const resumeGoogleAuth = (stateOverride?: string | null) => {
      const nextState = stateOverride ?? googleAuthStateRef.current;
      if (nextState) {
        const startedAtRaw = localStorage.getItem(
          GOOGLE_AUTH_STATE_STARTED_AT_KEY,
        );
        const startedAt = startedAtRaw ? Number(startedAtRaw) : NaN;
        if (
          !Number.isFinite(startedAt) ||
          Date.now() - startedAt > GOOGLE_AUTH_STATE_TTL_MS
        ) {
          stopGoogleLoginPollingFnRef.current();
          setGoogleAuthLoading(false);
          return;
        }
        if (stateOverride && stateOverride !== googleAuthStateRef.current) {
          startGoogleLoginPollingFnRef.current(stateOverride);
        }
        setGoogleAuthLoading(true);
        void pollGoogleLoginOnceFnRef.current(nextState);
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden) {
        resumeGoogleAuth();
      }
    };

    if (googleAuthStateRef.current && !token && !currentUser) {
      const startedAtRaw = localStorage.getItem(
        GOOGLE_AUTH_STATE_STARTED_AT_KEY,
      );
      const startedAt = startedAtRaw ? Number(startedAtRaw) : NaN;
      if (
        !Number.isFinite(startedAt) ||
        Date.now() - startedAt > GOOGLE_AUTH_STATE_TTL_MS
      ) {
        stopGoogleLoginPollingFnRef.current();
        setGoogleAuthLoading(false);
      } else {
        setGoogleAuthLoading(true);
        startGoogleLoginPollingFnRef.current(googleAuthStateRef.current);
        void pollGoogleLoginOnceFnRef.current(googleAuthStateRef.current);
      }
    }

    if (isNativeMobileRuntime) {
      Browser.addListener("browserFinished", resumeGoogleAuth)
        .then((handle) => {
          browserFinishedHandle = handle;
        })
        .catch(() => { });

      CapacitorApp.addListener("resume", resumeGoogleAuth)
        .then((handle) => {
          appResumeHandle = handle;
        })
        .catch(() => { });

      CapacitorApp.addListener("appUrlOpen", ({ url }) => {
        if (
          !url ||
          !url
            .toLowerCase()
            .startsWith(MOBILE_GOOGLE_AUTH_RETURN_TO.toLowerCase())
        ) {
          return;
        }
        try {
          const deepLinkUrl = new URL(url);
          resumeGoogleAuth(deepLinkUrl.searchParams.get("state"));
        } catch {
          resumeGoogleAuth();
        }
      })
        .then((handle) => {
          appUrlOpenHandle = handle;
        })
        .catch(() => { });
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stopGoogleLoginPollingFnRef.current(false);
      void browserFinishedHandle?.remove();
      void appResumeHandle?.remove();
      void appUrlOpenHandle?.remove();
    };
  }, [currentUser, token]);

  // ── NIGHT MODE EFFECT ──
  // (useThemeSettings hook ichiga ko'chirildi)

  const updateSpeedLabel = useMemo(() => {
    if (updateSpeedMbps === null) return "";
    const mbps = Math.max(0, updateSpeedMbps);
    const mbyte = mbps / 8;
    return ` · ${mbps.toFixed(2)} Mbit/s (${mbyte.toFixed(2)} MB/s)`;
  }, [updateSpeedMbps]);

  useEffect(() => {
    const root = document.documentElement;
    const markScrolling = () => {
      root.classList.add("scroll-active");
      if (scrollHideTimerRef.current) {
        window.clearTimeout(scrollHideTimerRef.current);
      }
      scrollHideTimerRef.current = window.setTimeout(() => {
        root.classList.remove("scroll-active");
      }, 900);
    };

    const passiveCapture: AddEventListenerOptions = {
      passive: true,
      capture: true,
    };
    const capture: AddEventListenerOptions = { capture: true };
    document.addEventListener("scroll", markScrolling, passiveCapture);
    document.addEventListener("wheel", markScrolling, passiveCapture);
    document.addEventListener("touchmove", markScrolling, passiveCapture);
    document.addEventListener("keydown", markScrolling, capture);
    document.addEventListener("mousedown", markScrolling, capture);

    return () => {
      if (scrollHideTimerRef.current) {
        window.clearTimeout(scrollHideTimerRef.current);
        scrollHideTimerRef.current = null;
      }
      root.classList.remove("scroll-active");
      document.removeEventListener("scroll", markScrolling, true);
      document.removeEventListener("wheel", markScrolling, true);
      document.removeEventListener("touchmove", markScrolling, true);
      document.removeEventListener("keydown", markScrolling, true);
      document.removeEventListener("mousedown", markScrolling, true);
    };
  }, []);

  useEffect(() => {
    GetAppVersionInfo()
      .then((v: string) => {
        setAppVersion(v);
        appVersionRef.current = v;
      })
      .catch(() => { });

    const runUpdateCheck = () => {
      if (localStorage.getItem("auto_update") !== "false") {
        CheckForUpdate()
          .then((result: any) => {
            if (result?.available) {
              const isSilentAuto = isWails && localStorage.getItem("silent_auto_update") !== "false";
              if (!isSilentAuto) {
                setUpdateAvailable({
                  newVersion: result.newVersion,
                  notes: result.notes || "",
                });
              }
            }
          })
          .catch(() => { });
      }
    };

    runUpdateCheck();

    const handleVisibility = () => {
      if (!document.hidden) runUpdateCheck();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  // ── LOAD STARTUP STATE & SYNC CLOSE-TO-TRAY ──
  useEffect(() => {
    if (isWails) {
      GetStartupEnabled()
        .then(setStartupEnabledState)
        .catch(() => { });
      // Sync close-to-tray setting with Wails backend
      const savedCloseToTray =
        localStorage.getItem("close_to_tray") !== "false";
      SetCloseToTray(savedCloseToTray).catch(() => { });
      SetStartupLaunchMinimized(launchMinimizedOnStartup).catch(() => { });

      // ── AUTO-UPDATE CHECK ──
      GetAppVersionInfo()
        .then((v: string) => {
          setAppVersion(v);
          appVersionRef.current = v;
        })
        .catch(() => { });
      void loadUpdateHistory();
    }
  }, [isWails, loadUpdateHistory]);

  // ── CLEANUP CALL ON WINDOW CLOSE ──
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (
        callStatusRef.current !== "idle" &&
        socketRef.current &&
        callPeerIdRef.current
      ) {
        socketRef.current.emit("call:end", {
          recipientId: callPeerIdRef.current,
          reason: "window-unload",
        });
      }
      silentCallCleanup(
        peerConnectionRef,
        localCallStreamRef,
        localScreenStreamRef,
      );
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // ── SIMPLE PASSCODE HASH ── (useAppLock hook ichida)
  const toggleStartup = async () => {
    if (!isWails) return;
    const next = !startupEnabled;
    try {
      const result = await SetStartupEnabled(next, launchMinimizedOnStartup);
      setStartupEnabledState(result);
      toast.success(
        next ? "Launch at startup enabled" : "Launch at startup disabled",
      );
    } catch {
      toast.error("Settings error");
    }
  };

  const toggleLaunchMinimizedOnStartup = async () => {
    if (!isWails) return;
    const next = !launchMinimizedOnStartup;
    setLaunchMinimizedOnStartup(next);
    localStorage.setItem("launch_minimized_on_startup", String(next));
    try {
      const result = await SetStartupLaunchMinimized(next);
      if (startupEnabled) {
        setStartupEnabledState(await SetStartupEnabled(true, next));
      }
      toast.success(
        result
          ? next
            ? "Startup will open minimized"
            : "Startup will open normally"
          : "Settings error",
      );
    } catch {
      toast.error("Settings error");
    }
  };

  // saveMessage = forward to self-chat (handled inline in save button)
  // isMessageSaved / unsaveMessage no longer needed (old localStorage approach)

  const applySession = useCallback((nextToken: string, user: PublicUser) => {
    persistToken(nextToken);
    void SaveMonitorAuth(nextToken, API_URL);
    setToken(nextToken);
    setCurrentUser(user);
    setIsSessionBootstrapping(false);
    setSessionBootstrapError(null);
  }, []);

  const clearSession = useCallback(() => {
    if (isNativeMobileRuntime) {
      const savedPushToken = localStorage.getItem(MOBILE_PUSH_TOKEN_KEY);
      if (savedPushToken) {
        api
          .delete("/users/push-token", { data: { token: savedPushToken } })
          .catch(() => { });
        localStorage.removeItem(MOBILE_PUSH_TOKEN_KEY);
      }
    }

    persistToken(null);
    void ClearMonitorAuth();
    setToken(null);
    setCurrentUser(null);
    setIsSessionBootstrapping(false);
    setSessionBootstrapError(null);
    setUsers([]);
    setSelectedUserId("");
    setMessages([]);
    setGroups([]);
    setSelectedGroupId("");
    setGroupMessages([]);
    setChatMode("user");
    setSidebarTab("contacts");
    disconnectSocket(socketRef);
  }, []);

  useEffect(() => {
    if (!token) {
      setIsSessionBootstrapping(false);
      setSessionBootstrapError(null);
      return;
    }

    setIsSessionBootstrapping(true);
    setSessionBootstrapError(null);
  }, [token]);

  useEffect(() => {
    const handleAuthExpired = (event: Event) => {
      const customEvent = event as CustomEvent<{ message?: string }>;
      const msg =
        customEvent.detail?.message ||
        "Sessiya eskirgan yoki bekor qilingan. Iltimos, qaytadan kiring.";
      toast.error(msg);
      clearSession();
    };

    window.addEventListener("chat:auth:expired", handleAuthExpired);
    return () => {
      window.removeEventListener("chat:auth:expired", handleAuthExpired);
    };
  }, [clearSession]);

  // ── GOOGLE SIGN-IN (Browser-based OAuth2 flow) ──
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);

  const clearPendingGoogleAuthState = useCallback(() => {
    googleAuthStateRef.current = null;
    localStorage.removeItem("pending_google_auth_state");
    localStorage.removeItem(GOOGLE_AUTH_STATE_STARTED_AT_KEY);
  }, []);

  const stopGoogleLoginPolling = useCallback(
    (clearState = true) => {
      if (googleAuthPollIntervalRef.current) {
        window.clearInterval(googleAuthPollIntervalRef.current);
        googleAuthPollIntervalRef.current = null;
      }
      if (googleAuthTimeoutRef.current) {
        window.clearTimeout(googleAuthTimeoutRef.current);
        googleAuthTimeoutRef.current = null;
      }
      googleAuthPollInFlightRef.current = false;
      if (clearState) {
        clearPendingGoogleAuthState();
      }
    },
    [clearPendingGoogleAuthState],
  );

  const completeGoogleLogin = useCallback(
    (nextToken: string, user: PublicUser) => {
      stopGoogleLoginPolling();
      applySession(nextToken, user);
      toast.success("Google orqali kirildi!");
      setGoogleAuthLoading(false);
    },
    [applySession, stopGoogleLoginPolling],
  );

  const pollGoogleLoginOnce = useCallback(
    async (stateOverride?: string) => {
      const state = stateOverride ?? googleAuthStateRef.current;
      if (!state || googleAuthPollInFlightRef.current) {
        return false;
      }

      googleAuthPollInFlightRef.current = true;
      try {
        const pollResp = await api.get<{
          ready: boolean;
          token?: string;
          user?: PublicUser;
          expired?: boolean;
        }>(`/auth/google/poll?state=${state}`);
        if (pollResp.data.ready && pollResp.data.token && pollResp.data.user) {
          completeGoogleLogin(pollResp.data.token, pollResp.data.user);
          return true;
        }
        if (pollResp.data.expired) {
          stopGoogleLoginPolling();
          setGoogleAuthLoading(false);
          toast.error("Vaqt tugadi. Qayta urinib ko'ring.");
        }
        return false;
      } catch {
        return false;
      } finally {
        googleAuthPollInFlightRef.current = false;
      }
    },
    [completeGoogleLogin, stopGoogleLoginPolling],
  );

  const startGoogleLoginPolling = useCallback(
    (state: string) => {
      googleAuthStateRef.current = state;
      localStorage.setItem("pending_google_auth_state", state);
      localStorage.setItem(
        GOOGLE_AUTH_STATE_STARTED_AT_KEY,
        String(Date.now()),
      );

      if (googleAuthPollIntervalRef.current) {
        window.clearInterval(googleAuthPollIntervalRef.current);
      }
      googleAuthPollIntervalRef.current = window.setInterval(() => {
        void pollGoogleLoginOnce(state);
      }, 1500);

      if (googleAuthTimeoutRef.current) {
        window.clearTimeout(googleAuthTimeoutRef.current);
      }
      googleAuthTimeoutRef.current = window.setTimeout(
        () => {
          if (googleAuthStateRef.current === state) {
            stopGoogleLoginPolling();
            setGoogleAuthLoading(false);
            toast.error("Google login vaqti tugadi.");
          }
        },
        2 * 60 * 1000,
      );
    },
    [pollGoogleLoginOnce, stopGoogleLoginPolling],
  );

  const startGoogleLogin = useCallback(async () => {
    setGoogleAuthLoading(true);
    stopGoogleLoginPolling();
    try {
      const resp = await api.get<{ url: string; state: string }>(
        "/auth/google/desktop",
        {
          params: isNativeMobileRuntime
            ? { returnTo: MOBILE_GOOGLE_AUTH_RETURN_TO }
            : undefined,
        },
      );
      const { url, state } = resp.data;
      startGoogleLoginPolling(state);
      BrowserOpenURL(url);
      void pollGoogleLoginOnce(state);
    } catch (error) {
      toast.error(readAxiosMessage(error, "Google login xatolik."));
      setGoogleAuthLoading(false);
      stopGoogleLoginPolling();
    }
  }, [pollGoogleLoginOnce, startGoogleLoginPolling, stopGoogleLoginPolling]);

  const handleUpdateInstall = useCallback(
    async (targetVersion = "", allowSameVersion = false) => {
      // ⚠️ DO NOT drop call here! User can continue talking while downloading!
      setIsUpdating(true);
      setUpdateProgress(0);
      setUpdateSpeedMbps(null);
      if (callStatusRef.current !== "idle") {
        toast("Yangilanish yuklab olinmoqda... Qo'ng'iroq davom etadi.");
      }
      try {
        const result: any = await DownloadAndUpdate(
          targetVersion,
          allowSameVersion,
          (progress) => setUpdateProgress(progress),
        );
        if (result?.needPermission) {
          toast("Ilovani yangilash uchun noma'lum manbalardan o'rnatish ruxsatini bering va qayting", { duration: 6000 });
          setIsUpdating(false);
          return;
        }
        if (result?.external) {
          setIsUpdating(false);
          setUpdateProgress(0);
          setUpdateSpeedMbps(null);
          setUpdateAvailable(null);
          toast.success("APK yuklab olish ochildi. O'rnatib yangilang.");
          return;
        }
        if (result?.installing || isNativeMobileRuntime) {
          setIsUpdating(false);
          setUpdateProgress(100);
          setUpdateAvailable(null);
          toast.success("O'rnatish oynasi ochildi. 'O'rnatish'ni bosing.");
          return;
        }
        if (!result?.success) {
          toast.error("Update error: " + (result?.error || "Unknown error"));
          setIsUpdating(false);
          setUpdateProgress(0);
          setUpdateSpeedMbps(null);
          return;
        }

        // ✅ Download complete! Disconnect right before install & save state for auto-recall
        if (callStatusRef.current !== "idle") {
          const peerId = callPeerIdRef.current;
          const groupId = callGroupIdRef.current;
          if (peerId) {
            saveActiveCallState({
              peerId,
              type: groupId ? "group" : "direct",
              startedAt: Date.now(),
              lastTickAt: Date.now(),
            });
            if (socketRef.current) {
              if (groupId) {
                socketRef.current.emit("group:call:leave", { groupId });
              } else {
                socketRef.current.emit("call:end", {
                  recipientId: peerId,
                  reason: "update_restart",
                });
              }
            }
          }
          stopCallRef.current?.(true, true);
          toast("Ilova yangilanmoqda va qayta ishga tushmoqda. Qo'ng'iroq qayta ulanadi...");
        }
      } catch {
        toast.error("Update error");
        setIsUpdating(false);
        setUpdateProgress(0);
        setUpdateSpeedMbps(null);
      }
    },
    [],
  );

  // ── USER ACTIVITY TRACKING FOR IDLE / TRAY / SMART READ RECEIPTS ──
  const lastUserActivityRef = useRef(Date.now());
  const isSilentUpdatingRef = useRef(false);
  const pendingReadSenderIdsRef = useRef<Set<string>>(new Set());
  const pendingSeenGroupIdsRef = useRef<Set<string>>(new Set());
  const checkPendingReadsOnActivityRef = useRef<() => void>(() => { });
  const IDLE_READ_TIMEOUT_MS = 25000; // 25 seconds OS / user idle threshold

  useEffect(() => {
    const markActivity = () => {
      lastUserActivityRef.current = Date.now();
      checkPendingReadsOnActivityRef.current();
    };
    window.addEventListener("mousemove", markActivity, { passive: true });
    window.addEventListener("mousedown", markActivity, { passive: true });
    window.addEventListener("keydown", markActivity, { passive: true });
    window.addEventListener("click", markActivity, { passive: true });
    window.addEventListener("wheel", markActivity, { passive: true });
    window.addEventListener("touchstart", markActivity, { passive: true });
    window.addEventListener("focus", markActivity, { passive: true });
    return () => {
      window.removeEventListener("mousemove", markActivity);
      window.removeEventListener("mousedown", markActivity);
      window.removeEventListener("keydown", markActivity);
      window.removeEventListener("click", markActivity);
      window.removeEventListener("wheel", markActivity);
      window.removeEventListener("touchstart", markActivity);
      window.removeEventListener("focus", markActivity);
    };
  }, []);

  const runSilentBackgroundUpdate = useCallback(async () => {
    if (!isWails) return;
    if (localStorage.getItem("auto_update") === "false") return;
    if (localStorage.getItem("silent_auto_update") === "false") return;
    if (isSilentUpdatingRef.current || isUpdating) return;

    // Safety checks: NEVER disrupt during an active call, voice recording, or active upload
    if (callStatusRef.current !== "idle") return;
    if (isRecordingVoiceRef.current) return;
    if (isSending || pendingAttachments.length > 0) return;

    // Condition: Window is hidden in tray OR user has been idle for >= 3 minutes
    const isHiddenInTray = document.hidden;
    const isIdle = Date.now() - lastUserActivityRef.current >= 3 * 60 * 1000;
    if (!isHiddenInTray && !isIdle) return;

    try {
      const result: any = await CheckForUpdate();
      if (result?.available && result.newVersion) {
        if (
          callStatusRef.current !== "idle" ||
          isRecordingVoiceRef.current ||
          isSilentUpdatingRef.current
        ) {
          return;
        }

        isSilentUpdatingRef.current = true;
        console.log(
          `[SilentAutoUpdate] App is in tray or idle. Installing v${result.newVersion} silently in background...`,
        );

        // Silent background update: NO UpdateModal, NO intrusive popups, restarts minimized into tray!
        await DownloadAndUpdateSilent(result.newVersion, false);
      }
    } catch (err) {
      console.warn("[SilentAutoUpdate] Error during background check:", err);
    } finally {
      isSilentUpdatingRef.current = false;
    }
  }, [isWails, isUpdating, isSending, pendingAttachments.length]);

  // ── PERIODIC & IN-TRAY AUTO-UPDATE TRIGGER ──
  useEffect(() => {
    if (!isWails) return;

    // Check periodically every 5 minutes
    const interval = setInterval(() => {
      void runSilentBackgroundUpdate();
    }, 5 * 60 * 1000);

    // When window is minimized or closed to tray:
    // Wait 12 seconds to ensure user is done putting it in tray, then check
    let trayTimeout: any = null;
    const handleVisibility = () => {
      if (document.hidden) {
        trayTimeout = setTimeout(() => {
          if (document.hidden) {
            void runSilentBackgroundUpdate();
          }
        }, 12000);
      } else {
        if (trayTimeout) clearTimeout(trayTimeout);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      if (trayTimeout) clearTimeout(trayTimeout);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isWails, runSilentBackgroundUpdate]);

  // ── NOTIFY SUCCESSFUL UPDATE ON STARTUP ──
  useEffect(() => {
    if (!isWails) return;
    GetAppVersionInfo()
      .then((currentVer: string) => {
        if (currentVer) {
          const lastVer = localStorage.getItem("chat_desktop_last_run_version");
          if (lastVer && lastVer !== currentVer) {
            toast.success(`Chat Desktop v${currentVer} versiyasiga yangilandi!`, {
              icon: "🚀",
              duration: 6000,
            });
          }
          localStorage.setItem("chat_desktop_last_run_version", currentVer);
        }
      })
      .catch(() => { });
  }, [isWails]);

  useEffect(() => {
    if (!updateAvailable) {
      autoUpdateTriggeredVersionRef.current = null;
      return;
    }
    // On mobile: Do NOT kick the user out into Chrome automatically!
    // The UpdateModal is displayed, and user can tap "Update" whenever they choose.
  }, [updateAvailable]);

  stopGoogleLoginPollingFnRef.current = stopGoogleLoginPolling;
  startGoogleLoginPollingFnRef.current = startGoogleLoginPolling;
  pollGoogleLoginOnceFnRef.current = pollGoogleLoginOnce;

  const ensureMobileCallNotificationsReady = useCallback(async () => {
    if (!isNativeMobileRuntime) {
      return false;
    }

    if (mobileCallNotificationsReadyRef.current) {
      return true;
    }

    try {
      const permission = await LocalNotifications.checkPermissions();
      if (permission.display === "prompt") {
        const requested = await LocalNotifications.requestPermissions();
        if (requested.display !== "granted") {
          return false;
        }
      } else if (permission.display !== "granted") {
        return false;
      }

      await LocalNotifications.registerActionTypes({
        types: [
          {
            id: MOBILE_CALL_ACTION_TYPE_ID,
            actions: [
              { id: MOBILE_CALL_ACCEPT_ACTION_ID, title: "Accept" },
              { id: MOBILE_CALL_DECLINE_ACTION_ID, title: "Deny" },
            ],
          },
        ],
      });

      await LocalNotifications.createChannel({
        id: MOBILE_CALL_CHANNEL_ID,
        name: "Incoming Calls",
        description: "Incoming call alerts",
        importance: 5,
        visibility: 1,
        vibration: true,
        sound: "incoming_call.wav",
      });

      await LocalNotifications.createChannel({
        id: MOBILE_MESSAGE_CHANNEL_ID,
        name: "Messages",
        description: "New message alerts",
        importance: 4,
        visibility: 1,
        vibration: true,
      });

      await LocalNotifications.createChannel({
        id: MOBILE_UPDATE_CHANNEL_ID,
        name: "Updates",
        description: "App update alerts",
        importance: 5,
        visibility: 1,
        vibration: true,
      });

      mobileCallNotificationsReadyRef.current = true;
      return true;
    } catch (error) {
      console.warn("[Mobile] notification setup failed:", error);
      return false;
    }
  }, []);

  const clearMobileCallNotification = useCallback(async () => {
    if (!isNativeMobileRuntime) {
      return;
    }

    if (hasNativeIncomingCall) {
      await IncomingCall.hide().catch(() => { });
    }

    try {
      await LocalNotifications.cancel({
        notifications: [{ id: MOBILE_CALL_NOTIFICATION_ID }],
      });
      const delivered = await LocalNotifications.getDeliveredNotifications();
      const activeNotifications = delivered.notifications.filter(
        (item) => item.id === MOBILE_CALL_NOTIFICATION_ID,
      );
      if (activeNotifications.length > 0) {
        await LocalNotifications.removeDeliveredNotifications({
          notifications: activeNotifications,
        });
      }
    } catch (error) {
      console.warn("[Mobile] notification cleanup failed:", error);
    }
  }, []);

  const showMobileIncomingCallNotification = useCallback(
    async (title: string, body: string, callerName: string) => {
      if (!isNativeMobileRuntime) {
        return;
      }

      // Remember it: if the user leaves the app while it is still ringing, show it then.
      pendingCallNotificationRef.current = { title, body, callerName };
      // App is on screen → the in-app Telegram-style banner is shown instead.
      if (isAppActiveRef.current) {
        return;
      }

      const isReady = await ensureMobileCallNotificationsReady();
      if (!isReady) {
        return;
      }

      if (hasNativeIncomingCall) {
        try {
          const res = await IncomingCall.show({
            callerName,
            isGroup: /group/i.test(title),
          });
          if (res?.shown) {
            // The system notification rings with the phone's ringtone now; the WebView may keep
            // playing in the background, so stop the in-app ringtone to avoid two sounds at once.
            stopRingtone();
            return;
          }
        } catch (error) {
          console.warn("[Mobile] native call notification failed, falling back:", error);
        }
      }

      try {
        await clearMobileCallNotification();
        await LocalNotifications.schedule({
          notifications: [
            {
              id: MOBILE_CALL_NOTIFICATION_ID,
              title,
              body,
              largeBody: body,
              summaryText: callerName,
              channelId: MOBILE_CALL_CHANNEL_ID,
              actionTypeId: MOBILE_CALL_ACTION_TYPE_ID,
              ongoing: true,
              autoCancel: false,
              smallIcon: "ic_stat_call",
              iconColor: "#22c55e",
              extra: {
                kind: "incoming-call",
              },
            },
          ],
        });
      } catch (error) {
        console.warn("[Mobile] incoming call notification failed:", error);
      }
    },
    [clearMobileCallNotification, ensureMobileCallNotificationsReady],
  );

  const showMobileMessageNotification = useCallback(
    async (title: string, body: string, target?: NotificationTarget) => {
      if (!isNativeMobileRuntime) {
        return;
      }

      // Show local notification during active call even when app is foregrounded.
      if (isAppActiveRef.current && callStatusRef.current === "idle") {
        return;
      }

      const isReady = await ensureMobileCallNotificationsReady();
      if (!isReady) {
        return;
      }

      try {
        mobileMessageNotificationIdRef.current += 1;
        if (mobileMessageNotificationIdRef.current > 900000) {
          mobileMessageNotificationIdRef.current = 300000;
        }

        await LocalNotifications.schedule({
          notifications: [
            {
              id: mobileMessageNotificationIdRef.current,
              title,
              body,
              largeBody: body,
              channelId: MOBILE_MESSAGE_CHANNEL_ID,
              smallIcon: "ic_stat_call",
              iconColor: "#22c55e",
              extra: {
                kind: "incoming-message",
                ...(target?.chatMode === "user"
                  ? { chatMode: "user", userId: target.userId }
                  : target?.chatMode === "group"
                    ? { chatMode: "group", groupId: target.groupId }
                    : {}),
              },
            },
          ],
        });
      } catch (error) {
        console.warn("[Mobile] message notification failed:", error);
      }
    },
    [ensureMobileCallNotificationsReady],
  );

  const showMobileUpdateNotification = useCallback(
    async (title: string, body: string) => {
      if (!isNativeMobileRuntime) {
        return;
      }

      const isReady = await ensureMobileCallNotificationsReady();
      if (!isReady) {
        return;
      }

      try {
        mobileUpdateNotificationIdRef.current += 1;
        if (mobileUpdateNotificationIdRef.current > 980000) {
          mobileUpdateNotificationIdRef.current = 910000;
        }

        await LocalNotifications.schedule({
          notifications: [
            {
              id: mobileUpdateNotificationIdRef.current,
              title,
              body,
              largeBody: body,
              channelId: MOBILE_UPDATE_CHANNEL_ID,
              smallIcon: "ic_stat_call",
              iconColor: "#22c55e",
              extra: {
                kind: "update-available",
              },
            },
          ],
        });
      } catch (error) {
        console.warn("[Mobile] update notification failed:", error);
      }
    },
    [ensureMobileCallNotificationsReady],
  );

  useEffect(() => {
    if (isNativeMobileRuntime) {
      void ensureMobileCallNotificationsReady();
    }
  }, [ensureMobileCallNotificationsReady]);

  useEffect(() => {
    if (!isNativeMobileRuntime || !token || !currentUser) {
      return;
    }

    let registrationHandle: PluginListenerHandle | undefined;
    let registrationErrorHandle: PluginListenerHandle | undefined;
    let pushReceivedHandle: PluginListenerHandle | undefined;
    let pushActionHandle: PluginListenerHandle | undefined;

    const setupPush = async () => {
      try {
        const permission = await PushNotifications.checkPermissions();
        const status =
          permission.receive === "prompt"
            ? await PushNotifications.requestPermissions()
            : permission;

        if (status.receive !== "granted") {
          return;
        }

        registrationHandle = await PushNotifications.addListener(
          "registration",
          (tokenInfo) => {
            const nextToken = tokenInfo?.value;
            if (!nextToken) return;
            api
              .post("/users/push-token", {
                token: nextToken,
                platform: "android",
              })
              .then(() => {
                localStorage.setItem(MOBILE_PUSH_TOKEN_KEY, nextToken);
              })
              .catch(() => { });
          },
        );

        registrationErrorHandle = await PushNotifications.addListener(
          "registrationError",
          () => {
            // Keep app usable even if push registration fails.
          },
        );

        pushReceivedHandle = await PushNotifications.addListener(
          "pushNotificationReceived",
          async (notification) => {
            const kind = notification?.data?.kind;
            if (kind !== "update-available") {
              return;
            }

            const version =
              typeof notification.data?.version === "string"
                ? notification.data.version
                : "";
            const notes =
              typeof notification.data?.notes === "string"
                ? notification.data.notes
                : (notification.body ?? "");

            if (version) {
              setUpdateAvailable((prev) => {
                if (prev?.newVersion === version) {
                  return prev;
                }
                return { newVersion: version, notes };
              });
            } else {
              const result = await CheckForUpdate();
              if (result?.available && result?.newVersion) {
                setUpdateAvailable({
                  newVersion: result.newVersion,
                  notes: result.notes || "",
                });
              }
            }

            const title = notification.title || "New update available";
            const body =
              notification.body ||
              (version
                ? `Version ${version} is ready to install`
                : "A newer app version is ready.");
            await showMobileUpdateNotification(title, body);
          },
        );

        pushActionHandle = await PushNotifications.addListener(
          "pushNotificationActionPerformed",
          async (event) => {
            if (event.notification?.data?.kind !== "update-available") {
              return;
            }

            const version =
              typeof event.notification?.data?.version === "string"
                ? event.notification.data.version
                : "";
            if (version) {
              const notes =
                typeof event.notification?.data?.notes === "string"
                  ? event.notification.data.notes
                  : "";
              setUpdateAvailable({ newVersion: version, notes });
              return;
            }

            const result = await CheckForUpdate();
            if (result?.available && result?.newVersion) {
              setUpdateAvailable({
                newVersion: result.newVersion,
                notes: result.notes || "",
              });
            }
          },
        );

        await PushNotifications.register();
      } catch {
        // Ignore push setup errors on unsupported runtimes.
      }
    };

    void setupPush();

    return () => {
      void registrationHandle?.remove();
      void registrationErrorHandle?.remove();
      void pushReceivedHandle?.remove();
      void pushActionHandle?.remove();
    };
  }, [token, currentUser, showMobileUpdateNotification]);

  const fetchUsers = useCallback(async () => {
    const response = await api.get<{ users: PublicUser[] }>("/users");
    const fetchedUsers = response.data.users ?? [];
    setUsers(fetchedUsers);
    fetchedUsers.forEach((u) => {
      if (u.lastMessageAt) {
        updateChatActivity(u.id, u.lastMessageAt);
      }
    });
    if (!selectedUserIdRef.current) {
      if (fetchedUsers.length > 0) {
        setSelectedUserId(fetchedUsers[0].id);
      } else if (currentUserIdRef.current) {
        setSelectedUserId(currentUserIdRef.current);
      }
    }
  }, [updateChatActivity]);

  const fetchFriends = useCallback(async () => {
    try {
      const response = await api.get<{
        friends: PublicUser[];
        incomingRequests: FriendRequestItem[];
        outgoingRequests: FriendRequestItem[];
      }>("/friends");
      setIncomingFriendRequests(response.data.incomingRequests ?? []);
      setOutgoingFriendRequests(response.data.outgoingRequests ?? []);
    } catch { }
  }, []);

  const fetchMessages = useCallback(async (otherUserId: string) => {
    if (!otherUserId) {
      setMessages([]);
      return;
    }
    setIsLoadingMessages(true);
    try {
      const response = await api.get<{ messages: Message[] }>(
        `/messages/${otherUserId}?limit=50`,
      );
      setMessages(response.data.messages);
      if (response.data.messages && response.data.messages.length > 0) {
        const last = response.data.messages[response.data.messages.length - 1];
        if (last?.createdAt) {
          updateChatActivity(otherUserId, last.createdAt);
        }
      }
      // Mark messages from the other user as read
      api.post(`/messages/read/${otherUserId}`).catch(() => { });
      if (socketRef.current) {
        socketRef.current.emit("message:read", { senderId: otherUserId });
      }
    } finally {
      setIsLoadingMessages(false);
    }
  }, [updateChatActivity]);

  const fetchGroups = useCallback(async () => {
    try {
      const response = await api.get<{ groups: Group[] }>("/groups");
      const fetchedGroups = response.data.groups ?? [];
      setGroups(fetchedGroups);
      fetchedGroups.forEach((g) => {
        if (g.updatedAt || g.createdAt) {
          updateChatActivity(g.id, g.updatedAt || g.createdAt);
        }
      });
    } catch {
      // silent
    }
  }, [updateChatActivity]);

  const markGroupMessagesSeen = useCallback(
    (groupId: string, messagesToCheck: GroupMessage[]) => {
      const socket = socketRef.current;
      const me = currentUserIdRef.current;

      const canEmitSeen =
        chatModeRef.current === "group" &&
        selectedGroupIdRef.current === groupId &&
        !document.hidden &&
        document.hasFocus() &&
        (!isNativeMobileRuntime ||
          (isAppActiveRef.current && isMobileChatOpenRef.current));

      if (!socket || !groupId || !canEmitSeen || !messagesToCheck.length) {
        return;
      }

      // If user is idle (not in call and idle >= 25s), defer seen until user returns
      if (callStatusRef.current === "idle" && Date.now() - lastUserActivityRef.current >= IDLE_READ_TIMEOUT_MS) {
        pendingSeenGroupIdsRef.current.add(groupId);
        return;
      }

      const unseenMessageIds = messagesToCheck
        .filter((msg) => msg.senderId !== me)
        .filter((msg) => !(msg.seenBy ?? []).some((seen) => seen.userId === me))
        .map((msg) => msg.id);

      if (unseenMessageIds.length > 0) {
        socket.emit("group:message:seen", {
          groupId,
          messageIds: unseenMessageIds,
        });
      }
    },
    [IDLE_READ_TIMEOUT_MS],
  );

  const isUserActiveForReads = useCallback(async (): Promise<boolean> => {
    // If in an active call, user is engaged in conversation (never inactive)
    if (callStatusRef.current !== "idle") return true;

    // If window is minimized or hidden in tray, user is not looking at chat
    if (document.hidden) return false;

    // If window does not have focus, user is interacting with another application (game, browser, etc.)
    if (!document.hasFocus()) return false;

    // Check OS-level idle time (Windows API GetLastInputInfo across the entire OS)
    try {
      const osIdleMs = await GetSystemIdleTimeMs();
      if (osIdleMs >= IDLE_READ_TIMEOUT_MS) {
        return false;
      }
    } catch {
      // ignore
    }

    // Check local webview activity fallback
    if (Date.now() - lastUserActivityRef.current >= IDLE_READ_TIMEOUT_MS) {
      return false;
    }

    return true;
  }, [IDLE_READ_TIMEOUT_MS]);

  const checkPendingReadsOnActivity = useCallback(() => {
    if (document.hidden || !document.hasFocus()) return;

    if (chatModeRef.current === "user" && selectedUserIdRef.current) {
      const sel = selectedUserIdRef.current;
      if (pendingReadSenderIdsRef.current.has(sel)) {
        pendingReadSenderIdsRef.current.delete(sel);
        socketRef.current?.emit("message:read", { senderId: sel });
        api.post(`/messages/read/${sel}`).catch(() => { });
        setUnreadCounts((prev) => {
          if (!prev[sel]) return prev;
          const next = { ...prev };
          delete next[sel];
          return next;
        });
      }
    } else if (chatModeRef.current === "group" && selectedGroupIdRef.current) {
      const grp = selectedGroupIdRef.current;
      if (pendingSeenGroupIdsRef.current.has(grp)) {
        pendingSeenGroupIdsRef.current.delete(grp);
        markGroupMessagesSeen(grp, groupMessagesRef.current);
        setUnreadCounts((prev) => {
          if (!prev[grp]) return prev;
          const next = { ...prev };
          delete next[grp];
          return next;
        });
      }
    }
  }, [markGroupMessagesSeen]);

  useEffect(() => {
    checkPendingReadsOnActivityRef.current = checkPendingReadsOnActivity;
  }, [checkPendingReadsOnActivity]);

  const fetchGroupMessages = useCallback(
    async (groupId: string) => {
      if (!groupId) {
        setGroupMessages([]);
        return;
      }
      setIsLoadingGroupMessages(true);
      try {
        const response = await api.get<{ messages: GroupMessage[] }>(
          `/groups/${groupId}/messages?limit=50`,
        );
        const fetchedMessages = response.data.messages ?? [];
        setGroupMessages(fetchedMessages);
        if (fetchedMessages.length > 0) {
          const last = fetchedMessages[fetchedMessages.length - 1];
          if (last?.createdAt) {
            updateChatActivity(groupId, last.createdAt);
          }
        }
        markGroupMessagesSeen(groupId, fetchedMessages);
      } finally {
        setIsLoadingGroupMessages(false);
      }
    },
    [markGroupMessagesSeen, updateChatActivity],
  );

  const fetchMe = useCallback(async () => {
    const response = await api.get<{ user: PublicUser }>("/auth/me");
    setCurrentUser(response.data.user);
  }, []);

  const withSocketAck = useCallback(<T,>(event: string, payload: unknown) => {
    const socket = socketRef.current;
    if (!socket) {
      return Promise.reject(new Error("Socket not connected."));
    }
    return new Promise<T>((resolve, reject) => {
      socket.emit(
        event,
        payload,
        (ack: { ok: boolean; message?: T; error?: string }) => {
          if (!ack?.ok) {
            reject(new Error(ack?.error ?? "Socket error."));
            return;
          }
          resolve(ack.message as T);
        },
      );
    });
  }, []);

  const openNotificationTarget = useCallback(
    (target?: NotificationTarget) => {
      if (target?.chatMode === "user") {
        setChatMode("user");
        setSelectedUserId(target.userId);
        setSelectedGroupId("");
        setMobileBottomTab("chats");
        if (isMobileViewport) setIsMobileChatOpen(true);
        return;
      }

      if (target?.chatMode === "group") {
        setChatMode("group");
        setSelectedGroupId(target.groupId);
        setSelectedUserId("");
        setMobileBottomTab("chats");
        if (isMobileViewport) setIsMobileChatOpen(true);
      }
    },
    [isMobileViewport],
  );

  const syncActiveChatSnapshot = useCallback(() => {
    if (!token || appLocked) {
      return;
    }

    if (chatMode === "user" && selectedUserIdRef.current) {
      fetchMessages(selectedUserIdRef.current).catch(() => undefined);
      return;
    }

    if (chatMode === "group" && selectedGroupIdRef.current) {
      fetchGroupMessages(selectedGroupIdRef.current).catch(() => undefined);
    }
  }, [appLocked, chatMode, fetchGroupMessages, fetchMessages, token]);

  useEffect(() => {
    if (!isWails) {
      return;
    }

    const timer = window.setInterval(() => {
      void ConsumePendingNotificationTarget().then((raw) => {
        if (!raw) {
          return;
        }
        try {
          const parsed = JSON.parse(raw);
          if (parsed?.kind === "call-action") {
            const action = parsed?.action === "accept" ? "accept" : "decline";
            const userId =
              typeof parsed?.userId === "string" ? parsed.userId : undefined;
            pendingCallActionHandlerRef.current(action, userId);
            return;
          }
          openNotificationTarget(readNotificationTarget(parsed));
        } catch {
          // Ignore malformed target payload and continue polling.
        }
      });
    }, 750);

    return () => {
      window.clearInterval(timer);
    };
  }, [isWails, openNotificationTarget]);

  const dismissDesktopInlineNotification = useCallback((id: string) => {
    setDesktopInlineNotifications((prev) =>
      prev.filter((item) => item.id !== id),
    );
  }, []);

  const pushDesktopInlineNotification = useCallback(
    (
      title: string,
      body: string,
      target?: DesktopInlineNotification["target"],
    ) => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      setDesktopInlineNotifications((prev) =>
        [{ id, title, body, target }, ...prev].slice(0, 4),
      );

      const timer = window.setTimeout(() => {
        dismissDesktopInlineNotification(id);
        desktopNotifTimersRef.current = desktopNotifTimersRef.current.filter(
          (item) => item !== timer,
        );
      }, 9000);
      desktopNotifTimersRef.current.push(timer);
    },
    [dismissDesktopInlineNotification],
  );

  const openDesktopInlineNotification = useCallback(
    (notification: DesktopInlineNotification) => {
      openNotificationTarget(notification.target);
      dismissDesktopInlineNotification(notification.id);
    },
    [dismissDesktopInlineNotification, openNotificationTarget],
  );

  const notifyIncoming = useCallback(
    async (
      title: string,
      body: string,
      target?: DesktopInlineNotification["target"],
    ) => {
      if (isWails) {
        pushDesktopInlineNotification(title, body, target);
        // Play a single soft custom chime (Discord-like) and avoid duplicate dings.
        const now = Date.now();
        if (now - lastDesktopNotifSoundAtRef.current > 900) {
          lastDesktopNotifSoundAtRef.current = now;
          try {
            if (
              !notificationAudioCtxRef.current ||
              notificationAudioCtxRef.current.state === "closed"
            ) {
              notificationAudioCtxRef.current = new AudioContext();
            }
            const ctx = notificationAudioCtxRef.current;
            if (ctx.state === "suspended") {
              await ctx.resume();
            }
            const t0 = ctx.currentTime;
            const osc = ctx.createOscillator();
            const filter = ctx.createBiquadFilter();
            const gain = ctx.createGain();
            filter.type = "lowpass";
            filter.frequency.value = 2600;
            osc.type = "triangle";
            osc.frequency.setValueAtTime(980, t0);
            osc.frequency.exponentialRampToValueAtTime(740, t0 + 0.11);
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.exponentialRampToValueAtTime(0.055, t0 + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
            osc.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + 0.18);
          } catch {
            // Keep notifications visible even if audio context fails.
          }
        }
        ShowCustomToast(title, body, target).catch(() => {
          ShowOSNotification(title, body).catch(() => { });
        });
        return;
      }

      if (isNativeMobileRuntime) {
        await showMobileMessageNotification(title, body, target);
      }
    },
    [isWails, pushDesktopInlineNotification, showMobileMessageNotification],
  );

  useEffect(() => {
    return () => {
      notificationAudioCtxRef.current?.close().catch(() => { });
      notificationAudioCtxRef.current = null;
      desktopNotifTimersRef.current.forEach((timer) =>
        window.clearTimeout(timer),
      );
      desktopNotifTimersRef.current = [];
    };
  }, []);

  const stopCall = useCallback(
    (keepRemoteState = false, keepPersistentState = false) => {
      if (callDisconnectedTimerRef.current) {
        window.clearTimeout(callDisconnectedTimerRef.current);
        callDisconnectedTimerRef.current = null;
      }
      callDisconnectDeadlineRef.current = null;
      peerReconnectingRef.current = false;
      setPeerReconnecting(false);
      if (callAnswerTimeoutRef.current) {
        window.clearTimeout(callAnswerTimeoutRef.current);
        callAnswerTimeoutRef.current = null;
      }
      callEventsRef.current = [];
      setCallEvents([]);
      peerConnectionRef.current?.close();
      peerConnectionRef.current = null;
      localCallStreamRef.current?.getTracks().forEach((track) => track.stop());
      localCallStreamRef.current = null;
      localScreenStreamRef.current?.getTracks().forEach((t) => t.stop());
      localScreenStreamRef.current = null;
      remoteScreenStreamRef.current = null;
      isScreenSharingInFlightRef.current = false;
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      // Stop mic test if running
      const testAudio = document.getElementById("mic-test-audio") as HTMLAudioElement | null;
      if (testAudio) {
        testAudio.pause();
        testAudio.srcObject = null;
      }
      micTestStreamRef.current?.getTracks().forEach((t) => t.stop());
      micTestStreamRef.current = null;
      micTestAudioCtxRef.current?.close().catch(() => { });
      micTestAudioCtxRef.current = null;
      // Clean up mic audio context & gain
      micAudioContextRef.current?.close().catch(() => { });
      micAudioContextRef.current = null;
      micGainNodeRef.current = null;
      setIsScreenSharing(false);
      setIsRemoteScreenSharing(false);
      setScreenFullscreen(false);
      setLocalScreenFullscreen(false);
      setCallMinimized(false);
      setCallMicMuted(false);
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = null;
      }

      // Stop call recording if active
      if (callRecorderRef.current && callRecorderRef.current.state !== "inactive") {
        try {
          callRecorderRef.current.stop();
        } catch { }
      }
      if (callRecordTimerRef.current) {
        clearInterval(callRecordTimerRef.current);
        callRecordTimerRef.current = null;
      }
      callRecorderRef.current = null;
      if (callRecordAudioCtxRef.current) {
        callRecordAudioCtxRef.current.close().catch(() => { });
        callRecordAudioCtxRef.current = null;
      }
      setIsRecordingCall(false);
      setCallRecordDurationSec(0);

      // Stop speech recognition and clear captions
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.onend = null;
          speechRecognitionRef.current.onerror = null;
          speechRecognitionRef.current.onresult = null;
          speechRecognitionRef.current.stop();
        } catch { }
        speechRecognitionRef.current = null;
      }
      isSpeechListeningRef.current = false;
      captionsMapRef.current.clear();
      setActiveCaptions([]);
      setCaptionsEnabled(false);
      peerWantsCaptionsRef.current = false;

      groupParticipantAudiosRef.current.forEach((audioEl) => {
        try {
          audioEl.pause();
          audioEl.srcObject = null;
          audioEl.remove();
        } catch { }
      });
      groupParticipantAudiosRef.current.clear();
      groupPeerConnectionsRef.current.forEach((peer) => {
        peer.close();
      });
      groupPeerConnectionsRef.current.clear();
      groupPeerStatsTimersRef.current.forEach((timer) => {
        window.clearInterval(timer);
      });
      groupPeerStatsTimersRef.current.clear();
      setParticipantLatencyMs({});
      groupRemoteDescriptionSetRef.current.clear();
      groupRemoteIceCandidatesBufferRef.current.clear();
      groupRemoteAudioTracksRef.current.clear();
      groupRemoteAudioStreamRef.current = null;
      groupAudioNodesRef.current.forEach((node) => {
        try {
          node.source.disconnect();
          node.gain.disconnect();
        } catch { }
      });
      groupAudioNodesRef.current.clear();
      if (groupAudioMasterGainRef.current) {
        try {
          groupAudioMasterGainRef.current.disconnect();
        } catch { }
        groupAudioMasterGainRef.current = null;
      }
      if (groupAudioSilentGainRef.current) {
        try {
          groupAudioSilentGainRef.current.disconnect();
        } catch { }
        groupAudioSilentGainRef.current = null;
      }
      if (groupAudioContextRef.current) {
        try {
          groupAudioContextRef.current.close().catch(() => { });
        } catch { }
        groupAudioContextRef.current = null;
      }
      groupAudioDestinationRef.current = null;

      if (!keepRemoteState && socketRef.current) {
        if (callGroupIdRef.current) {
          socketRef.current.emit("group:call:leave", {
            groupId: callGroupIdRef.current,
          });
        } else if (callPeerIdRef.current) {
          socketRef.current.emit("call:end", {
            recipientId: callPeerIdRef.current,
            reason: "ended",
          });
        }
      }
      // Clear persistent active-call state (graceful end → no auto-resume)
      if (!keepPersistentState) {
        clearActiveCallState();
      }
      callGroupIdRef.current = null;
      if (autoAnswerTimerRef.current) {
        window.clearTimeout(autoAnswerTimerRef.current);
        autoAnswerTimerRef.current = null;
      }
      isAutoAnsweringRef.current = false;
      pendingIceCandidatesRef.current = [];
      remoteIceCandidatesBufferRef.current = [];
      remoteDescriptionSetRef.current = false;
      // Stop VAD
      if (vadIntervalRef.current) {
        clearInterval(vadIntervalRef.current);
        vadIntervalRef.current = null;
      }
      wasSpeakingRef.current = false;
      setGroupCallParticipants([]);
      playEndCallSound();
      // Hide floating call notification
      HideCallNotif().catch(() => { });
      void clearMobileCallNotification();
      // Restore normal window (remove always-on-top)
      RestoreNormalWindow().catch(() => { });
      setCallStatus("idle");
      setCallPeerId(null);
      setIncomingCall(null);
      setCallStats({
        upKbps: 0,
        downKbps: 0,
        rttMs: null,
        lossPct: null,
        durationSec: 0,
        jitterMs: null,
        codec: null,
        iceState: "new",
        connState: "new",
        bytesSentTotal: 0,
        bytesRecvTotal: 0,
        isReconnecting: false,
      });
    },
    [clearMobileCallNotification],
  );
  stopCallRef.current = stopCall;

  const toggleCallMicMute = useCallback(() => {
    if (callStatusRef.current === "idle") return;

    const nextMuted = !callMicMutedRef.current;
    setCallMicMuted(nextMuted);

    const localStream = localCallStreamRef.current;
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.getSenders().forEach((sender) => {
        if (sender.track?.kind === "audio") {
          sender.track.enabled = !nextMuted;
        }
      });
    }

    if (callGroupIdRef.current) {
      if (nextMuted) {
        socketRef.current?.emit("group:call:speaking", {
          groupId: callGroupIdRef.current,
          speaking: false,
        });
      }
      const myId = currentUserIdRef.current;
      if (myId) {
        setGroupCallParticipants((prev) =>
          prev.map((p) => (p.userId === myId ? { ...p, speaking: false } : p)),
        );
      }
    }

    toast(nextMuted ? "Mic muted" : "Mic unmuted");
  }, []);

  const stopCallRecording = useCallback(() => {
    if (callRecordTimerRef.current) {
      clearInterval(callRecordTimerRef.current);
      callRecordTimerRef.current = null;
    }
    if (callRecorderRef.current && callRecorderRef.current.state !== "inactive") {
      try {
        callRecorderRef.current.stop();
      } catch (err) {
        console.warn("Error stopping call recorder:", err);
      }
    }
    callRecorderRef.current = null;
    if (callRecordAudioCtxRef.current) {
      callRecordAudioCtxRef.current.close().catch(() => { });
      callRecordAudioCtxRef.current = null;
    }
    setIsRecordingCall(false);
    setCallRecordDurationSec(0);
  }, []);

  const startCallRecording = useCallback(() => {
    if (callStatusRef.current !== "in-call") {
      toast.error("Qo'ng'iroq faol emas!");
      return;
    }
    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      const actx = new AudioCtxClass({ sampleRate: 48000 });
      const dest = actx.createMediaStreamDestination();
      let connectedSourceCount = 0;

      // 1. Connect local microphone
      if (localCallStreamRef.current && localCallStreamRef.current.getAudioTracks().length > 0) {
        try {
          const micSource = actx.createMediaStreamSource(localCallStreamRef.current);
          micSource.connect(dest);
          connectedSourceCount++;
        } catch (e) {
          console.warn("Could not connect local mic to recorder:", e);
        }
      }

      // 2. Connect direct remote audio
      if (remoteAudioRef.current?.srcObject instanceof MediaStream) {
        const stream = remoteAudioRef.current.srcObject;
        if (stream.getAudioTracks().length > 0) {
          try {
            const remoteSource = actx.createMediaStreamSource(stream);
            remoteSource.connect(dest);
            connectedSourceCount++;
          } catch (e) {
            console.warn("Could not connect remote audio to recorder:", e);
          }
        }
      }

      // 3. Connect group call participant audios
      groupParticipantAudiosRef.current.forEach((audioEl) => {
        if (audioEl.srcObject instanceof MediaStream && audioEl.srcObject.getAudioTracks().length > 0) {
          try {
            const partSource = actx.createMediaStreamSource(audioEl.srcObject);
            partSource.connect(dest);
            connectedSourceCount++;
          } catch (e) {
            console.warn("Could not connect participant audio to recorder:", e);
          }
        }
      });

      if (connectedSourceCount === 0 || dest.stream.getAudioTracks().length === 0) {
        toast.error("Yozib olish uchun audio oqimi topilmadi!");
        actx.close().catch(() => { });
        return;
      }

      let mimeType = "audio/webm;codecs=opus";
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = "audio/webm";
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = "";
        }
      }

      const recorder = new MediaRecorder(dest.stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      recorder.onstop = () => {
        if (chunks.length > 0) {
          const recordedBlob = new Blob(chunks, { type: mimeType || "audio/webm" });
          const now = new Date();
          const pad = (n: number) => String(n).padStart(2, "0");
          const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
          const filename = `call_record_${dateStr}.webm`;

          const url = URL.createObjectURL(recordedBlob);
          const a = document.createElement("a");
          a.style.display = "none";
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          }, 1500);
          toast.success(`Qo'ng'iroq yozuvi yuklab olindi: ${filename} 🎙️`);
        }
      };

      recorder.start(1000);
      callRecorderRef.current = recorder;
      callRecordAudioCtxRef.current = actx;
      callRecordStartedAtRef.current = Date.now();
      setIsRecordingCall(true);
      setCallRecordDurationSec(0);

      if (callRecordTimerRef.current) clearInterval(callRecordTimerRef.current);
      callRecordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - callRecordStartedAtRef.current) / 1000);
        setCallRecordDurationSec(elapsed);
      }, 1000);

      toast("Qo'ng'iroq yozilmoqda... ⏺️");
    } catch (err: any) {
      console.error("Failed to start call recording:", err);
      toast.error(`Yozib olishda xatolik: ${err?.message || "Noma'lum"}`);
    }
  }, []);

  const toggleCallRecording = useCallback(() => {
    if (isRecordingCallRef.current) {
      stopCallRecording();
    } else {
      startCallRecording();
    }
  }, [startCallRecording, stopCallRecording]);

  const stopSpeechRecognition = useCallback(() => {
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.onend = null;
        speechRecognitionRef.current.onerror = null;
        speechRecognitionRef.current.onresult = null;
        speechRecognitionRef.current.stop();
      } catch { }
      speechRecognitionRef.current = null;
    }
    isSpeechListeningRef.current = false;
  }, []);

  const startSpeechRecognition = useCallback(() => {
    const SpeechRecClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecClass) {
      return false;
    }
    if (isSpeechListeningRef.current && speechRecognitionRef.current) {
      return true;
    }

    try {
      const rec = new SpeechRecClass();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = captionLangRef.current || "uz-UZ";

      rec.onresult = (event: any) => {
        let interim = "";
        let final = "";
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const res = event.results[i];
          if (res.isFinal) {
            final += res[0].transcript;
          } else {
            interim += res[0].transcript;
          }
        }
        const text = (final || interim).trim();
        if (!text) return;

        const myId = currentUserIdRef.current || "";
        const isFinal = Boolean(final);

        // Update local captions map
        const item: CallCaptionItem = {
          speakerId: myId,
          speakerName: "Siz",
          text,
          isFinal,
          timestamp: Date.now(),
        };
        captionsMapRef.current.set(myId, item);
        setActiveCaptions(Array.from(captionsMapRef.current.values()));

        // Emit over socket
        if (callGroupIdRef.current) {
          socketRef.current?.emit("call:caption", {
            groupId: callGroupIdRef.current,
            text,
            isFinal,
            lang: captionLangRef.current,
          });
        } else if (callPeerIdRef.current) {
          socketRef.current?.emit("call:caption", {
            recipientId: callPeerIdRef.current,
            text,
            isFinal,
            lang: captionLangRef.current,
          });
        }
      };

      rec.onerror = (e: any) => {
        console.warn("[SpeechRecognition] error:", e?.error);
        if (e?.error === "not-allowed" || e?.error === "service-not-allowed") {
          isSpeechListeningRef.current = false;
        }
      };

      rec.onend = () => {
        isSpeechListeningRef.current = false;
        // Automatically resume if still in call, mic unmuted, and captions needed
        if (
          callStatusRef.current === "in-call" &&
          !callMicMutedRef.current &&
          (captionsEnabledRef.current || peerWantsCaptionsRef.current)
        ) {
          try {
            rec.start();
            isSpeechListeningRef.current = true;
          } catch { }
        }
      };

      rec.start();
      speechRecognitionRef.current = rec;
      isSpeechListeningRef.current = true;
      return true;
    } catch (err) {
      console.warn("[SpeechRecognition] start error:", err);
      isSpeechListeningRef.current = false;
      return false;
    }
  }, []);

  // Clear captions older than 6 seconds
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      captionsMapRef.current.forEach((val, key) => {
        if (now - val.timestamp > 6000) {
          captionsMapRef.current.delete(key);
          changed = true;
        }
      });
      if (changed) {
        setActiveCaptions(Array.from(captionsMapRef.current.values()));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // When captionsEnabled or callStatus changes, toggle recognition
  useEffect(() => {
    if (callStatus !== "in-call") {
      stopSpeechRecognition();
      return;
    }

    if (callGroupIdRef.current) {
      socketRef.current?.emit("call:caption:state", {
        groupId: callGroupIdRef.current,
        enabled: captionsEnabled,
      });
    } else if (callPeerIdRef.current) {
      socketRef.current?.emit("call:caption:state", {
        recipientId: callPeerIdRef.current,
        enabled: captionsEnabled,
      });
    }

    if (captionsEnabled || peerWantsCaptionsRef.current) {
      if (!callMicMuted) {
        const ok = startSpeechRecognition();
        if (!ok && captionsEnabled) {
          toast("Qurilmada SpeechRecognition qo'llab-quvvatlanmaydi");
        }
      }
    } else {
      stopSpeechRecognition();
    }
  }, [captionsEnabled, callStatus, callMicMuted, startSpeechRecognition, stopSpeechRecognition]);

  // When captionLang changes, restart recognizer with new language
  useEffect(() => {
    if (isSpeechListeningRef.current && (captionsEnabledRef.current || peerWantsCaptionsRef.current)) {
      stopSpeechRecognition();
      window.setTimeout(() => {
        if (callStatusRef.current === "in-call" && !callMicMutedRef.current) {
          startSpeechRecognition();
        }
      }, 150);
    }
  }, [captionLang, startSpeechRecognition, stopSpeechRecognition]);

  /** Start Voice Activity Detection — emits group:call:speaking events */
  const startVAD = useCallback((stream: MediaStream, groupId: string) => {
    if (vadIntervalRef.current) clearInterval(vadIntervalRef.current);
    try {
      const actx = new AudioContext();
      const src = actx.createMediaStreamSource(stream);
      const analyser = actx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.3;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      vadIntervalRef.current = window.setInterval(() => {
        analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        const avg = sum / buf.length;
        const isSpeaking = avg > 12;
        if (isSpeaking !== wasSpeakingRef.current) {
          wasSpeakingRef.current = isSpeaking;
          const myUserId = currentUserIdRef.current;
          setGroupCallParticipants((prev) =>
            prev.map((item) =>
              item.userId === myUserId
                ? { ...item, speaking: isSpeaking }
                : item,
            ),
          );
          socketRef.current?.emit("group:call:speaking", {
            groupId,
            speaking: isSpeaking,
          });
        }
      }, 150);
    } catch (e) {
      console.warn("[VAD] failed:", e);
    }
  }, []);

  const requestGroupCallStatus = useCallback((groupId: string) => {
    if (!groupId || !socketRef.current) return;
    socketRef.current.emit("group:call:status", { groupId });
  }, []);

  const stopGroupPeerStats = useCallback((targetUserId: string) => {
    const timer = groupPeerStatsTimersRef.current.get(targetUserId);
    if (typeof timer === "number") {
      window.clearInterval(timer);
      groupPeerStatsTimersRef.current.delete(targetUserId);
    }
    setParticipantLatencyMs((prev) => {
      if (!(targetUserId in prev)) return prev;
      const next = { ...prev };
      delete next[targetUserId];
      return next;
    });
  }, []);

  const updateGroupPeerLatency = useCallback(
    async (targetUserId: string, peer: RTCPeerConnection) => {
      try {
        const stats = await peer.getStats();
        let rttSec: number | null = null;

        stats.forEach((report) => {
          if (
            report.type === "candidate-pair" &&
            (report as RTCStats & { state?: string }).state === "succeeded"
          ) {
            const pair = report as RTCStats & {
              currentRoundTripTime?: number;
              nominated?: boolean;
              selected?: boolean;
            };
            const candidateRtt = pair.currentRoundTripTime;
            const selected = Boolean(pair.nominated || pair.selected);
            if (
              typeof candidateRtt === "number" &&
              Number.isFinite(candidateRtt) &&
              selected
            ) {
              rttSec = candidateRtt;
            }
          }

          if (rttSec == null && report.type === "remote-inbound-rtp") {
            const inbound = report as RTCStats & { roundTripTime?: number };
            if (
              typeof inbound.roundTripTime === "number" &&
              Number.isFinite(inbound.roundTripTime)
            ) {
              rttSec = inbound.roundTripTime;
            }
          }
        });

        if (rttSec == null) return;
        const latencyMs = Math.max(0, Math.round(rttSec * 1000));
        setParticipantLatencyMs((prev) =>
          prev[targetUserId] === latencyMs
            ? prev
            : { ...prev, [targetUserId]: latencyMs },
        );
      } catch {
        // Ignore transient getStats errors while renegotiating.
      }
    },
    [],
  );

  const logSelectedIceRoute = useCallback(
    async (peer: RTCPeerConnection, scope: string) => {
      try {
        const stats = await peer.getStats();
        let selectedPair: any = null;
        const localCandidates = new Map<
          string,
          { candidateType?: string; protocol?: string; relayProtocol?: string }
        >();
        const remoteCandidates = new Map<
          string,
          { candidateType?: string; protocol?: string; relayProtocol?: string }
        >();

        stats.forEach((report) => {
          if (report.type === "local-candidate") {
            localCandidates.set(
              report.id,
              report as {
                candidateType?: string;
                protocol?: string;
                relayProtocol?: string;
              },
            );
            return;
          }
          if (report.type === "remote-candidate") {
            remoteCandidates.set(
              report.id,
              report as {
                candidateType?: string;
                protocol?: string;
                relayProtocol?: string;
              },
            );
            return;
          }
          if (report.type === "candidate-pair") {
            const pair = report as any;
            if (
              pair.state === "succeeded" &&
              (pair.nominated || pair.selected)
            ) {
              selectedPair = pair;
            }
          }
        });

        if (!selectedPair) {
          console.warn(`[WebRTC][${scope}] selected candidate pair topilmadi`);
          return;
        }

        const pair: any = selectedPair;

        const local = pair.localCandidateId
          ? localCandidates.get(pair.localCandidateId)
          : undefined;
        const remote = pair.remoteCandidateId
          ? remoteCandidates.get(pair.remoteCandidateId)
          : undefined;

        console.log(`[WebRTC][${scope}] selected route`, {
          forceRelay: FORCE_WEBRTC_RELAY,
          localType: local?.candidateType,
          localProtocol: local?.protocol,
          localRelayProtocol: local?.relayProtocol,
          remoteType: remote?.candidateType,
          remoteProtocol: remote?.protocol,
          remoteRelayProtocol: remote?.relayProtocol,
          rttSec: pair.currentRoundTripTime,
        });
        // Surface in overlay event log
        const lt = local?.candidateType ?? "?";
        const rt = remote?.candidateType ?? "?";
        const rttMs = pair.currentRoundTripTime
          ? Math.round(pair.currentRoundTripTime * 1000)
          : null;
        const isP2P = lt !== "relay" && rt !== "relay";
        pushCallEvent(
          `route ${lt}↔${rt}${rttMs !== null ? ` (${rttMs}ms)` : ""} ${isP2P ? "P2P" : "TURN"}`,
          isP2P ? "ok" : "info",
        );
      } catch (err) {
        console.warn(`[WebRTC][${scope}] getStats route log xato:`, err);
      }
    },
    [pushCallEvent],
  );

  const selectedAudioOutputRef = useRef(selectedAudioOutput);
  selectedAudioOutputRef.current = selectedAudioOutput;
  const speakerVolumeRef = useRef(speakerVolume);
  speakerVolumeRef.current = speakerVolume;

  const ensureGroupAudioGraph = useCallback(() => {
    let ctx = groupAudioContextRef.current;
    if (!ctx || ctx.state === "closed") {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      ctx = new AudioContextClass();
      groupAudioContextRef.current = ctx;
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => { });
    }

    let master = groupAudioMasterGainRef.current;
    let dest = groupAudioDestinationRef.current;

    if (!dest || !master) {
      dest = ctx.createMediaStreamDestination();
      groupAudioDestinationRef.current = dest;

      master = ctx.createGain();
      master.gain.value = 1.0;

      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      master.connect(silentGain);
      silentGain.connect(ctx.destination);
      groupAudioSilentGainRef.current = silentGain;

      groupAudioMasterGainRef.current = master;
    }

    return { ctx, dest, master };
  }, []);

  const syncGroupRemoteAudio = useCallback(() => {
    // In group calls, each participant has a dedicated HTMLAudioElement in groupParticipantAudiosRef.
    // remoteAudioRef is kept inactive/paused to prevent duplicate playback / acoustic echo.
    const audio = remoteAudioRef.current;
    if (audio) {
      audio.srcObject = null;
      try {
        audio.pause();
      } catch { }
    }
  }, []);

  const attachGroupParticipantTrack = useCallback(
    (targetUserId: string, track: MediaStreamTrack) => {
      // 1. Direct dedicated HTMLAudioElement for this participant (rock-solid native WebRTC playback)
      let audioEl = groupParticipantAudiosRef.current.get(targetUserId);
      if (!audioEl) {
        audioEl = document.createElement("audio");
        audioEl.autoplay = true;
        (audioEl as any).playsInline = true;
        audioEl.style.display = "none";
        document.body.appendChild(audioEl);
        groupParticipantAudiosRef.current.set(targetUserId, audioEl);
      }
      const stream = new MediaStream([track]);
      audioEl.srcObject = stream;
      audioEl.muted = false;
      audioEl.play().catch(() => { });
      const savedVol = participantVolumesRef.current[targetUserId] ?? 100;
      audioEl.volume = Math.max(
        0,
        Math.min(
          1,
          (savedVol / 100) * toMediaElementVolume(speakerVolumeRef.current),
        ),
      );
      if (
        selectedAudioOutputRef.current &&
        typeof (audioEl as any).setSinkId === "function"
      ) {
        (audioEl as any)
          .setSinkId(selectedAudioOutputRef.current)
          .catch((err: any) => {
            console.warn("[WebRTC] group audio setSinkId failed:", err);
          });
      }

      let attempts = 0;
      const tryPlay = () => {
        if (callStatusRef.current === "idle") return;
        attempts++;
        audioEl!
          .play()
          .then(() => {
            console.log(
              `[WebRTC] Group remote audio playing for ${targetUserId} (attempt ${attempts})`,
            );
          })
          .catch((err) => {
            console.warn(
              `[WebRTC] group audio.play() for ${targetUserId} attempt ${attempts} failed:`,
              err,
            );
            if (attempts < 20) {
              setTimeout(tryPlay, 300);
            }
          });
      };
      tryPlay();

      track.onunmute = () => {
        console.log(
          `[WebRTC] Group remote audio track unmuted for ${targetUserId}`,
        );
        attempts = 0;
        tryPlay();
      };

      // 2. Also maintain WebAudio graph for visualizer / CallOverlay level meters
      try {
        const { ctx, master } = ensureGroupAudioGraph();
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => { });
        }

        const prev = groupAudioNodesRef.current.get(targetUserId);
        if (prev) {
          if (prev.track.id === track.id) {
            groupRemoteAudioTracksRef.current.set(targetUserId, track);
            return;
          }
          try {
            prev.source.disconnect();
            prev.gain.disconnect();
          } catch { }
          groupAudioNodesRef.current.delete(targetUserId);
        }

        const source = ctx.createMediaStreamSource(stream);
        const gain = ctx.createGain();
        gain.gain.value = Math.max(0, savedVol / 100);

        source.connect(gain);
        gain.connect(master);

        groupAudioNodesRef.current.set(targetUserId, {
          source,
          gain,
          stream,
          track,
        });
        // Note: We deliberately do NOT call syncGroupRemoteAudio here.
        // Direct audioEl above handles playback; playing through remoteAudioRef simultaneously caused echo.
      } catch (err) {
        console.warn("[WebRTC] attachGroupParticipantTrack WebAudio warning:", err);
      }

      groupRemoteAudioTracksRef.current.set(targetUserId, track);
    },
    [ensureGroupAudioGraph],
  );

  const detachGroupParticipantTrack = useCallback((targetUserId: string) => {
    const audioEl = groupParticipantAudiosRef.current.get(targetUserId);
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.srcObject = null;
        audioEl.remove();
      } catch { }
      groupParticipantAudiosRef.current.delete(targetUserId);
    }

    const node = groupAudioNodesRef.current.get(targetUserId);
    if (node) {
      try {
        node.source.disconnect();
        node.gain.disconnect();
      } catch { }
      groupAudioNodesRef.current.delete(targetUserId);
    }
    groupRemoteAudioTracksRef.current.delete(targetUserId);
  }, []);

  const removeGroupPeerConnection = useCallback(
    (targetUserId: string) => {
      stopGroupPeerStats(targetUserId);
      const peer = groupPeerConnectionsRef.current.get(targetUserId);
      if (peer) {
        peer.close();
        groupPeerConnectionsRef.current.delete(targetUserId);
      }
      groupRemoteDescriptionSetRef.current.delete(targetUserId);
      groupRemoteIceCandidatesBufferRef.current.delete(targetUserId);
      detachGroupParticipantTrack(targetUserId);
    },
    [detachGroupParticipantTrack, stopGroupPeerStats],
  );

  const setupGroupPeerConnection = useCallback(
    (targetUserId: string) => {
      removeGroupPeerConnection(targetUserId);

      const peer = new RTCPeerConnection(getRtcConfiguration());

      const localStream = localCallStreamRef.current;
      if (localStream) {
        localStream
          .getTracks()
          .forEach((track) => peer.addTrack(track, localStream));
      }

      groupRemoteDescriptionSetRef.current.set(targetUserId, false);
      // ⚠️ DO NOT reset buffer if it already has candidates buffered during ringing.
      // Only initialize if not present.
      if (!groupRemoteIceCandidatesBufferRef.current.has(targetUserId)) {
        groupRemoteIceCandidatesBufferRef.current.set(targetUserId, []);
      }

      peer.onicecandidate = (event) => {
        if (!event.candidate || !socketRef.current || !callGroupIdRef.current) {
          return;
        }
        socketRef.current.emit("group:call:ice-candidate", {
          groupId: callGroupIdRef.current,
          toUserId: targetUserId,
          candidate: event.candidate.toJSON(),
        });
      };

      peer.ontrack = (event) => {
        if (event.track.kind !== "audio") {
          return;
        }
        attachGroupParticipantTrack(targetUserId, event.track);
        event.track.onended = () => {
          detachGroupParticipantTrack(targetUserId);
        };
      };

      peer.onconnectionstatechange = () => {
        if (peer.connectionState === "connected") {
          void updateGroupPeerLatency(targetUserId, peer);
          void logSelectedIceRoute(peer, `group:${targetUserId}`);
        }
        if (
          peer.connectionState === "failed" ||
          peer.connectionState === "closed"
        ) {
          removeGroupPeerConnection(targetUserId);
        }
      };

      const existingTimer = groupPeerStatsTimersRef.current.get(targetUserId);
      if (typeof existingTimer === "number") {
        window.clearInterval(existingTimer);
        groupPeerStatsTimersRef.current.delete(targetUserId);
      }
      void updateGroupPeerLatency(targetUserId, peer);
      const timer = window.setInterval(() => {
        void updateGroupPeerLatency(targetUserId, peer);
      }, 2000);
      groupPeerStatsTimersRef.current.set(targetUserId, timer);

      groupPeerConnectionsRef.current.set(targetUserId, peer);
      return peer;
    },
    [
      attachGroupParticipantTrack,
      detachGroupParticipantTrack,
      logSelectedIceRoute,
      removeGroupPeerConnection,
      updateGroupPeerLatency,
    ],
  );

  const attachCallHandlers = useCallback(
    (socket: Socket) => {
      socket.on("call:offer", async (payload: IncomingCallPayload) => {
        if (!payload?.fromUserId || !payload?.sdp) {
          return;
        }
        // If we have a stale "in-call" or "calling" state with the SAME peer,
        // it means the other side restarted/reconnected (e.g. after app update).
        // Clean up our side so the new offer can be accepted instead of replying "busy".
        // Same call re-sent while it is still ringing here (socket reconnected in the background):
        // keep ringing, just take the newer offer. Tearing down and re-ringing would re-alert the phone.
        if (
          callStatusRef.current === "ringing" &&
          callPeerIdRef.current === payload.fromUserId &&
          !callGroupIdRef.current &&
          !payload.isUpdateResume
        ) {
          setIncomingCall(payload);
          return;
        }
        let stalePeerCleanup = false;
        if (
          callStatusRef.current !== "idle" &&
          callPeerIdRef.current === payload.fromUserId &&
          !callGroupIdRef.current
        ) {
          console.info(
            "[Call] Stale state with same peer — cleaning up before accepting new offer",
          );
          stopCall(true);
          stalePeerCleanup = true;
          // stopCall queues setCallStatus("idle"); ref updates on next render.
          // Manually align so the busy-check below passes immediately.
          callStatusRef.current = "idle";
        }
        if (callStatusRef.current !== "idle" && !stalePeerCleanup) {
          socket.emit("call:end", {
            recipientId: payload.fromUserId,
            reason: "busy",
          });
          return;
        }

        const callerUser = usersRef.current.find(
          (u) => u.id === payload.fromUserId,
        );
        const callerName = callerUser?.displayName ?? payload.fromUserId;

        // Auto-connect on update-resume (no confirmation/permission required from second party!)
        const isUpdateResume = Boolean(
          payload.isUpdateResume ||
          (updatingPeerResumeRef.current &&
            updatingPeerResumeRef.current.peerId === payload.fromUserId &&
            Date.now() - updatingPeerResumeRef.current.timestamp < 180000)
        );
        updatingPeerResumeRef.current = null;

        if (isUpdateResume) {
          console.info(
            `[Call] Update-resume offer from ${payload.fromUserId} — auto-connecting directly without asking permission!`,
          );
          setIncomingCall(payload);
          setCallPeerId(payload.fromUserId);
          toast.success(
            `${callerName} ilovasini yangiladi va qo'ng'iroqqa to'g'ridan-to'g'ri qayta ulandi!`,
          );
          void acceptCallRef.current(payload);
          return;
        }

        // Answered from the call notification while the app was closed.
        const pendingAnswer = pendingNativeAnswerRef.current;
        if (
          pendingAnswer &&
          Date.now() - pendingAnswer.at < 60000 &&
          (!pendingAnswer.callerId || pendingAnswer.callerId === payload.fromUserId)
        ) {
          pendingNativeAnswerRef.current = null;
          console.info(
            `[Call] Answered from notification before app start — accepting offer from ${payload.fromUserId}`,
          );
          setIncomingCall(payload);
          setCallPeerId(payload.fromUserId);
          void acceptCallRef.current(payload);
          return;
        }

        setIncomingCall(payload);
        setCallPeerId(payload.fromUserId);
        setCallStatus("ringing");
        await notifyIncoming("Incoming call", `${callerName} is calling you.`, {
          chatMode: "user",
          userId: payload.fromUserId,
          kind: "incoming-call",
        });
        // Show call notification via Wails & bring window to front
        ShowCallNotif(callerName).catch(() => { });
        ShowWindow().catch(() => { });

        // Check if Auto-Answer applies
        const autoCfg = autoAnswerConfigRef.current;
        const isAutoTarget =
          autoCfg.enabled &&
          (autoCfg.mode === "all" ||
            autoCfg.selectedUserIds.includes(payload.fromUserId));

        if (isAutoTarget) {
          console.info(
            `[AutoAnswer] Incoming call from ${payload.fromUserId} matches Auto-Answer rules!`,
          );
          toast(
            `🤖 Avto-javobgich: ${callerName} qo'ng'irog'i ${autoCfg.delaySeconds} soniyada qabul qilinadi...`,
            { icon: "📞", duration: 5000 },
          );

          if (autoAnswerTimerRef.current) {
            window.clearTimeout(autoAnswerTimerRef.current);
          }

          autoAnswerTimerRef.current = window.setTimeout(async () => {
            autoAnswerTimerRef.current = null;
            if (callStatusRef.current === "ringing") {
              console.info("[AutoAnswer] Auto accepting call now...");
              isAutoAnsweringRef.current = true;

              if (autoCfg.sendChatMessage && socketRef.current) {
                socketRef.current.emit("message:send", {
                  recipientId: payload.fromUserId,
                  text: `🤖 [Avto-javobgich (${autoCfg.voice === "uz-UZ-SardorNeural" ? "Sardor" : "Madina"
                    })]: ${autoCfg.greetingText}`,
                });
              }

              await acceptCallRef.current();
            }
          }, Math.max(1, autoCfg.delaySeconds) * 1000);
        }
        if (isNativeMobileRuntime) {
          await showMobileIncomingCallNotification(
            "Incoming call",
            `${callerName} is calling you.`,
            callerName,
          );
        }
      });

      socket.on(
        "call:answer",
        async (payload: {
          fromUserId: string;
          sdp: RTCSessionDescriptionInit;
        }) => {
          if (callAnswerTimeoutRef.current) {
            window.clearTimeout(callAnswerTimeoutRef.current);
            callAnswerTimeoutRef.current = null;
          }
          if (!peerConnectionRef.current || !payload?.sdp) {
            console.warn("[Call] call:answer received but no peer or sdp");
            return;
          }
          console.log(
            "[Call] call:answer received, setting remote description",
          );
          await peerConnectionRef.current.setRemoteDescription(
            new RTCSessionDescription(payload.sdp),
          );
          remoteDescriptionSetRef.current = true;
          // Flush any ICE candidates that arrived before remote description was set
          const buffered = remoteIceCandidatesBufferRef.current;
          remoteIceCandidatesBufferRef.current = [];
          for (const c of buffered) {
            await peerConnectionRef.current
              .addIceCandidate(new RTCIceCandidate(c))
              .catch(() => { });
          }
          setCallStatus("in-call");
          setCallMinimized(true);
          if (payload.fromUserId) {
            callPeerIdRef.current = payload.fromUserId;
            setCallPeerId(payload.fromUserId);
            const queued = pendingIceCandidatesRef.current;
            pendingIceCandidatesRef.current = [];
            for (const c of queued) {
              socketRef.current?.emit("call:ice-candidate", {
                recipientId: payload.fromUserId,
                candidate: c,
              });
            }
          }
        },
      );

      socket.on(
        "call:ice-candidate",
        async (payload: {
          fromUserId: string;
          candidate: RTCIceCandidateInit;
        }) => {
          if (!payload?.candidate) {
            return;
          }
          if (!peerConnectionRef.current || !remoteDescriptionSetRef.current) {
            remoteIceCandidatesBufferRef.current.push(payload.candidate);
            return;
          }
          await peerConnectionRef.current
            .addIceCandidate(new RTCIceCandidate(payload.candidate))
            .catch((err) => {
              console.warn("[WebRTC] addIceCandidate failed:", err);
            });
        },
      );

      socket.on(
        "call:renegotiate",
        async (payload: { fromUserId: string; type: string; sdp: any }) => {
          if (!peerConnectionRef.current) {
            // This device is idle: the call most likely runs on another device of the same account
            // (desktop + phone). Sending call:end from here would kill that live call — ignore instead.
            if (
              callStatusRef.current === "idle" ||
              callPeerIdRef.current !== payload?.fromUserId
            ) {
              console.info(
                `[WebRTC] call:renegotiate from ${payload?.fromUserId} ignored — this device is not in that call.`,
              );
              return;
            }
            console.warn(
              `[WebRTC] call:renegotiate from ${payload?.fromUserId} but peerConnection is null. Notifying peer.`,
            );
            if (payload?.fromUserId && socketRef.current?.connected) {
              socketRef.current.emit("call:end", {
                recipientId: payload.fromUserId,
                reason: "ended",
              });
            }
            return;
          }
          try {
            if (payload.type === "offer") {
              // Handle glare: if we're already in have-local-offer, rollback first
              if (
                peerConnectionRef.current.signalingState === "have-local-offer"
              ) {
                await peerConnectionRef.current.setLocalDescription({
                  type: "rollback",
                });
              }
              await peerConnectionRef.current.setRemoteDescription(
                new RTCSessionDescription(payload.sdp),
              );
              remoteDescriptionSetRef.current = true;
              // Qayta ulanishda to'planib qolgan ICE nomzodlarni darhol qo'shish
              const buffered = remoteIceCandidatesBufferRef.current;
              remoteIceCandidatesBufferRef.current = [];
              for (const c of buffered) {
                await peerConnectionRef.current
                  .addIceCandidate(new RTCIceCandidate(c))
                  .catch(() => { });
              }
              const answer = await peerConnectionRef.current.createAnswer();
              await peerConnectionRef.current.setLocalDescription(answer);
              socketRef.current?.emit("call:renegotiate", {
                recipientId: payload.fromUserId,
                type: "answer",
                sdp: answer,
              });
              // Check if remote started/stopped screenshare via transceiver direction (avoid muted jitter false-negatives)
              const hasVideo = peerConnectionRef.current
                .getTransceivers()
                .some((t) => {
                  const track = t.receiver?.track;
                  const dir = t.currentDirection;
                  return (
                    Boolean(track) &&
                    track.kind === "video" &&
                    track.readyState === "live" &&
                    (dir === "recvonly" || dir === "sendrecv")
                  );
                });
              if (hasVideo) {
                setIsRemoteScreenSharing(true);
              } else {
                remoteScreenStreamRef.current = null;
                if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
                setIsRemoteScreenSharing(false);
                setScreenFullscreen(false);
              }
            } else if (payload.type === "answer") {
              if (
                peerConnectionRef.current.signalingState === "have-local-offer"
              ) {
                await peerConnectionRef.current.setRemoteDescription(
                  new RTCSessionDescription(payload.sdp),
                );
                remoteDescriptionSetRef.current = true;
                const buffered = remoteIceCandidatesBufferRef.current;
                remoteIceCandidatesBufferRef.current = [];
                for (const c of buffered) {
                  await peerConnectionRef.current
                    .addIceCandidate(new RTCIceCandidate(c))
                    .catch(() => { });
                }
              }
            }
          } catch (e) {
            console.warn("[WebRTC] call:renegotiate error:", e);
          }
        },
      );

      socket.on(
        "call:peer-reconnecting",
        (payload: { fromUserId: string; timeoutSec?: number }) => {
          if (callStatusRef.current === "idle" || callGroupIdRef.current) return;
          console.warn("[WebRTC] Peer is reconnecting to network:", payload);
          peerReconnectingRef.current = true;
          setPeerReconnecting(true);
          const timeoutSec = payload.timeoutSec || 120;
          if (callDisconnectDeadlineRef.current === null) {
            callDisconnectDeadlineRef.current = Date.now() + timeoutSec * 1000;
          }
          toast("Suhbatdosh interneti vaqtincha uzildi. Qayta ulanish kutilmoqda...", {
            id: "peer-reconnect",
            duration: 4000,
          });
        },
      );

      socket.on("call:peer-reconnected", (payload: { peerId: string }) => {
        if (callStatusRef.current === "idle" || callGroupIdRef.current) return;
        console.info("[WebRTC] Peer reconnected successfully! Triggering ICE restart:", payload);
        peerReconnectingRef.current = false;
        setPeerReconnecting(false);
        callDisconnectDeadlineRef.current = null;
        toast.success("Suhbatdosh qayta ulandi! Aloqa tiklanmoqda...", {
          id: "peer-reconnect",
          duration: 3000,
        });
        void triggerDirectIceRestartRef.current?.();
      });

      socket.on("call:end", (payload?: DirectCallEndPayload) => {
        // Direct 1-on-1 call end should NOT kill an active group call
        if (callGroupIdRef.current) {
          return;
        }
        // The call that was answered from the notification is over: a new call from the same
        // person within the next minute must ring, not be picked up silently.
        if (
          pendingNativeAnswerRef.current &&
          (!pendingNativeAnswerRef.current.callerId ||
            pendingNativeAnswerRef.current.callerId === payload?.fromUserId)
        ) {
          pendingNativeAnswerRef.current = null;
        }
        if (payload?.reason === "update_restart" && payload?.fromUserId) {
          updatingPeerResumeRef.current = {
            peerId: payload.fromUserId,
            timestamp: Date.now(),
          };
        }
        if (callStatusRef.current !== "idle") {
          stopCall(true);
          playEndCallSound();
          toast(getCallEndToastText(payload?.reason));
        }
      });

      // ── LIVE CALL CAPTIONS (SUBTITLES) ──
      socket.on("call:caption", (payload: { speakerId: string; text: string; isFinal: boolean; lang?: string; timestamp?: number }) => {
        if (!payload?.text || !payload?.speakerId) return;
        if (payload.speakerId === currentUserIdRef.current) return;

        const speaker = usersRef.current.find((u) => u.id === payload.speakerId);
        const speakerName = speaker?.displayName || speaker?.username || "Suhbatdosh";

        const item: CallCaptionItem = {
          speakerId: payload.speakerId,
          speakerName,
          text: payload.text,
          isFinal: Boolean(payload.isFinal),
          timestamp: payload.timestamp || Date.now(),
        };
        captionsMapRef.current.set(payload.speakerId, item);
        setActiveCaptions(Array.from(captionsMapRef.current.values()));
      });

      socket.on("call:caption:state", (payload: { userId: string; enabled: boolean }) => {
        peerWantsCaptionsRef.current = Boolean(payload?.enabled);
        if (callStatusRef.current === "in-call" && !callMicMutedRef.current) {
          if (peerWantsCaptionsRef.current || captionsEnabledRef.current) {
            startSpeechRecognition();
          } else {
            stopSpeechRecognition();
          }
        }
      });

      socket.on("disconnect", () => {
        if (callStatusRef.current !== "idle") {
          console.warn("[WebRTC] Signaling socket disconnected during call. Waiting for reconnect...");
          if (!callDisconnectedTimerRef.current) {
            callDisconnectedTimerRef.current = window.setTimeout(() => {
              callDisconnectedTimerRef.current = null;
              if (callStatusRef.current !== "idle" && !socketRef.current?.connected) {
                stopCall(true);
                toast.error("Aloqa uzildi (3 daqiqa kutildi). Call tugatildi.");
              }
            }, 180000);
          }
        }
      });
    },
    [notifyIncoming, stopCall, startSpeechRecognition, stopSpeechRecognition],
  );

  const toggleReaction = useCallback(
    (messageId: string, emoji: string, isGroup?: boolean) => {
      const myId = currentUserIdRef.current;
      if (!myId) return;

      setMessageReactions((prev) => {
        const msgReactions = { ...(prev[messageId] || {}) };
        const userList = [...(msgReactions[emoji] || [])];
        const existsIndex = userList.indexOf(myId);
        if (existsIndex >= 0) {
          userList.splice(existsIndex, 1);
          if (userList.length === 0) {
            delete msgReactions[emoji];
          } else {
            msgReactions[emoji] = userList;
          }
        } else {
          userList.push(myId);
          msgReactions[emoji] = userList;
        }
        const next = { ...prev, [messageId]: msgReactions };
        try {
          localStorage.setItem("chat_message_reactions", JSON.stringify(next));
        } catch { }
        return next;
      });

      if (socketRef.current) {
        if (isGroup && selectedGroupIdRef.current) {
          socketRef.current.emit("group:message:react", {
            groupId: selectedGroupIdRef.current,
            messageId,
            emoji,
          });
        } else if (selectedUserIdRef.current) {
          socketRef.current.emit("message:react", {
            recipientId: selectedUserIdRef.current,
            messageId,
            emoji,
          });
        }
      }
    },
    [],
  );

  const attachChatHandlers = useCallback(
    (socket: Socket) => {
      socket.on("presence:update", (payload: PresencePayload) => {
        const isKnown = usersRef.current.some((user) => user.id === payload.userId);
        if (!isKnown && payload.userId !== currentUserIdRef.current) {
          fetchUsers().catch(() => undefined);
          return;
        }
        setUsers((prev) =>
          prev.map((user) =>
            user.id === payload.userId
              ? {
                ...user,
                isOnline: payload.isOnline,
                lastSeenAt: payload.lastSeenAt ?? user.lastSeenAt,
                clientType: payload.clientType ?? user.clientType,
                clientVersion: payload.clientVersion ?? user.clientVersion,
              }
              : user,
          ),
        );
      });

      socket.on(
        "status:changed",
        (payload: {
          userId: string;
          statusText: string | null;
          statusEmoji: string | null;
        }) => {
          setUsers((prev) =>
            prev.map((user) =>
              user.id === payload.userId
                ? {
                  ...user,
                  statusText: payload.statusText,
                  statusEmoji: payload.statusEmoji,
                }
                : user,
            ),
          );
          setCurrentUser((prev) =>
            prev && prev.id === payload.userId
              ? {
                ...prev,
                statusText: payload.statusText,
                statusEmoji: payload.statusEmoji,
              }
              : prev,
          );
        },
      );

      socket.on(
        "user:zerotier:updated",
        (payload: {
          userId: string;
          zerotierNetworks: ZeroTierNetwork[];
        }) => {
          setUsers((prev) =>
            prev.map((user) =>
              user.id === payload.userId
                ? {
                  ...user,
                  zerotierNetworks: payload.zerotierNetworks,
                }
                : user,
            ),
          );
          setProfileViewUser((prev) => {
            if (prev && prev.id === payload.userId) {
              return { ...prev, zerotierNetworks: payload.zerotierNetworks };
            }
            return prev;
          });
        },
      );

      socket.on(
        "user:profile-updated",
        (payload: {
          userId: string;
          displayName: string;
          username: string | null;
          avatarUrl: string | null;
        }) => {
          const isKnown = usersRef.current.some((user) => user.id === payload.userId);
          if (!isKnown && payload.userId !== currentUserIdRef.current) {
            fetchUsers().catch(() => undefined);
          }
          setUsers((prev) =>
            prev.map((user) =>
              user.id === payload.userId
                ? {
                  ...user,
                  displayName: payload.displayName,
                  username: payload.username,
                  avatarUrl: payload.avatarUrl,
                }
                : user,
            ),
          );
          // Also update currentUser if it's me
          setCurrentUser((prev) =>
            prev && prev.id === payload.userId
              ? {
                ...prev,
                displayName: payload.displayName,
                username: payload.username,
                avatarUrl: payload.avatarUrl,
              }
              : prev,
          );
          setProfileViewUser((prev) =>
            prev && prev.id === payload.userId
              ? {
                ...prev,
                displayName: payload.displayName,
                username: payload.username,
                avatarUrl: payload.avatarUrl,
              }
              : prev,
          );
        },
      );

      socket.on("typing:start", (payload: { fromUserId: string }) => {
        setTypingFromUserId(payload.fromUserId);
      });

      socket.on("typing:stop", (payload: { fromUserId: string }) => {
        setTypingFromUserId((prev) =>
          prev === payload.fromUserId ? null : prev,
        );
      });

      socket.on("scheduled:sent", (payload: { id: string }) => {
        setScheduledMessage((prev) => (prev?.id === payload.id ? null : prev));
      });

      socket.on("friend:request_received", (req: FriendRequestItem) => {
        setIncomingFriendRequests((prev) => [req, ...prev.filter((r) => r.id !== req.id)]);
        toast(`${req.user.displayName} sizga do'stlik so'rovi yubordi!`, {
          icon: "👋",
          duration: 5000,
        });
      });

      socket.on("friend:request_accepted", (payload: { friendshipId: string; user: PublicUser }) => {
        setIncomingFriendRequests((prev) => prev.filter((r) => r.id !== payload.friendshipId));
        setOutgoingFriendRequests((prev) => prev.filter((r) => r.id !== payload.friendshipId));
        toast.success(`${payload.user.displayName} do'stlik so'rovingizni qabul qildi!`, {
          icon: "🤝",
          duration: 5000,
        });
        fetchUsers().catch(() => undefined);
        fetchFriends().catch(() => undefined);
      });

      socket.on("friend:request_removed", (payload: { friendshipId: string }) => {
        setIncomingFriendRequests((prev) => prev.filter((r) => r.id !== payload.friendshipId));
        setOutgoingFriendRequests((prev) => prev.filter((r) => r.id !== payload.friendshipId));
        fetchUsers().catch(() => undefined);
      });

      socket.on("message:new", async (message: Message) => {
        const me = currentUserIdRef.current;
        const partnerId =
          message.senderId === me ? message.recipientId : message.senderId;
        updateChatActivity(partnerId, message.createdAt);

        const isPartnerKnown = usersRef.current.some((u) => u.id === partnerId);
        if (!isPartnerKnown && partnerId !== me) {
          fetchUsers().catch(() => undefined);
        }

        const meUser = usersRef.current.find((u) => u.id === me) ?? currentUser;
        const selected = selectedUserIdRef.current;
        const isActiveConversation =
          selected &&
          ((message.senderId === selected && message.recipientId === me) ||
            (message.senderId === me && message.recipientId === selected));

        let userIsActive = true;
        if (isActiveConversation && message.senderId === selected && message.recipientId === me) {
          userIsActive = await isUserActiveForReads();
        }

        if (isActiveConversation) {
          setMessages((prev) => {
            if (prev.some((item) => item.id === message.id)) {
              return prev;
            }
            return [...prev, message];
          });
          // If the incoming message is from the other user:
          if (message.senderId === selected && message.recipientId === me) {
            if (userIsActive) {
              socket.emit("message:read", { senderId: selected });
            } else {
              pendingReadSenderIdsRef.current.add(selected);
            }
          }
        }

        if (message.senderId !== me) {
          if (!isActiveConversation || !userIsActive) {
            setUnreadCounts((prev) => ({
              ...prev,
              [message.senderId]: (prev[message.senderId] || 0) + 1,
            }));
            // Check for @mention of current user
            if (message.text && messageMentionsUser(message.text, meUser)) {
              setMentionCounts((prev) => ({
                ...prev,
                [message.senderId]: (prev[message.senderId] || 0) + 1,
              }));
            }
          }
          const senderName =
            usersRef.current.find((item) => item.id === message.senderId)
              ?.displayName ?? "New message";
          const body = buildMessagePreview(message);
          await notifyIncoming(senderName, body, {
            chatMode: "user",
            userId: message.senderId,
          });
        }
      });

      socket.on("messages:deleted", (payload: { messageIds: string[] }) => {
        const deletedSet = new Set(payload.messageIds);
        setMessages((prev) => prev.filter((m) => !deletedSet.has(m.id)));
      });

      socket.on("message:edited", (updated: Message) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === updated.id
              ? { ...m, text: updated.text, editedAt: updated.editedAt }
              : m,
          ),
        );
      });

      socket.on(
        "message:read",
        (payload: {
          readByUserId: string;
          readAt: string;
          fromSenderId?: string;
        }) => {
          setMessages((prev) =>
            prev.map((m) => {
              // If I sent it and the recipient read it
              if (
                m.senderId === currentUserIdRef.current &&
                m.recipientId === payload.readByUserId &&
                !m.readAt
              ) {
                return { ...m, readAt: payload.readAt };
              }
              // If someone else sent it and I read it (fromSenderId present)
              if (
                payload.fromSenderId &&
                m.senderId === payload.fromSenderId &&
                m.recipientId === payload.readByUserId &&
                !m.readAt
              ) {
                return { ...m, readAt: payload.readAt };
              }
              return m;
            }),
          );

          // If I'm currently in this conversation as sender, mark read receipts as seen.
          const isChatOpenAndFocused =
            selectedUserIdRef.current === payload.readByUserId &&
            payload.readByUserId !== currentUserIdRef.current &&
            document.hasFocus() &&
            (!isNativeMobileRuntime ||
              (isAppActiveRef.current && isMobileChatOpenRef.current));

          if (isChatOpenAndFocused) {
            socket.emit("message:seen", { recipientId: payload.readByUserId });
          }
        },
      );

      socket.on(
        "message:seen",
        (payload: {
          senderId: string;
          recipientId: string;
          seenAt: string;
        }) => {
          setMessages((prev) =>
            prev.map((m) => {
              if (
                m.senderId === payload.senderId &&
                m.recipientId === payload.recipientId &&
                m.readAt &&
                !m.seenAt
              ) {
                return { ...m, seenAt: payload.seenAt };
              }
              return m;
            }),
          );
        },
      );

      socket.on(
        "message:react",
        (payload: { messageId: string; userId: string; emoji: string }) => {
          if (!payload?.messageId || !payload?.emoji) return;
          setMessageReactions((prev) => {
            const msgReactions = { ...(prev[payload.messageId] || {}) };
            const userList = [...(msgReactions[payload.emoji] || [])];
            if (!userList.includes(payload.userId)) {
              userList.push(payload.userId);
              msgReactions[payload.emoji] = userList;
            }
            const next = { ...prev, [payload.messageId]: msgReactions };
            try {
              localStorage.setItem("chat_message_reactions", JSON.stringify(next));
            } catch { }
            return next;
          });
        },
      );

      socket.on(
        "group:message:react",
        (payload: {
          groupId: string;
          messageId: string;
          userId: string;
          emoji: string;
        }) => {
          if (!payload?.messageId || !payload?.emoji) return;
          setMessageReactions((prev) => {
            const msgReactions = { ...(prev[payload.messageId] || {}) };
            const userList = [...(msgReactions[payload.emoji] || [])];
            if (!userList.includes(payload.userId)) {
              userList.push(payload.userId);
              msgReactions[payload.emoji] = userList;
            }
            const next = { ...prev, [payload.messageId]: msgReactions };
            try {
              localStorage.setItem("chat_message_reactions", JSON.stringify(next));
            } catch { }
            return next;
          });
        },
      );

      // ── P2P ZeroTier File Transfer Listeners ──
      socket.on(
        "p2p:incoming-transfer",
        (payload: {
          fromUserId: string;
          transferId: string;
          fileName: string;
          fileSize: number;
          senderName?: string;
        }) => {
          if (!payload?.transferId) return;
          setP2pTransfers((prev) => ({
            ...prev,
            [payload.transferId]: {
              id: payload.transferId,
              peerUserId: payload.fromUserId,
              peerName: payload.senderName || "Do'stingiz",
              fileName: payload.fileName,
              fileSize: payload.fileSize,
              status: "incoming",
              isReceiver: true,
              bytes: 0,
              speed: "0 MB/s",
              percent: 0,
            },
          }));
          toast(
            `🌐 ZeroTier P2P: ${payload.senderName || "Foydalanuvchi"} sizga fayl yubormoqchi (${payload.fileName})`,
            { icon: "📁", duration: 7000 },
          );
        },
      );

      socket.on(
        "p2p:transfer-accepted",
        (payload: {
          fromUserId: string;
          transferId: string;
          receiverIp: string;
          port: number;
          secretToken: string;
        }) => {
          if (!payload?.transferId) return;
          setP2pTransfers((prev) => {
            const item = prev[payload.transferId];
            if (!item) return prev;
            if (item.filePath) {
              void StartP2PSender(
                item.id,
                item.filePath,
                payload.receiverIp,
                payload.port,
                payload.secretToken,
              );
            }
            return {
              ...prev,
              [payload.transferId]: {
                ...item,
                status: "transferring",
                receiverIp: payload.receiverIp,
              },
            };
          });
          toast.success("ZeroTier P2P qabul qilindi! Uzatish boshlandi.");
        },
      );

      socket.on(
        "p2p:transfer-declined",
        (payload: { fromUserId: string; transferId: string; reason?: string }) => {
          if (!payload?.transferId) return;
          setP2pTransfers((prev) => {
            const item = prev[payload.transferId];
            if (!item) return prev;
            return {
              ...prev,
              [payload.transferId]: {
                ...item,
                status: "declined",
                error: payload.reason || "Qabul qiluvchi rad etdi",
              },
            };
          });
          toast.error("ZeroTier P2P: Foydalanuvchi faylni rad etdi.");
        },
      );

      socket.on(
        "p2p:transfer-cancelled",
        (payload: { fromUserId: string; transferId: string }) => {
          if (!payload?.transferId) return;
          void CancelP2PTransfer(payload.transferId);
          setP2pTransfers((prev) => {
            const copy = { ...prev };
            delete copy[payload.transferId];
            return copy;
          });
          toast("ZeroTier P2P uzatish bekor qilindi.", { icon: "ℹ️" });
        },
      );

      socket.on(
        "p2p:transfer-completed",
        (payload: { fromUserId: string; transferId: string }) => {
          if (!payload?.transferId) return;
          setP2pTransfers((prev) => {
            const item = prev[payload.transferId];
            if (!item) return prev;
            return {
              ...prev,
              [payload.transferId]: {
                ...item,
                status: "completed",
                percent: 100,
              },
            };
          });
        },
      );
    },
    [fetchUsers, notifyIncoming],
  );

  const attachGroupHandlers = useCallback(
    (socket: Socket) => {
      socket.on("group:created", (group: Group) => {
        setGroups((prev) => {
          if (prev.some((g) => g.id === group.id)) {
            return prev.map((g) => (g.id === group.id ? group : g));
          }
          return [group, ...prev];
        });
      });

      socket.on("group:updated", (group: Group) => {
        setGroups((prev) => {
          const exists = prev.some((g) => g.id === group.id);
          if (!exists) {
            return [group, ...prev];
          }
          return prev.map((g) => (g.id === group.id ? group : g));
        });
      });

      socket.on("group:removed", (payload: { groupId: string }) => {
        setGroups((prev) => prev.filter((g) => g.id !== payload.groupId));
        if (selectedGroupIdRef.current === payload.groupId) {
          setSelectedGroupId("");
          setGroupMessages([]);
        }
      });

      socket.on("group:message:new", async (message: GroupMessage) => {
        updateChatActivity(message.groupId, message.createdAt);
        const me = currentUserIdRef.current;
        const meUser = usersRef.current.find((u) => u.id === me) ?? currentUser;
        const selectedGrp = selectedGroupIdRef.current;

        let userIsActive = true;
        if (message.groupId === selectedGrp && message.senderId !== me) {
          userIsActive = await isUserActiveForReads();
        }

        if (message.groupId === selectedGrp) {
          setGroupMessages((prev) => {
            if (prev.some((m) => m.id === message.id)) return prev;
            return [...prev, message];
          });
          if (userIsActive) {
            markGroupMessagesSeen(message.groupId, [message]);
          } else {
            pendingSeenGroupIdsRef.current.add(message.groupId);
          }
        }

        if (message.senderId !== me) {
          if (message.groupId !== selectedGrp || !userIsActive) {
            setUnreadCounts((prev) => ({
              ...prev,
              [message.groupId]: (prev[message.groupId] || 0) + 1,
            }));
            // Check for @mention of current user
            if (message.text && messageMentionsUser(message.text, meUser)) {
              setMentionCounts((prev) => ({
                ...prev,
                [message.groupId]: (prev[message.groupId] || 0) + 1,
              }));
            }
          }
          const senderName = message.sender?.displayName ?? "Group message";
          const body = buildMessagePreview(message as unknown as Message);
          await notifyIncoming(senderName, body, {
            chatMode: "group",
            groupId: message.groupId,
          });
        }
      });

      socket.on("group:message:edited", (updated: GroupMessage) => {
        setGroupMessages((prev) =>
          prev.map((m) =>
            m.id === updated.id
              ? { ...m, text: updated.text, editedAt: updated.editedAt }
              : m,
          ),
        );
      });

      socket.on(
        "group:message:seen",
        (payload: {
          groupId: string;
          entries: Array<{
            messageId: string;
            userId: string;
            seenAt: string;
            user?: PublicUser;
          }>;
        }) => {
          if (
            !payload?.groupId ||
            !Array.isArray(payload.entries) ||
            payload.entries.length === 0
          ) {
            return;
          }

          setGroupMessages((prev) =>
            prev.map((msg) => {
              if (msg.groupId !== payload.groupId) {
                return msg;
              }

              const matched = payload.entries.filter(
                (entry) => entry.messageId === msg.id,
              );
              if (matched.length === 0) {
                return msg;
              }

              const seenMap = new Map(
                (msg.seenBy ?? []).map((row) => [row.userId, row]),
              );
              for (const row of matched) {
                if (!seenMap.has(row.userId)) {
                  seenMap.set(row.userId, {
                    id: `${row.messageId}:${row.userId}`,
                    messageId: row.messageId,
                    userId: row.userId,
                    seenAt: row.seenAt,
                    user: row.user,
                  });
                }
              }

              const mergedSeenBy = [...seenMap.values()].sort((a, b) => {
                return (
                  new Date(a.seenAt).getTime() - new Date(b.seenAt).getTime()
                );
              });

              return { ...msg, seenBy: mergedSeenBy };
            }),
          );
        },
      );

      socket.on(
        "group:typing:start",
        (payload: { groupId: string; fromUserId: string }) => {
          if (payload.groupId === selectedGroupIdRef.current) {
            setGroupTypingUserId(payload.fromUserId);
          }
        },
      );

      socket.on(
        "group:typing:stop",
        (payload: { groupId: string; fromUserId: string }) => {
          setGroupTypingUserId((prev) =>
            prev === payload.fromUserId ? null : prev,
          );
        },
      );

      // Group call handlers
      socket.on(
        "group:call:status",
        (payload: { groupId: string; userIds: string[] }) => {
          if (!payload?.groupId || !Array.isArray(payload.userIds)) return;
          const deduped = [
            ...new Set(
              payload.userIds.filter(
                (id) => typeof id === "string" && id.length > 0,
              ),
            ),
          ];
          setGroupActiveCallUsers((prev) => {
            if (deduped.length === 0) {
              if (!(payload.groupId in prev)) return prev;
              const next = { ...prev };
              delete next[payload.groupId];
              return next;
            }
            const current = prev[payload.groupId] ?? [];
            if (
              current.length === deduped.length &&
              current.every((id, idx) => id === deduped[idx])
            ) {
              return prev;
            }
            return { ...prev, [payload.groupId]: deduped };
          });
        },
      );

      socket.on(
        "group:call:offer",
        async (payload: {
          groupId: string;
          fromUserId: string;
          sdp: RTCSessionDescriptionInit;
        }) => {
          if (!payload?.groupId || !payload?.fromUserId || !payload?.sdp)
            return;

          setGroupActiveCallUsers((prev) => {
            const existing = new Set(prev[payload.groupId] ?? []);
            existing.add(payload.fromUserId);
            return { ...prev, [payload.groupId]: [...existing] };
          });

          if (callStatusRef.current === "idle") {
            callGroupIdRef.current = payload.groupId;
            setIncomingCall({
              fromUserId: payload.fromUserId,
              sdp: payload.sdp,
            });
            setCallPeerId(payload.fromUserId);
            setCallStatus("ringing");
            const callerUser = usersRef.current.find(
              (u) => u.id === payload.fromUserId,
            );
            const callerName = callerUser?.displayName ?? "Group call";
            await notifyIncoming(
              "Group Call",
              `${callerName} - Incoming group call.`,
              { chatMode: "group", groupId: payload.groupId },
            );
            ShowCallNotif(callerName).catch(() => { });
            if (isNativeMobileRuntime) {
              await showMobileIncomingCallNotification(
                "Group call",
                `${callerName} started a group call.`,
                callerName,
              );
            }
            return;
          }

          if (
            callStatusRef.current !== "in-call" ||
            callGroupIdRef.current !== payload.groupId ||
            !localCallStreamRef.current
          ) {
            return;
          }

          const existingPeer = groupPeerConnectionsRef.current.get(
            payload.fromUserId,
          );
          let peer = existingPeer;
          if (
            !peer ||
            peer.connectionState === "closed" ||
            peer.connectionState === "failed" ||
            peer.iceConnectionState === "failed" ||
            peer.iceConnectionState === "disconnected"
          ) {
            peer = setupGroupPeerConnection(payload.fromUserId);
          } else if (peer.signalingState === "have-local-offer") {
            try {
              await peer.setLocalDescription({ type: "rollback" });
            } catch {
              peer = setupGroupPeerConnection(payload.fromUserId);
            }
          }

          await peer.setRemoteDescription(
            new RTCSessionDescription(payload.sdp),
          );
          groupRemoteDescriptionSetRef.current.set(payload.fromUserId, true);

          const buffered =
            groupRemoteIceCandidatesBufferRef.current.get(payload.fromUserId) ??
            [];
          groupRemoteIceCandidatesBufferRef.current.set(payload.fromUserId, []);
          for (const candidate of buffered) {
            await peer
              .addIceCandidate(new RTCIceCandidate(candidate))
              .catch(() => { });
          }

          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          socketRef.current?.emit("group:call:answer", {
            groupId: payload.groupId,
            toUserId: payload.fromUserId,
            sdp: answer,
          });
        },
      );

      socket.on(
        "group:call:answer",
        async (payload: {
          groupId: string;
          fromUserId: string;
          sdp: RTCSessionDescriptionInit;
        }) => {
          if (!payload?.fromUserId || !payload?.sdp) return;
          const peer = groupPeerConnectionsRef.current.get(payload.fromUserId);
          if (!peer) return;
          await peer.setRemoteDescription(
            new RTCSessionDescription(payload.sdp),
          );
          groupRemoteDescriptionSetRef.current.set(payload.fromUserId, true);
          const buffered =
            groupRemoteIceCandidatesBufferRef.current.get(payload.fromUserId) ??
            [];
          groupRemoteIceCandidatesBufferRef.current.set(payload.fromUserId, []);
          for (const candidate of buffered) {
            await peer
              .addIceCandidate(new RTCIceCandidate(candidate))
              .catch(() => { });
          }
          setCallStatus("in-call");
          setCallMinimized(true);
        },
      );

      socket.on(
        "group:call:ice-candidate",
        async (payload: {
          groupId: string;
          fromUserId: string;
          candidate: RTCIceCandidateInit;
        }) => {
          if (!payload?.fromUserId || !payload?.candidate) return;
          const peer = groupPeerConnectionsRef.current.get(payload.fromUserId);
          // ⚠️ Even if peer not yet created (incoming during ringing), buffer the candidate.
          // It will be flushed once setRemoteDescription is called in acceptCall().
          if (
            !peer ||
            !groupRemoteDescriptionSetRef.current.get(payload.fromUserId)
          ) {
            const existing =
              groupRemoteIceCandidatesBufferRef.current.get(
                payload.fromUserId,
              ) ?? [];
            existing.push(payload.candidate);
            groupRemoteIceCandidatesBufferRef.current.set(
              payload.fromUserId,
              existing,
            );
            return;
          }
          await peer
            .addIceCandidate(new RTCIceCandidate(payload.candidate))
            .catch((err) => {
              console.warn("[WebRTC] group addIceCandidate failed:", err);
            });
        },
      );

      socket.on("group:call:end", (payload: { groupId: string }) => {
        if (!payload?.groupId) return;
        setGroupActiveCallUsers((prev) => {
          if (!(payload.groupId in prev)) return prev;
          const next = { ...prev };
          delete next[payload.groupId];
          return next;
        });

        if (payload.groupId !== callGroupIdRef.current) return;
        stopCall(true);
        playEndCallSound();
        toast("Group call ended.");
      });

      // ── GROUP CALL PARTICIPANT TRACKING ──
      socket.on(
        "group:call:join",
        (payload: { groupId: string; userId: string }) => {
          if (
            !payload?.groupId ||
            !payload?.userId ||
            payload.groupId !== callGroupIdRef.current
          ) {
            if (!payload?.groupId || !payload?.userId) {
              return;
            }
          }

          setGroupActiveCallUsers((prev) => {
            const existing = new Set(prev[payload.groupId] ?? []);
            existing.add(payload.userId);
            return { ...prev, [payload.groupId]: [...existing] };
          });

          if (payload.groupId !== callGroupIdRef.current) {
            return;
          }
          setGroupCallParticipants((prev) => {
            if (prev.some((p) => p.userId === payload.userId)) return prev;
            return [...prev, { userId: payload.userId, speaking: false }];
          });

          if (
            payload.userId === currentUserIdRef.current ||
            callStatusRef.current !== "in-call" ||
            !localCallStreamRef.current
          ) {
            return;
          }

          const existingPeer = groupPeerConnectionsRef.current.get(
            payload.userId,
          );
          if (
            existingPeer &&
            existingPeer.connectionState === "connected" &&
            (existingPeer.iceConnectionState === "connected" ||
              existingPeer.iceConnectionState === "completed")
          ) {
            return;
          }
          if (existingPeer) {
            removeGroupPeerConnection(payload.userId);
          }

          void (async () => {
            try {
              const peer = setupGroupPeerConnection(payload.userId);
              const offer = await peer.createOffer();
              await peer.setLocalDescription(offer);
              socketRef.current?.emit("group:call:offer", {
                groupId: payload.groupId,
                toUserId: payload.userId,
                sdp: offer,
              });
            } catch (err) {
              console.warn("[WebRTC] group offer on join failed:", err);
            }
          })();
        },
      );

      socket.on(
        "group:call:leave",
        (payload: { groupId: string; userId: string }) => {
          if (!payload?.groupId || !payload?.userId) return;

          setGroupActiveCallUsers((prev) => {
            const existing = prev[payload.groupId] ?? [];
            if (existing.length === 0) return prev;
            const nextUsers = existing.filter((id) => id !== payload.userId);
            const next = { ...prev };
            if (nextUsers.length === 0) {
              delete next[payload.groupId];
            } else {
              next[payload.groupId] = nextUsers;
            }
            return next;
          });

          if (payload.groupId !== callGroupIdRef.current) return;
          removeGroupPeerConnection(payload.userId);
          setGroupCallParticipants((prev) =>
            prev.filter((p) => p.userId !== payload.userId),
          );
          if (groupPeerConnectionsRef.current.size === 0) {
            setCallStats((prev) => ({
              ...prev,
              upKbps: 0,
              downKbps: 0,
              rttMs: null,
              lossPct: null,
              isReconnecting: false,
            }));
          }
        },
      );

      socket.on(
        "group:call:speaking",
        (payload: { groupId: string; userId: string; speaking: boolean }) => {
          if (!payload?.groupId || payload.groupId !== callGroupIdRef.current)
            return;
          setGroupCallParticipants((prev) =>
            prev.map((p) =>
              p.userId === payload.userId
                ? { ...p, speaking: payload.speaking }
                : p,
            ),
          );

          // If speaking events arrive but we have no remote track for this user,
          // recover by re-negotiating a direct group peer link.
          if (
            payload.speaking &&
            payload.userId !== currentUserIdRef.current &&
            callStatusRef.current === "in-call" &&
            !!localCallStreamRef.current &&
            !groupRemoteAudioTracksRef.current.has(payload.userId)
          ) {
            const existingPeer = groupPeerConnectionsRef.current.get(
              payload.userId,
            );
            const state = existingPeer?.connectionState;
            const shouldReconnect =
              !existingPeer ||
              state === "failed" ||
              state === "closed" ||
              state === "disconnected";
            if (!shouldReconnect) {
              return;
            }

            if (existingPeer) {
              removeGroupPeerConnection(payload.userId);
            }

            void (async () => {
              try {
                const peer = setupGroupPeerConnection(payload.userId);
                const offer = await peer.createOffer();
                await peer.setLocalDescription(offer);
                socketRef.current?.emit("group:call:offer", {
                  groupId: payload.groupId,
                  toUserId: payload.userId,
                  sdp: offer,
                });
              } catch (err) {
                console.warn(
                  "[WebRTC] group offer on speaking recovery failed:",
                  err,
                );
              }
            })();
          }
        },
      );
    },
    [
      markGroupMessagesSeen,
      notifyIncoming,
      removeGroupPeerConnection,
      setupGroupPeerConnection,
      showMobileIncomingCallNotification,
      stopCall,
    ],
  );

  const syncZeroTierNetworks = useCallback(async (activeSocket?: Socket | null) => {
    if (!isWailsRuntime) return;
    try {
      const nets = await GetZeroTierNetworks();
      if (Array.isArray(nets)) {
        setMyZeroTierNetworks(nets as ZeroTierNetwork[]);
        const sock = activeSocket || socketRef.current;
        if (sock?.connected) {
          sock.emit("user:zerotier:sync", { networks: nets });
        } else {
          void api.put("/users/zerotier", { networks: nets }).catch(() => { });
        }
      }
    } catch (e) {
      console.error("[ZeroTier] Sync error:", e);
    }
  }, []);

  useEffect(() => {
    if (!token || (appLocked && appLockEnabled)) {
      return;
    }

    setIsSessionBootstrapping(true);
    setSessionBootstrapError(null);

    let cancelled = false;
    const run = async (attempt = 1): Promise<void> => {
      try {
        await fetchMe();
        await fetchUsers();
        await fetchGroups();
        await fetchFriends();
        if (cancelled) {
          return;
        }
        void syncZeroTierNetworks();
        setIsSessionBootstrapping(false);
        setSessionBootstrapError(null);
        const socket = createSocket(token, appVersionRef.current);
        socketRef.current = socket;
        setIsSocketConnected(socket.connected);
        socket.on("connect", () => {
          hasSocketConnectedOnceRef.current = true;
          setIsSocketConnected(true);
          void syncZeroTierNetworks(socket);

          // Flush any ICE candidates that were queued while socket was down
          const target = callPeerIdRef.current;
          if (target && socket.connected && pendingIceCandidatesRef.current.length > 0) {
            console.info(
              `[WebRTC] Socket reconnected, flushing ${pendingIceCandidatesRef.current.length} queued ICE candidates`,
            );
            while (pendingIceCandidatesRef.current.length > 0) {
              const c = pendingIceCandidatesRef.current.shift();
              if (c) {
                socket.emit("call:ice-candidate", {
                  recipientId: target,
                  candidate: c,
                });
              }
            }
          }

          if (callDisconnectedTimerRef.current && callStatusRef.current !== "idle") {
            window.clearTimeout(callDisconnectedTimerRef.current);
            callDisconnectedTimerRef.current = null;
          }

          // If call is active during socket reconnection, heal connection
          if (callStatusRef.current === "in-call" && !callGroupIdRef.current) {
            const peer = peerConnectionRef.current;
            const isConnBad =
              !peer ||
              peer.iceConnectionState !== "connected" ||
              peer.connectionState !== "connected";
            if (iceRestartNeededRef.current || isConnBad) {
              console.info(
                "[WebRTC] Socket reconnected while call degraded — triggering auto ICE restart",
              );
              void triggerDirectIceRestartRef.current?.();
            }
          }

          if (selectedGroupIdRef.current) {
            requestGroupCallStatus(selectedGroupIdRef.current);
          }

          // Silent sync on reconnect: refresh message history if conversation is open
          if (selectedUserIdRef.current) {
            fetchMessages(selectedUserIdRef.current).catch(() => { });
          } else if (selectedGroupIdRef.current) {
            fetchGroupMessages(selectedGroupIdRef.current).catch(() => { });
          }

          // Flush offline queued messages automatically
          void flushOutboxQueueRef.current?.();
        });
        socket.on("disconnect", () => {
          setIsSocketConnected(false);
          if (callStatusRef.current !== "idle") {
            if (callDisconnectDeadlineRef.current === null) {
              callDisconnectDeadlineRef.current = Date.now() + 120000;
            }
          }
        });
        socket.on("connect_error", () => {
          setIsSocketConnected(false);
        });
        attachChatHandlers(socket);
        attachCallHandlers(socket);
        attachGroupHandlers(socket);
      } catch (error: any) {
        if (cancelled) return;
        const status = error?.response?.status;
        if (status === 401 || status === 403) {
          setIsSessionBootstrapping(false);
          toast.error("Session expired. Please log in again.");
          clearSession();
        } else if (attempt < 5) {
          await new Promise((r) => setTimeout(r, 2000));
          if (!cancelled) return run(attempt + 1);
        } else {
          setIsSessionBootstrapping(false);
          setSessionBootstrapError(
            "Serverga ulanib bo'lmadi. Session saqlandi, qayta urinib ko'ring.",
          );
          toast.error("Serverga ulanib bo'lmadi. Internetni tekshiring.");
        }
      }
    };

    run();

    return () => {
      cancelled = true;
      setIsSocketConnected(false);
      disconnectSocket(socketRef);
    };
  }, [
    attachCallHandlers,
    attachChatHandlers,
    attachGroupHandlers,
    clearSession,
    fetchMe,
    fetchGroups,
    fetchUsers,
    token,
    appLocked,
    appLockEnabled,
    sessionBootstrapNonce,
    requestGroupCallStatus,
  ]);

  useEffect(() => {
    const onOnline = () => {
      setNetworkOnline(true);
      if (callDisconnectedTimerRef.current) {
        window.clearTimeout(callDisconnectedTimerRef.current);
        callDisconnectedTimerRef.current = null;
      }
      callDisconnectDeadlineRef.current = null;
      peerReconnectingRef.current = false;
      setPeerReconnecting(false);
      toast.success("Internet tiklandi. Aloqa ulandi.", {
        id: "net-status",
        duration: 3000,
      });
      if (socketRef.current && !socketRef.current.connected) {
        console.info("[Network] Online event received — reconnecting socket immediately");
        socketRef.current.connect();
      }
      void flushOutboxQueueRef.current?.();
    };

    const onOffline = () => {
      setNetworkOnline(false);
      if (callStatusRef.current !== "idle") {
        if (callDisconnectDeadlineRef.current === null) {
          callDisconnectDeadlineRef.current = Date.now() + 120000;
        }
        toast("Internet uzildi. Qayta ulanish kutilmoqda...", {
          id: "net-status",
          duration: 5000,
        });
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [stopCall]);

  useEffect(() => {
    if (!selectedUserId || !token || chatMode !== "user") {
      return;
    }
    fetchMessages(selectedUserId).catch((error) => {
      console.error(error);
      toast.error("Failed to load messages.");
    });
  }, [fetchMessages, selectedUserId, token, chatMode]);

  useEffect(() => {
    if (!selectedGroupId || !token || chatMode !== "group") {
      return;
    }
    requestGroupCallStatus(selectedGroupId);
    fetchGroupMessages(selectedGroupId).catch((error) => {
      console.error(error);
      toast.error("Failed to load group messages.");
    });
  }, [
    fetchGroupMessages,
    selectedGroupId,
    token,
    chatMode,
    requestGroupCallStatus,
  ]);



  const sendTypingSignal = useCallback(
    (isTyping: boolean) => {
      if (!selectedUserId || !socketRef.current) {
        return;
      }
      socketRef.current.emit(isTyping ? "typing:start" : "typing:stop", {
        recipientId: selectedUserId,
      });
    },
    [selectedUserId],
  );

  // ── P2P ZeroTier File Transfer Handlers ──
  const handleStartP2PTransfer = useCallback(async () => {
    if (chatMode !== "user" || !selectedUserId) {
      toast.error("Iltimos, avval shaxsiy chatni tanlang.");
      return;
    }
    const targetUser = users.find((u) => u.id === selectedUserId);
    if (!targetUser) {
      toast.error("Foydalanuvchi topilmadi.");
      return;
    }

    const file = await SelectFileForP2P();
    if (!file || !file.filePath) return;

    const transferId = "p2p_" + Date.now() + "_" + Math.random().toString(36).substring(2, 8);
    const item: P2PTransferItem = {
      id: transferId,
      peerUserId: targetUser.id,
      peerName: targetUser.displayName || targetUser.username || "Foydalanuvchi",
      fileName: file.fileName,
      fileSize: file.fileSize,
      filePath: file.filePath,
      status: "offered",
      isReceiver: false,
      bytes: 0,
      speed: "0 MB/s",
      percent: 0,
    };
    setP2pTransfers((prev) => ({ ...prev, [transferId]: item }));

    socketRef.current?.emit("p2p:transfer-request", {
      toUserId: targetUser.id,
      transferId,
      fileName: file.fileName,
      fileSize: file.fileSize,
      senderName: currentUser?.displayName || currentUser?.username || "Men",
    });
    toast.success("ZeroTier P2P: Fayl taklifi yuborildi!");
  }, [chatMode, selectedUserId, users, currentUser]);

  const handleAcceptP2P = useCallback(async (transfer: P2PTransferItem) => {
    const myZeroTierNets = await GetZeroTierNetworks();
    const myZtIp = myZeroTierNets?.find((n) => n.ip && n.status === "OK")?.ip || myZeroTierNets?.[0]?.ip;
    if (!myZtIp) {
      toast.error("ZeroTier IP topilmadi! ZeroTier tarmog'iga ulanganingizni tekshiring.");
      return;
    }

    const savePath = await SelectSaveFileForP2P(transfer.fileName);
    if (!savePath) return;

    setP2pTransfers((prev) => ({
      ...prev,
      [transfer.id]: { ...prev[transfer.id], status: "saving", filePath: savePath },
    }));

    const res = await StartP2PReceiver(transfer.id, savePath);
    if (!res || !res.port) {
      toast.error("Qabul qiluvchi portini ochib bo'lmadi.");
      setP2pTransfers((prev) => ({
        ...prev,
        [transfer.id]: { ...prev[transfer.id], status: "failed", error: "Port ochib bo'lmadi" },
      }));
      return;
    }

    socketRef.current?.emit("p2p:transfer-accept", {
      toUserId: transfer.peerUserId,
      transferId: transfer.id,
      receiverIp: myZtIp,
      port: res.port,
      secretToken: res.secretToken,
    });

    setP2pTransfers((prev) => ({
      ...prev,
      [transfer.id]: { ...prev[transfer.id], status: "transferring", receiverIp: myZtIp },
    }));
  }, []);

  const handleDeclineP2P = useCallback((transferId: string, peerUserId: string) => {
    socketRef.current?.emit("p2p:transfer-decline", { toUserId: peerUserId, transferId });
    setP2pTransfers((prev) => {
      const copy = { ...prev };
      delete copy[transferId];
      return copy;
    });
  }, []);

  const handleCancelP2P = useCallback(async (transferId: string, peerUserId: string) => {
    await CancelP2PTransfer(transferId);
    socketRef.current?.emit("p2p:transfer-cancel", { toUserId: peerUserId, transferId });
    setP2pTransfers((prev) => {
      const copy = { ...prev };
      delete copy[transferId];
      return copy;
    });
    toast("P2P uzatish bekor qilindi.", { icon: "ℹ️" });
  }, []);

  const handleOpenP2PFolder = useCallback(async (filePath?: string) => {
    if (!filePath) return;
    await OpenFolderAndSelect(filePath);
  }, []);

  const handleGetLocation = () => {
    setMessageType("LOCATION");
    setLocationAccuracy(null);
    toast("Detecting location...");

    const applyDetectedLocation = (
      lat: number,
      lng: number,
      accuracy?: number,
    ) => {
      if (
        typeof accuracy === "number" &&
        Number.isFinite(accuracy) &&
        accuracy > MAX_LOCATION_ACCURACY_M
      ) {
        toast.error(
          `Location accuracy is too low (~${Math.round(accuracy)}m). Move to open area and try again.`,
        );
        return false;
      }

      setLocationLat(String(lat));
      setLocationLng(String(lng));
      setLocationAccuracy(
        typeof accuracy === "number" && Number.isFinite(accuracy)
          ? accuracy
          : null,
      );
      const accuracyText =
        typeof accuracy === "number" && Number.isFinite(accuracy)
          ? ` (accuracy: ~${Math.round(accuracy)}m)`
          : "";
      toast.success(`Location detected!${accuracyText}`);
      return true;
    };

    // 1) Try native Windows Location API via Go backend (Wi-Fi triangulation, GPS — same as Chrome)
    const tryNativeGeo = async () => {
      try {
        const res = await GetGeoLocation();
        if (res && res.latitude && res.longitude && !res.error) {
          if (
            applyDetectedLocation(
              Number(res.latitude),
              Number(res.longitude),
              Number(res.accuracy),
            )
          ) {
            return;
          }
        }
      } catch { }
      // Fallback to browser geolocation API
      tryBrowserGeo();
    };

    // 2) Try navigator.geolocation (WebView2)
    const tryBrowserGeo = () => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            if (
              !applyDetectedLocation(
                position.coords.latitude,
                position.coords.longitude,
                position.coords.accuracy,
              )
            ) {
              toast.error(
                "Could not detect precise location. Check GPS/location settings and try again.",
              );
            }
          },
          () => {
            toast.error(
              "Location not detected. Enable device location and try again.",
            );
            setMessageType("TEXT");
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
        );
      } else {
        toast.error("Geolocation is not available on this device.");
        setMessageType("TEXT");
      }
    };

    tryNativeGeo();
  };

  const handleTextChange = (value: string) => {
    setMessageText(value);
    sendTypingSignal(true);
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      sendTypingSignal(false);
    }, 800);

    // ── Mention detection ──
    const cursorPos = textareaRef.current?.selectionStart ?? value.length;
    const textBeforeCursor = value.slice(0, cursorPos);
    const atMatch = textBeforeCursor.match(/@(\S*)$/);
    if (atMatch) {
      setShowMentionDropdown(true);
      setMentionQuery(atMatch[1].toLowerCase());
      setMentionStartIndex(cursorPos - atMatch[0].length);
      setMentionSelectedIdx(0);
    } else {
      setShowMentionDropdown(false);
      setMentionQuery("");
      setMentionStartIndex(-1);
      setMentionSelectedIdx(0);
    }
  };

  const syncComposerHeight = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const minHeight = 46;
    const maxHeight = 120;
    ta.style.height = `${minHeight}px`;
    const nextHeight = Math.min(
      maxHeight,
      Math.max(minHeight, ta.scrollHeight),
    );
    ta.style.height = `${nextHeight}px`;
    ta.style.overflowY = ta.scrollHeight > maxHeight ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    syncComposerHeight();
  }, [messageText, syncComposerHeight]);

  useEffect(() => {
    syncComposerHeight();
  }, [chatMode, selectedUserId, selectedGroupId, syncComposerHeight]);

  const mentionCandidates = useMemo(() => {
    if (!showMentionDropdown) return [];
    const memberList =
      chatMode === "group" && activeGroup?.members
        ? (activeGroup.members
          .map((m) => m.user)
          .filter(Boolean) as PublicUser[])
        : users;
    return memberList
      .filter((u) => u.id !== currentUser?.id)
      .filter(
        (u) =>
          u.displayName.toLowerCase().includes(mentionQuery) ||
          (u.username && u.username.toLowerCase().includes(mentionQuery)),
      )
      .slice(0, 8);
  }, [
    showMentionDropdown,
    mentionQuery,
    chatMode,
    activeGroup,
    users,
    currentUser,
  ]);

  const insertMention = (user: PublicUser) => {
    const before = messageText.slice(0, mentionStartIndex);
    const after = messageText.slice(
      textareaRef.current?.selectionStart ?? messageText.length,
    );
    const mentionText = mentionInsertText(user);
    const newText = before + mentionText + after;
    setMessageText(newText);
    setShowMentionDropdown(false);
    setMentionQuery("");
    setMentionStartIndex(-1);
    // Focus back on textarea
    setTimeout(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        const pos = before.length + mentionText.length;
        ta.setSelectionRange(pos, pos);
      }
    }, 0);
  };

  const handleSelectEmoji = useCallback(
    (emoji: string) => {
      const ta = textareaRef.current;
      const start = ta?.selectionStart ?? messageText.length;
      const end = ta?.selectionEnd ?? messageText.length;
      const before = messageText.slice(0, start);
      const after = messageText.slice(end);
      const newText = before + emoji + after;
      handleTextChange(newText);

      setTimeout(() => {
        if (ta) {
          ta.focus();
          const pos = start + emoji.length;
          ta.setSelectionRange(pos, pos);
        }
      }, 0);
    },
    [messageText],
  );

  // ── TEXT FORMATTING ACTIONS (Bold, Italic, Link, etc.) ──
  const applyFormatting = useCallback(
    (
      type:
        | "bold"
        | "italic"
        | "strike"
        | "mono"
        | "spoiler"
        | "underline"
        | "quote"
        | "clear",
    ) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (start == null || end == null || start === end) return;

      const selected = messageText.slice(start, end);
      let newText = "";
      let newCursorStart = start;
      let newCursorEnd = end;

      if (type === "clear") {
        let cleaned = selected;
        cleaned = cleaned.replace(/^(\*\*|\*|__|_|~~|`|\|\||> )+/, "");
        cleaned = cleaned.replace(/(\*\*|\*|__|_|~~|`|\|\|)+$/, "");
        newText = messageText.slice(0, start) + cleaned + messageText.slice(end);
        newCursorStart = start;
        newCursorEnd = start + cleaned.length;
      } else {
        let prefix = "";
        let suffix = "";

        switch (type) {
          case "bold":
            prefix = "**";
            suffix = "**";
            break;
          case "italic":
            prefix = "*";
            suffix = "*";
            break;
          case "strike":
            prefix = "~~";
            suffix = "~~";
            break;
          case "mono":
            prefix = "`";
            suffix = "`";
            break;
          case "spoiler":
            prefix = "||";
            suffix = "||";
            break;
          case "underline":
            prefix = "__";
            suffix = "__";
            break;
          case "quote":
            prefix = "> ";
            suffix = "";
            break;
        }

        if (
          prefix &&
          suffix &&
          selected.startsWith(prefix) &&
          selected.endsWith(suffix) &&
          selected.length >= prefix.length + suffix.length
        ) {
          // Unwrap selection
          const unwrapped = selected.slice(
            prefix.length,
            selected.length - suffix.length,
          );
          newText =
            messageText.slice(0, start) + unwrapped + messageText.slice(end);
          newCursorStart = start;
          newCursorEnd = start + unwrapped.length;
        } else if (
          prefix &&
          suffix &&
          start >= prefix.length &&
          messageText.slice(start - prefix.length, start) === prefix &&
          messageText.slice(end, end + suffix.length) === suffix
        ) {
          // Unwrap outer text
          newText =
            messageText.slice(0, start - prefix.length) +
            selected +
            messageText.slice(end + suffix.length);
          newCursorStart = start - prefix.length;
          newCursorEnd = end - prefix.length;
        } else {
          // Wrap selection
          const wrapped = prefix + selected + suffix;
          newText = messageText.slice(0, start) + wrapped + messageText.slice(end);
          newCursorStart = start + prefix.length;
          newCursorEnd = start + prefix.length + selected.length;
        }
      }

      setMessageText(newText);
      setShowFormatBar(false);
      setShowFormatDropdown(false);
      setShowLinkPrompt(false);

      setTimeout(() => {
        if (ta) {
          ta.focus();
          ta.setSelectionRange(newCursorStart, newCursorEnd);
        }
      }, 0);
    },
    [messageText],
  );

  const applyLinkFormatting = useCallback(
    (url: string) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (start == null || end == null || start === end) return;

      const selected = messageText.slice(start, end);
      const cleanUrl = url.trim() || "https://";
      const wrapped = `[${selected}](${cleanUrl})`;
      const newText =
        messageText.slice(0, start) + wrapped + messageText.slice(end);

      setMessageText(newText);
      setShowFormatBar(false);
      setShowFormatDropdown(false);
      setShowLinkPrompt(false);
      setLinkInputUrl("https://");

      setTimeout(() => {
        if (ta) {
          ta.focus();
          const pos = start + wrapped.length;
          ta.setSelectionRange(pos, pos);
        }
      }, 0);
    },
    [messageText],
  );

  /** Open profile popup for a mentioned user */
  const handleMentionClick = useCallback(
    (userId: string) => {
      const user = users.find((u) => u.id === userId);
      if (user) {
        setProfileViewUser(user);
      }
    },
    [users],
  );

  const applyRNNoiseFilter = async (
    rawStream: MediaStream,
  ): Promise<MediaStream> => {
    // If assets are compiling on startup, wait up to 800ms
    if (noiseReductionRef.current && !rnnoiseAssetsRef.current && rnnoiseInitPromiseRef.current) {
      try {
        await Promise.race([
          rnnoiseInitPromiseRef.current,
          new Promise((resolve) => setTimeout(resolve, 800)),
        ]);
      } catch { }
    }

    if (!noiseReductionRef.current || !rnnoiseAssetsRef.current) {
      try {
        const audioCtx = new AudioContext();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume();
        }
        const source = audioCtx.createMediaStreamSource(rawStream);
        const outputGain = audioCtx.createGain();
        outputGain.gain.value = normalizeVolumeLevel(micVolume);
        micGainNodeRef.current = outputGain;
        const destination = audioCtx.createMediaStreamDestination();
        source.connect(outputGain);
        outputGain.connect(destination);

        const silentGain = audioCtx.createGain();
        silentGain.gain.value = 0;
        outputGain.connect(silentGain);
        silentGain.connect(audioCtx.destination);

        const processedStream = destination.stream;
        const originalTracks = rawStream.getTracks();
        const cleanup = () => {
          originalTracks.forEach((ot) => ot.stop());
          if (micGainNodeRef.current === outputGain) {
            micGainNodeRef.current = null;
          }
          audioCtx.close().catch(() => { });
        };
        processedStream.getTracks().forEach((t) => {
          const oldStop = t.stop.bind(t);
          t.stop = () => {
            oldStop();
            cleanup();
          };
        });
        return processedStream;
      } catch {
        return rawStream;
      }
    }
    try {
      let audioCtx: AudioContext;
      try {
        audioCtx = new AudioContext({ sampleRate: 48000, latencyHint: "interactive" });
      } catch {
        audioCtx = new AudioContext({ latencyHint: "interactive" });
      }
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
      await RNNoiseNode.register(audioCtx, rnnoiseAssetsRef.current);
      const source = audioCtx.createMediaStreamSource(rawStream);
      const rnnoise = new RNNoiseNode(audioCtx);

      // 1. Highpass filter: 110Hz, Q=0.707 (cuts mechanical keyboard desk vibrations and boominess)
      const highpass = audioCtx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 110;
      highpass.Q.value = 0.707;

      // 2. Peaking notch filter: 3500Hz, Q=1.5, -8dB (cuts tactile/clicky switch acoustic resonant ping)
      const clickNotch = audioCtx.createBiquadFilter();
      clickNotch.type = "peaking";
      clickNotch.frequency.value = 3500;
      clickNotch.Q.value = 1.5;
      clickNotch.gain.value = -8;

      // 3. High-shelf filter: 7500Hz, -6dB (cuts harsh switch plastic/metal clatter)
      const highShelf = audioCtx.createBiquadFilter();
      highShelf.type = "highshelf";
      highShelf.frequency.value = 7500;
      highShelf.gain.value = -6;

      // 4. Dynamics compressor: smooths speech levels
      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -24;
      compressor.knee.value = 15;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.15;

      const outputGain = audioCtx.createGain();
      outputGain.gain.value = normalizeVolumeLevel(micVolume);
      micGainNodeRef.current = outputGain;

      const destination = audioCtx.createMediaStreamDestination();

      // Connect DSP chain:
      // source -> highpass -> clickNotch -> highShelf -> rnnoise (denoises + smart sample-accurate gating in worklet) -> compressor -> outputGain -> destination
      source.connect(highpass);
      highpass.connect(clickNotch);
      clickNotch.connect(highShelf);
      highShelf.connect(rnnoise);
      rnnoise.connect(compressor);
      compressor.connect(outputGain);
      outputGain.connect(destination);

      // Force Web Audio graph to tick by connecting to a silent hardware sink
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;
      outputGain.connect(silentGain);
      silentGain.connect(audioCtx.destination);

      // Fast 25ms polling for VAD updates
      const tickTimer = window.setInterval(() => {
        try {
          rnnoise.update(true);
        } catch { }
      }, 25);

      const processedStream = destination.stream;
      const originalTracks = rawStream.getTracks();

      // Sanity check: processed stream MUST contain a live audio track. Fall back to raw if not.
      const processedAudio = processedStream.getAudioTracks()[0];
      if (!processedAudio || processedAudio.readyState !== "live") {
        console.warn(
          "[RNNoise] Processed stream has no live audio track, falling back to raw mic",
        );
        window.clearInterval(tickTimer);
        try {
          audioCtx.close();
        } catch { }
        return rawStream;
      }

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        window.clearInterval(tickTimer);
        rnnoise.onstatus = null;
        originalTracks.forEach((ot) => ot.stop());
        if (micGainNodeRef.current === outputGain) {
          micGainNodeRef.current = null;
        }
        audioCtx.close().catch(() => { });
      };

      processedStream.getTracks().forEach((t) => {
        const oldStop = t.stop.bind(t);
        t.stop = () => {
          oldStop();
          cleanup();
        };
      });

      return processedStream;
    } catch (e: any) {
      console.error("RNNoise fallback:", e);
      toast.error("WASM Shovqin filtr yuklanmadi: " + e.message);
      return rawStream;
    }
  };

  const startVoiceRecording = async () => {
    if (isRecordingVoiceRef.current) return;
    try {
      const audioConstraints: any = {
        noiseSuppression: noiseReduction,
        echoCancellation: true,
        autoGainControl: true,
        googEchoCancellation: true,
        googAutoGainControl: true,
        googNoiseSuppression: noiseReduction,
        googHighpassFilter: true,
        googTypingNoiseDetection: noiseReduction,
        ...(selectedAudioInput
          ? { deviceId: { exact: selectedAudioInput } }
          : {}),
      };
      let stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
      });
      stream = await applyRNNoiseFilter(stream);
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });

      // Setup AnalyserNode for live waveform
      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;
      setRecordingWaveform([]);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tickWaveform = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        // Sample 32 bars from frequency data
        const bars: number[] = [];
        const step = Math.floor(dataArray.length / 32);
        for (let i = 0; i < 32; i++) {
          bars.push(dataArray[i * step] / 255);
        }
        setRecordingWaveform(bars);
        waveformAnimRef.current = requestAnimationFrame(tickWaveform);
      };
      waveformAnimRef.current = requestAnimationFrame(tickWaveform);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        const duration = Math.max(
          1,
          Math.round((Date.now() - recordStartedAtRef.current) / 1000),
        );
        audioCtx.close();

        if (shouldSendVoiceOnStopRef.current) {
          void sendVoiceBlobRef.current?.(blob, duration);
        } else {
          setVoiceBlob(null);
          setVoiceDurationSec(null);
          setMessageType("TEXT");
        }
      };

      recordStartedAtRef.current = Date.now();
      mediaRecorderRef.current = recorder;
      mediaStreamRef.current = stream;
      recorder.start();
      setMessageType("VOICE");
      setIsRecordingVoice(true);
      setRecordingDurationSec(0);

      if (recordTimerIntervalRef.current) clearInterval(recordTimerIntervalRef.current);
      recordTimerIntervalRef.current = window.setInterval(() => {
        setRecordingDurationSec(
          Math.round((Date.now() - recordStartedAtRef.current) / 1000),
        );
      }, 250);
    } catch {
      isHoldRecordingRef.current = false;
      toast.error("Could not access microphone.");
    }
  };

  const stopVoiceRecording = useCallback((shouldSend: boolean = true) => {
    shouldSendVoiceOnStopRef.current = shouldSend;
    isHoldRecordingRef.current = false;
    if (recordTimerIntervalRef.current) {
      clearInterval(recordTimerIntervalRef.current);
      recordTimerIntervalRef.current = null;
    }
    cancelAnimationFrame(waveformAnimRef.current);
    analyserRef.current = null;
    setRecordingWaveform([]);
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    setIsRecordingVoice(false);
    setRecordingDurationSec(0);
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    stopVoiceRecording(false);
    toast("Ovozli xabar bekor qilindi", { icon: "🗑️" });
  }, [stopVoiceRecording]);

  const handleMicMouseDown = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (isRecordingVoiceRef.current) {
      stopVoiceRecording(true);
      return;
    }
    recordMouseDownTimeRef.current = Date.now();
    isHoldRecordingRef.current = true;
    void startVoiceRecording();
  };

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (!isHoldRecordingRef.current) return;
      const holdDuration = Date.now() - recordMouseDownTimeRef.current;
      isHoldRecordingRef.current = false;

      if (holdDuration >= 500) {
        // Held for >= 500ms and released: SEND immediately!
        stopVoiceRecording(true);
      } else {
        // Quick click on PC: stay in toggle mode so user can speak and click Send!
      }
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (isRecordingVoiceRef.current) {
        if (e.key === "Escape") {
          e.preventDefault();
          cancelVoiceRecording();
        } else if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          stopVoiceRecording(true);
        }
      }
    };

    window.addEventListener("mouseup", handleGlobalMouseUp);
    window.addEventListener("touchend", handleGlobalMouseUp);
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => {
      window.removeEventListener("mouseup", handleGlobalMouseUp);
      window.removeEventListener("touchend", handleGlobalMouseUp);
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, [cancelVoiceRecording, stopVoiceRecording]);

  useEffect(() => {
    pendingAttachmentsRef.current = pendingAttachments;
  }, [pendingAttachments]);

  useEffect(() => {
    return () => {
      pendingAttachmentsRef.current.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, []);

  const queueComposerFiles = useCallback((files: File[]) => {
    const validFiles = files.filter((file) => file.size > 0);
    if (validFiles.length === 0) {
      return;
    }

    setPendingAttachments((prev) => {
      const next = [...prev];
      validFiles.forEach((file, index) => {
        next.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${index}`,
          file,
          previewUrl: file.type.startsWith("image/")
            ? URL.createObjectURL(file)
            : null,
        });
      });
      return next;
    });

    setSelectedFile(null);
    setVoiceBlob(null);
    setVoiceDurationSec(null);
    setLocationLat("");
    setLocationLng("");
    setLocationAccuracy(null);
    setMessageType("FILE");
  }, []);

  const removePendingAttachment = (attachmentId: string) => {
    setPendingAttachments((prev) => {
      const target = prev.find((item) => item.id === attachmentId);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      const next = prev.filter((item) => item.id !== attachmentId);
      if (next.length === 0 && messageType === "FILE") {
        setMessageType("TEXT");
      }
      return next;
    });
  };

  const clearPendingAttachments = () => {
    setPendingAttachments((prev) => {
      prev.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      return [];
    });
  };

  const handleComposerDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (event.dataTransfer?.types?.includes("Files")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      setComposerDragActive(true);
    }
  };

  const handleComposerDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setComposerDragActive(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) {
      queueComposerFiles(files);
    }
  };

  const uploadFile = async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    setUploadProgress(0);
    const response = await api.post<UploadResponse>("/upload", formData, {
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          setUploadProgress(
            Math.round((progressEvent.loaded * 100) / progressEvent.total),
          );
        }
      },
    });
    setUploadProgress(0);
    return response.data;
  };

  const sendVoiceBlob = useCallback(
    async (blob: Blob, durationSec: number) => {
      if (!networkOnline) {
        toast.error("Fayl yuklash uchun internet aloqasi kerak.");
        return;
      }
      setIsSending(true);
      try {
        const file = new File([blob], `voice-${Date.now()}.webm`, {
          type: "audio/webm",
        });
        const uploaded = await uploadFile(file);

        if (chatMode === "group") {
          const groupPayload = {
            groupId: selectedGroupId,
            type: "VOICE" as MessageType,
            fileUrl: uploaded.url,
            fileName: uploaded.fileName,
            fileMime: uploaded.fileMime,
            fileSize: uploaded.fileSize,
            durationSec,
          };
          await withSocketAck<GroupMessage>("group:message:send", groupPayload);
          updateChatActivity(selectedGroupId, Date.now());
        } else {
          const payload = {
            recipientId: selectedUserId,
            type: "VOICE" as MessageType,
            fileUrl: uploaded.url,
            fileName: uploaded.fileName,
            fileMime: uploaded.fileMime,
            fileSize: uploaded.fileSize,
            durationSec,
          };
          await withSocketAck<Message>("message:send", payload);
          updateChatActivity(selectedUserId, Date.now());
        }

        if (sendSound) playMessageSentSound();
      } catch (error) {
        toast.error(readAxiosMessage(error, "Ovozli xabar yuborilmadi."));
      } finally {
        setIsSending(false);
        setUploadProgress(0);
        setVoiceBlob(null);
        setVoiceDurationSec(null);
        setMessageType("TEXT");
      }
    },
    [
      chatMode,
      networkOnline,
      selectedGroupId,
      selectedUserId,
      sendSound,
      updateChatActivity,
      withSocketAck,
    ],
  );

  useEffect(() => {
    sendVoiceBlobRef.current = sendVoiceBlob;
  }, [sendVoiceBlob]);

  const applyRingtoneSource = useCallback(
    (sourceUrl: string, label: string) => {
      const safeUrl = setRingtoneSource(sourceUrl, label);
      setRingtoneUrl(safeUrl);
      setRingtoneLabel(label);
      toast.success("Ringtone applied");
    },
    [],
  );

  const applyDialToneSource = useCallback(
    (sourceUrl: string, label: string) => {
      const safeUrl = setDialToneSource(sourceUrl, label);
      setDialToneUrl(safeUrl);
      setDialToneLabel(label);
      toast.success("Outgoing tone applied");
    },
    [],
  );

  const useServerRingtone = useCallback(async () => {
    await SaveFileFromURL(DEFAULT_RINGTONE_URL, "ringtone.mp3");
    applyRingtoneSource(DEFAULT_RINGTONE_URL, "Server ringtone");
  }, [applyRingtoneSource]);

  const resetCustomRingtone = useCallback(() => {
    resetRingtoneSource();
    setRingtoneUrl(DEFAULT_RINGTONE_URL);
    setRingtoneLabel("Server ringtone");
    toast.success("Server ringtone restored");
  }, []);

  const resetCustomDialTone = useCallback(() => {
    resetDialToneSource();
    setDialToneUrl("");
    setDialToneLabel("Default dial tone");
    toast.success("Default outgoing tone restored");
  }, []);

  const handleRingtoneUpload = async (file: File) => {
    if (!file.type.startsWith("audio/")) {
      toast.error("Audio file tanlang");
      return;
    }
    setRingtoneUploading(true);
    try {
      const uploaded = await uploadFile(file);
      applyRingtoneSource(uploaded.url, uploaded.fileName || file.name);
    } catch (error) {
      console.error("Ringtone upload failed:", error);
      toast.error("Ringtone upload bo'lmadi");
    } finally {
      setRingtoneUploading(false);
    }
  };

  const handleDialToneUpload = async (file: File) => {
    if (!file.type.startsWith("audio/")) {
      toast.error("Audio file tanlang");
      return;
    }
    setDialToneUploading(true);
    try {
      const uploaded = await uploadFile(file);
      applyDialToneSource(uploaded.url, uploaded.fileName || file.name);
    } catch (error) {
      console.error("Dial tone upload failed:", error);
      toast.error("Outgoing tone upload bo'lmadi");
    } finally {
      setDialToneUploading(false);
    }
  };

  const previewRingtone = useCallback(() => {
    startRingtone(ringtoneUrl);
    window.setTimeout(() => stopAllCallSounds(), 5000);
  }, [ringtoneUrl]);

  const previewDialTone = useCallback(() => {
    startDialTone(dialToneUrl);
    window.setTimeout(() => stopAllCallSounds(), 5000);
  }, [dialToneUrl]);

  const flushOutboxQueue = useCallback(async () => {
    if (!socketRef.current?.connected || isFlushingOutboxRef.current) return;
    if (pendingOutboxQueueRef.current.length === 0) return;
    isFlushingOutboxRef.current = true;
    try {
      while (
        pendingOutboxQueueRef.current.length > 0 &&
        socketRef.current?.connected
      ) {
        const item = pendingOutboxQueueRef.current[0];
        try {
          const ack = await withSocketAck<any>(item.event, item.payload);
          pendingOutboxQueueRef.current.shift();
          if (item.chatMode === "user") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === item.id ? { ...ack, isPending: false } : m,
              ),
            );
          } else {
            setGroupMessages((prev) =>
              prev.map((m) =>
                m.id === item.id ? { ...ack, isPending: false } : m,
              ),
            );
          }
        } catch (err) {
          console.warn(
            "[Outbox] Send failed, will retry on next reconnect:",
            err,
          );
          break;
        }
      }
    } finally {
      isFlushingOutboxRef.current = false;
    }
  }, [withSocketAck]);
  flushOutboxQueueRef.current = flushOutboxQueue;

  const sendMessage = async (options?: { silent?: boolean }) => {
    if (editingMessage) {
      const trimmed = messageText.trim();
      if (!trimmed) {
        toast.error("Xabar matni bo'sh bo'lishi mumkin emas.");
        return;
      }
      setIsSending(true);
      try {
        if (editingMessage.isGroup) {
          await withSocketAck<GroupMessage>("group:message:edit", {
            messageId: editingMessage.id,
            text: trimmed,
          });
          setGroupMessages((prev) =>
            prev.map((m) =>
              m.id === editingMessage.id
                ? { ...m, text: trimmed, editedAt: new Date().toISOString() }
                : m,
            ),
          );
        } else {
          await withSocketAck<Message>("message:edit", {
            messageId: editingMessage.id,
            text: trimmed,
          });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === editingMessage.id
                ? { ...m, text: trimmed, editedAt: new Date().toISOString() }
                : m,
            ),
          );
        }
        setEditingMessage(null);
        setMessageText("");
        toast.success("Xabar tahrirlandi");
      } catch (err) {
        toast.error(readAxiosMessage(err, "Xabarni tahrirlab bo'lmadi."));
      } finally {
        setIsSending(false);
      }
      return;
    }

    if (chatMode === "user" && !selectedUserId) {
      toast("Select a user first.");
      return;
    }
    if (chatMode === "group" && !selectedGroupId) {
      toast("Select a group first.");
      return;
    }
    if (
      messageType === "TEXT" &&
      !messageText.trim() &&
      !selectedFile &&
      pendingAttachments.length === 0
    ) {
      return;
    }
    const isOffline = !networkOnline || !socketRef.current?.connected;
    if (isSending) return;

    setIsSending(true);
    try {
      if (chatMode === "group") {
        // ── GROUP MESSAGE ──
        const groupReplyToId =
          replyingToMessage && replyingToMessage.isGroup
            ? replyingToMessage.id
            : undefined;
        let groupPayload: Record<string, unknown> = {
          groupId: selectedGroupId,
          type: messageType,
          replyToId: groupReplyToId,
        };

        if (messageType === "TEXT") {
          const text = messageText.trim();
          if (!text) {
            return;
          }
          groupPayload.text = text;
        } else if (messageType === "LOCATION") {
          if (
            locationAccuracy !== null &&
            locationAccuracy > MAX_LOCATION_ACCURACY_M
          ) {
            toast.error(
              `Location is too approximate (~${Math.round(locationAccuracy)}m). Try again.`,
            );
            return;
          }
          const latitude = Number(locationLat);
          const longitude = Number(locationLng);
          if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
            toast.error("Invalid location values.");
            return;
          }
          groupPayload.latitude = latitude;
          groupPayload.longitude = longitude;
        } else {
          if (isOffline) {
            toast.error("Fayl yuklash uchun internet aloqasi kerak.");
            return;
          }
          if (messageType === "FILE") {
            const files =
              pendingAttachments.length > 0
                ? pendingAttachments.map((item) => item.file)
                : selectedFile
                  ? [selectedFile]
                  : [];
            if (files.length === 0) {
              toast.error("No file selected.");
              return;
            }

            for (const file of files) {
              const uploaded = await uploadFile(file);
              await withSocketAck<GroupMessage>("group:message:send", {
                groupId: selectedGroupId,
                type: "FILE",
                fileUrl: uploaded.url,
                fileName: uploaded.fileName,
                fileMime: uploaded.fileMime,
                fileSize: uploaded.fileSize,
                replyToId: groupReplyToId,
              });
            }
            groupPayload = null as any;
          } else {
            let file = selectedFile;
            if (!file && messageType === "VOICE" && voiceBlob) {
              file = new File([voiceBlob], `voice-${Date.now()}.webm`, {
                type: "audio/webm",
              });
            }
            if (!file) {
              toast.error("No file selected.");
              return;
            }
            const uploaded = await uploadFile(file);
            groupPayload = {
              ...groupPayload,
              fileUrl: uploaded.url,
              fileName: uploaded.fileName,
              fileMime: uploaded.fileMime,
              fileSize: uploaded.fileSize,
              durationSec:
                messageType === "VOICE"
                  ? (voiceDurationSec ?? undefined)
                  : undefined,
            };
          }
        }

        if (groupPayload) {
          if (isOffline) {
            const pendingId = "pending-" + Date.now();
            const localGroupMsg: GroupMessage = {
              id: pendingId,
              groupId: selectedGroupId,
              senderId: currentUserIdRef.current,
              type: messageType,
              text: (groupPayload.text as string) || null,
              createdAt: new Date().toISOString(),
              sender: currentUser ?? undefined,
              isPending: true,
            };
            setGroupMessages((prev) => [...prev, localGroupMsg]);
            pendingOutboxQueueRef.current.push({
              id: pendingId,
              chatMode: "group",
              targetId: selectedGroupId,
              event: "group:message:send",
              payload: groupPayload,
            });
            toast("Xabar saqlandi. Internet tiklanishi bilan ketadi.", {
              id: "outbox",
              icon: "🕒",
            });
          } else {
            await withSocketAck<GroupMessage>("group:message:send", groupPayload);
          }
        }
      } else {
        // ── USER MESSAGE ──
        const userReplyToId =
          replyingToMessage && !replyingToMessage.isGroup
            ? replyingToMessage.id
            : undefined;

        let payload:
          | {
            recipientId: string;
            type: MessageType;
            text: string;
            replyToId?: string;
          }
          | {
            recipientId: string;
            type: MessageType;
            fileUrl: string;
            fileName: string;
            fileMime: string;
            fileSize: number;
            durationSec?: number;
            replyToId?: string;
          }
          | {
            recipientId: string;
            type: MessageType;
            latitude: number;
            longitude: number;
            replyToId?: string;
          };

        if (messageType === "TEXT") {
          const text = messageText.trim();
          if (!text) {
            return;
          }
          payload = {
            recipientId: selectedUserId,
            type: "TEXT",
            text,
            replyToId: userReplyToId,
          };
        } else if (messageType === "LOCATION") {
          if (
            locationAccuracy !== null &&
            locationAccuracy > MAX_LOCATION_ACCURACY_M
          ) {
            toast.error(
              `Location is too approximate (~${Math.round(locationAccuracy)}m). Try again.`,
            );
            return;
          }
          const latitude = Number(locationLat);
          const longitude = Number(locationLng);
          if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
            toast.error("Invalid location values.");
            return;
          }
          payload = {
            recipientId: selectedUserId,
            type: "LOCATION",
            latitude,
            longitude,
            replyToId: userReplyToId,
          };
        } else {
          if (messageType === "FILE") {
            const files =
              pendingAttachments.length > 0
                ? pendingAttachments.map((item) => item.file)
                : selectedFile
                  ? [selectedFile]
                  : [];
            if (files.length === 0) {
              toast.error("No file selected.");
              return;
            }

            for (const file of files) {
              const uploaded = await uploadFile(file);
              await withSocketAck<Message>("message:send", {
                recipientId: selectedUserId,
                type: "FILE",
                fileUrl: uploaded.url,
                fileName: uploaded.fileName,
                fileMime: uploaded.fileMime,
                fileSize: uploaded.fileSize,
                replyToId: userReplyToId,
              });
            }
            payload = null as any;
          } else {
            let file = selectedFile;
            if (!file && messageType === "VOICE" && voiceBlob) {
              file = new File([voiceBlob], `voice-${Date.now()}.webm`, {
                type: "audio/webm",
              });
            }
            if (!file) {
              toast.error("No file selected.");
              return;
            }
            const uploaded = await uploadFile(file);
            payload = {
              recipientId: selectedUserId,
              type: messageType,
              fileUrl: uploaded.url,
              fileName: uploaded.fileName,
              fileMime: uploaded.fileMime,
              fileSize: uploaded.fileSize,
              durationSec:
                messageType === "VOICE"
                  ? (voiceDurationSec ?? undefined)
                  : undefined,
              replyToId: userReplyToId,
            };
          }
        }

        if (payload) {
          if (isOffline) {
            const pendingId = "pending-" + Date.now();
            const localMsg: Message = {
              id: pendingId,
              senderId: currentUserIdRef.current,
              recipientId: selectedUserId,
              type: messageType,
              text: (payload as any).text || null,
              createdAt: new Date().toISOString(),
              isPending: true,
            };
            setMessages((prev) => [...prev, localMsg]);
            pendingOutboxQueueRef.current.push({
              id: pendingId,
              chatMode: "user",
              targetId: selectedUserId,
              event: "message:send",
              payload,
            });
            toast("Xabar saqlandi. Internet tiklanishi bilan ketadi.", {
              id: "outbox",
              icon: "🕒",
            });
          } else {
            await withSocketAck<Message>("message:send", payload);
          }
        }
      }
      setMessageText("");
      setSelectedFile(null);
      clearPendingAttachments();
      setVoiceBlob(null);
      setVoiceDurationSec(null);
      setLocationLat("");
      setLocationLng("");
      setLocationAccuracy(null);
      setMessageType("TEXT");
      setReplyingToMessage(null);
      sendTypingSignal(false);
      if (chatMode === "group") {
        updateChatActivity(selectedGroupId, Date.now());
      } else {
        updateChatActivity(selectedUserId, Date.now());
      }
      if (!options?.silent && sendSound) playMessageSentSound();
    } catch (error) {
      toast.error(readAxiosMessage(error, "Message not sent."));
    } finally {
      setIsSending(false);
      setUploadProgress(0);
    }
  };

  const executeScheduledSend = async (
    item: NonNullable<typeof scheduledMessage>,
    now = false,
  ) => {
    if (scheduledTimerRef.current) {
      clearInterval(scheduledTimerRef.current);
      scheduledTimerRef.current = null;
    }
    setScheduledMessage(null);

    if (now) {
      try {
        await withSocketAck("scheduled:cancel", { id: item.id });
      } catch { }

      try {
        if (item.chatMode === "group") {
          await withSocketAck<GroupMessage>("group:message:send", {
            groupId: item.targetId,
            type: item.messageType,
            text: item.messageText,
          });
        } else {
          await withSocketAck<Message>("message:send", {
            recipientId: item.targetId,
            type: item.messageType,
            text: item.messageText,
          });
        }
        if (sendSound) {
          playMessageSentSound();
        }
        toast.success("Xabar darhol yuborildi! 🚀");
      } catch (err: any) {
        toast.error("Xabarni yuborishda xatolik: " + (err?.message || "Noma'lum xatolik"));
      }
    }
  };

  const handleStartSchedule = async (seconds: number) => {
    if (chatMode === "user" && !selectedUserId) {
      toast("Avval suhbatdoshni tanlang.");
      return;
    }
    if (chatMode === "group" && !selectedGroupId) {
      toast("Avval guruhni tanlang.");
      return;
    }
    if (
      messageType === "TEXT" &&
      !messageText.trim() &&
      !selectedFile &&
      pendingAttachments.length === 0
    ) {
      toast.error("Xabar bo'sh bo'lishi mumkin emas.");
      return;
    }

    const targetId = chatMode === "group" ? selectedGroupId : selectedUserId;
    const targetName =
      chatMode === "group"
        ? (groups.find((g) => g.id === selectedGroupId)?.name || "Guruh")
        : (users.find((u) => u.id === selectedUserId)?.displayName || "Foydalanuvchi");

    const textToSend = messageText.trim();
    let uploadedFileUrl: string | undefined = undefined;
    let uploadedFileName: string | undefined = undefined;
    let uploadedFileMime: string | undefined = undefined;
    let uploadedFileSize: number | undefined = undefined;

    try {
      if (messageType === "FILE") {
        const fileToUpload = pendingAttachments[0]?.file || selectedFile;
        if (fileToUpload) {
          toast("Fayl serverga yuklanmoqda...", { icon: "⏳" });
          const uploaded = await uploadFile(fileToUpload);
          uploadedFileUrl = uploaded.url;
          uploadedFileName = uploaded.fileName;
          uploadedFileMime = uploaded.fileMime;
          uploadedFileSize = uploaded.fileSize;
        }
      } else if (messageType === "VOICE" && voiceBlob) {
        const file = new File([voiceBlob], `voice-${Date.now()}.webm`, {
          type: "audio/webm",
        });
        const uploaded = await uploadFile(file);
        uploadedFileUrl = uploaded.url;
        uploadedFileName = uploaded.fileName;
        uploadedFileMime = uploaded.fileMime;
        uploadedFileSize = uploaded.fileSize;
      }

      const sendAtDate = new Date(Date.now() + seconds * 1000).toISOString();
      const schedulePayload: Record<string, unknown> = {
        chatMode,
        recipientId: chatMode === "user" ? targetId : undefined,
        groupId: chatMode === "group" ? targetId : undefined,
        type: messageType,
        text: textToSend || undefined,
        fileUrl: uploadedFileUrl,
        fileName: uploadedFileName,
        fileMime: uploadedFileMime,
        fileSize: uploadedFileSize,
        latitude: locationLat ? Number(locationLat) : undefined,
        longitude: locationLng ? Number(locationLng) : undefined,
        durationSec: voiceDurationSec ?? undefined,
        delaySeconds: seconds,
        sendAt: sendAtDate,
      };

      const ackRes = await withSocketAck<any>("message:schedule", schedulePayload);
      const serverId = ackRes?.message?.id || ackRes?.id || ("sched-" + Date.now());

      const item = {
        id: serverId,
        chatMode,
        targetId,
        targetName,
        messageText: textToSend,
        messageType,
        selectedFile: null,
        pendingAttachments: [],
        voiceBlob: null,
        voiceDurationSec,
        locationLat,
        locationLng,
        locationAccuracy,
        totalSec: seconds,
        remainingSec: seconds,
      };

      setScheduledMessage(item);
      setMessageText("");
      setSelectedFile(null);
      clearPendingAttachments();
      setVoiceBlob(null);
      setVoiceDurationSec(null);
      setLocationLat("");
      setLocationLng("");
      setLocationAccuracy(null);
      setMessageType("TEXT");
      sendTypingSignal(false);
      toast.success(
        `Serverda rejalashtirildi (${seconds}s)! Kompyuterni o'chirsangiz ham avtomatik yuboriladi ⏱️`,
        { duration: 4500 }
      );
    } catch (err: any) {
      toast.error("Rejalashtirishda xatolik: " + (err?.message || "Noma'lum xatolik"));
    }
  };

  const cancelScheduledMessage = async () => {
    if (scheduledTimerRef.current) {
      clearInterval(scheduledTimerRef.current);
      scheduledTimerRef.current = null;
    }
    if (scheduledMessage) {
      try {
        await withSocketAck("scheduled:cancel", { id: scheduledMessage.id });
      } catch (e) {
        console.warn("Cancel scheduled on server failed:", e);
      }
      if (
        (scheduledMessage.chatMode === "user" &&
          selectedUserId === scheduledMessage.targetId) ||
        (scheduledMessage.chatMode === "group" &&
          selectedGroupId === scheduledMessage.targetId)
      ) {
        if (scheduledMessage.messageText) {
          setMessageText(scheduledMessage.messageText);
        }
      }
      toast("Rejalashtirish bekor qilindi.", { icon: "🛑" });
      setScheduledMessage(null);
    }
  };

  useEffect(() => {
    const handleOutsideClick = () => {
      if (showSendMenu) setShowSendMenu(false);
    };
    if (showSendMenu) {
      window.addEventListener("click", handleOutsideClick);
      return () => window.removeEventListener("click", handleOutsideClick);
    }
  }, [showSendMenu]);

  useEffect(() => {
    if (!scheduledMessage) {
      if (scheduledTimerRef.current) {
        clearInterval(scheduledTimerRef.current);
        scheduledTimerRef.current = null;
      }
      return;
    }

    scheduledTimerRef.current = setInterval(() => {
      setScheduledMessage((prev) => {
        if (!prev) return null;
        if (prev.remainingSec <= 1) {
          return null;
        }
        return {
          ...prev,
          remainingSec: prev.remainingSec - 1,
        };
      });
    }, 1000);

    return () => {
      if (scheduledTimerRef.current) {
        clearInterval(scheduledTimerRef.current);
        scheduledTimerRef.current = null;
      }
    };
  }, [scheduledMessage?.id]);

  const createGroup = async () => {
    if (!newGroupName.trim()) {
      toast.error("Enter group name.");
      return;
    }
    if (newGroupMembers.length === 0) {
      toast.error("Select at least 1 member.");
      return;
    }
    try {
      const response = await api.post<{ group: Group }>("/groups", {
        name: newGroupName.trim(),
        memberIds: newGroupMembers,
      });
      setGroups((prev) => {
        if (prev.some((g) => g.id === response.data.group.id)) return prev;
        return [response.data.group, ...prev];
      });
      setShowCreateGroup(false);
      setNewGroupName("");
      setNewGroupMembers([]);
      setChatMode("group");
      setSelectedGroupId(response.data.group.id);
      setSelectedUserId("");
      setSidebarTab("groups");
      toast.success("Group created!");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to create group."));
    }
  };

  const addMembersToGroup = async () => {
    if (!selectedGroupId || addMemberIds.length === 0) {
      toast.error("Select at least 1 member.");
      return;
    }
    if (!canManageGroupMembers) {
      toast.error("You do not have permission to add members.");
      return;
    }
    try {
      const response = await api.post<{ group: Group }>(
        `/groups/${selectedGroupId}/members`,
        {
          memberIds: addMemberIds,
        },
      );
      setGroups((prev) =>
        prev.map((g) =>
          g.id === response.data.group.id ? response.data.group : g,
        ),
      );
      setShowAddGroupMembers(false);
      setAddMemberIds([]);
      toast.success("Members added!");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to add members."));
    }
  };

  const updateGroupDetails = async (payload: {
    name?: string;
    avatarUrl?: string | null;
  }) => {
    if (!selectedGroupId) {
      return;
    }
    try {
      const response = await api.patch<{ group: Group }>(
        `/groups/${selectedGroupId}`,
        payload,
      );
      setGroups((prev) =>
        prev.map((g) =>
          g.id === response.data.group.id ? response.data.group : g,
        ),
      );
      return response.data.group;
    } catch (error) {
      if (getAxiosStatus(error) !== 404) {
        throw error;
      }

      const response = await api.put<{ group: Group }>(
        `/groups/${selectedGroupId}`,
        payload,
      );
      setGroups((prev) =>
        prev.map((g) =>
          g.id === response.data.group.id ? response.data.group : g,
        ),
      );
      return response.data.group;
    }
  };

  const saveGroupName = async () => {
    const nextName = editGroupName.trim();
    if (!selectedGroupId || !nextName) {
      toast.error("Enter group name.");
      return;
    }
    if (activeGroup?.name === nextName) {
      setShowEditGroup(false);
      return;
    }
    try {
      await updateGroupDetails({ name: nextName });
      setShowEditGroup(false);
      toast.success("Group name updated.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to update group name."));
    }
  };

  const handleGroupAvatarChange = async (file: File) => {
    if (!selectedGroupId) {
      return;
    }
    try {
      const uploaded = await uploadFile(file);
      await updateGroupDetails({ avatarUrl: uploaded.url });
      toast.success("Group photo updated.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to update group photo."));
    }
  };

  const removeGroupAvatar = async () => {
    if (!selectedGroupId) {
      return;
    }
    try {
      await updateGroupDetails({ avatarUrl: null });
      toast.success("Group photo removed.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to remove group photo."));
    }
  };

  const updateGroupMemberRole = async (
    memberUserId: string,
    role: Exclude<GroupRole, "OWNER">,
  ) => {
    if (!selectedGroupId) {
      return;
    }
    try {
      const response = await api.patch<{ group: Group }>(
        `/groups/${selectedGroupId}/members/${memberUserId}/role`,
        { role },
      );
      setGroups((prev) =>
        prev.map((g) =>
          g.id === response.data.group.id ? response.data.group : g,
        ),
      );
      toast.success(
        role === "ADMIN" ? "Member promoted to admin." : "Admin role removed.",
      );
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to update member role."));
    }
  };

  const kickGroupMember = async (memberUserId: string) => {
    if (!selectedGroupId) {
      return;
    }
    try {
      const response = await api.delete<{ group: Group }>(
        `/groups/${selectedGroupId}/members/${memberUserId}`,
      );
      if (response.data.group) {
        setGroups((prev) =>
          prev.map((g) =>
            g.id === response.data.group.id ? response.data.group : g,
          ),
        );
      }
      toast.success("Member removed from group.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to remove member."));
    }
  };

  const setupPeerConnection = useCallback(
    async (recipientId: string) => {
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
      }

      const peer = new RTCPeerConnection(getRtcConfiguration());
      const localCandTypes: Record<string, number> = {};

      peer.onicecandidate = (event) => {
        if (!event.candidate || !socketRef.current) {
          if (!event.candidate) {
            console.info(
              `[ICE][direct] gathering complete. Local candidate types:`,
              localCandTypes,
            );
          }
          return;
        }
        const candStr = event.candidate.candidate || "";
        const typMatch = candStr.match(/ typ (\w+)/);
        const protoMatch = candStr.match(/^candidate:\S+ \d+ (\w+)/);
        const typ = typMatch ? typMatch[1] : "?";
        const proto = protoMatch ? protoMatch[1] : "?";
        localCandTypes[typ] = (localCandTypes[typ] || 0) + 1;
        console.info(`[ICE][direct] local candidate typ=${typ} proto=${proto}`);
        if (localCandTypes[typ] === 1)
          pushCallEvent(
            `local cand ${typ}/${proto}`,
            typ === "relay" ? "ok" : "info",
          );
        const target = callPeerIdRef.current;
        if (!target || target === callGroupIdRef.current) {
          pendingIceCandidatesRef.current.push(event.candidate.toJSON());
          return;
        }
        if (socketRef.current?.connected) {
          socketRef.current.emit("call:ice-candidate", {
            recipientId: target,
            candidate: event.candidate.toJSON(),
          });
        } else {
          pendingIceCandidatesRef.current.push(event.candidate.toJSON());
        }
      };

      peer.onicegatheringstatechange = () => {
        console.info(
          `[ICE][direct] gathering state: ${peer.iceGatheringState}`,
        );
      };

      peer.ontrack = (event) => {
        console.log(
          "[WebRTC] ontrack fired:",
          event.track.kind,
          "streams:",
          event.streams.length,
        );
        if (event.track.kind === "video") {
          const incomingStream =
            event.streams[0] || new MediaStream([event.track]);
          const existing = remoteScreenStreamRef.current;
          const sameLiveTrack = Boolean(
            existing
              ?.getVideoTracks()
              .some((t) => t.id === event.track.id && t.readyState === "live"),
          );
          if (!sameLiveTrack) {
            remoteScreenStreamRef.current = incomingStream;
            const video = remoteVideoRef.current;
            if (video && video.srcObject !== incomingStream) {
              video.srcObject = incomingStream;
              video.play().catch(() => { });
            }
          }
          setIsRemoteScreenSharing(true);
          event.track.onended = () => {
            const cur = remoteScreenStreamRef.current;
            const hasOtherLive = Boolean(
              cur
                ?.getVideoTracks()
                .some((t) => t.id !== event.track.id && t.readyState === "live"),
            );
            if (!hasOtherLive) {
              remoteScreenStreamRef.current = null;
              if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
              setIsRemoteScreenSharing(false);
              setScreenFullscreen(false);
            }
          };
          event.track.onmute = () => {
            console.log("[WebRTC] Remote video track muted temporarily");
          };
          event.track.onunmute = () => {
            const video = remoteVideoRef.current;
            if (
              video &&
              remoteScreenStreamRef.current &&
              video.srcObject !== remoteScreenStreamRef.current
            ) {
              video.srcObject = remoteScreenStreamRef.current;
              video.play().catch(() => { });
            }
            setIsRemoteScreenSharing(true);
          };
        }
        if (event.track.kind === "audio") {
          const audio = remoteAudioRef.current;
          if (!audio) {
            console.warn(
              "[WebRTC] remoteAudioRef is null, cannot play remote audio!",
            );
            return;
          }
          // Check if we already have this exact track playing — skip if same
          const existing = audio.srcObject as MediaStream | null;
          if (
            existing &&
            existing
              .getAudioTracks()
              .some((t) => t.id === event.track.id && t.readyState === "live")
          ) {
            console.log("[WebRTC] Same audio track already active, skipping");
            return;
          }
          const stream = new MediaStream([event.track]);
          audio.srcObject = stream;
          audio.volume = toMediaElementVolume(speakerVolumeRef.current);
          audio.play().catch(() => { });
          if (
            selectedAudioOutputRef.current &&
            typeof (audio as any).setSinkId === "function"
          ) {
            (audio as any)
              .setSinkId(selectedAudioOutputRef.current)
              .catch((err: any) => {
                console.warn("[WebRTC] setSinkId failed:", err);
                setSelectedAudioOutput("");
                localStorage.removeItem("audio_output");
              });
          }
          // Force play with aggressive retry — keep trying while call is active
          let attempts = 0;
          const tryPlay = () => {
            if (callStatusRef.current === "idle") return;
            attempts++;
            audio
              .play()
              .then(() => {
                console.log(
                  `[WebRTC] Remote audio playing (attempt ${attempts})`,
                );
              })
              .catch((err) => {
                console.warn(
                  `[WebRTC] audio.play() attempt ${attempts} failed:`,
                  err,
                );
                if (attempts < 20) {
                  setTimeout(tryPlay, 300);
                }
              });
          };
          tryPlay();

          // Also listen for track unmute to ensure playback starts
          event.track.onunmute = () => {
            console.log("[WebRTC] Remote audio track unmuted");
            attempts = 0;
            tryPlay();
          };
        }
      };

      const triggerIceRestart = async () => {
        try {
          if (!peer || peer.signalingState === "closed") return;
          const now = Date.now();
          if (now - lastIceRestartTsRef.current < 4000) {
            console.info("[WebRTC] ICE restart throttled (<4s)");
            return;
          }
          lastIceRestartTsRef.current = now;
          peer.restartIce();
          const offer = await peer.createOffer({ iceRestart: true });
          await peer.setLocalDescription(offer);
          if (callPeerIdRef.current && socketRef.current?.connected) {
            socketRef.current.emit("call:renegotiate", {
              recipientId: callPeerIdRef.current,
              type: "offer",
              sdp: offer,
            });
            iceRestartNeededRef.current = false;
            console.info("[WebRTC] Sent ICE restart renegotiation offer");
          } else {
            iceRestartNeededRef.current = true;
            console.warn(
              "[WebRTC] Socket not connected during restartIce; queued for socket reconnection",
            );
          }
        } catch (err) {
          console.warn("[WebRTC] restartIce / renegotiate failed:", err);
        }
      };
      triggerDirectIceRestartRef.current = triggerIceRestart;

      // Monitor ICE connection state
      peer.oniceconnectionstatechange = () => {
        const state = peer.iceConnectionState;
        console.log("[WebRTC] ICE connection state:", state);
        pushCallEvent(
          `ICE: ${state}`,
          state === "connected" || state === "completed"
            ? "ok"
            : state === "failed"
              ? "err"
              : state === "disconnected"
                ? "warn"
                : "info",
        );
        if (state === "failed" || state === "disconnected") {
          pushCallEvent(`restartIce() — ${state} state`, "warn");
          void triggerIceRestart();
          if (!callDisconnectDeadlineRef.current) {
            callDisconnectDeadlineRef.current = Date.now() + 120000;
          }
        } else if (state === "connected" || state === "completed") {
          callDisconnectDeadlineRef.current = null;
          peerReconnectingRef.current = false;
          setPeerReconnecting(false);
          if (callDisconnectedTimerRef.current) {
            window.clearTimeout(callDisconnectedTimerRef.current);
            callDisconnectedTimerRef.current = null;
          }
          console.log("[WebRTC] Audio aloqa o'rnatildi!");
          void logSelectedIceRoute(peer, "direct");
          // When ICE is connected, force play the audio element again
          const audio = remoteAudioRef.current;
          if (audio && audio.srcObject) {
            audio.play().catch(() => { });
          }
        }
      };

      peer.onconnectionstatechange = () => {
        console.log("[WebRTC] Connection state:", peer.connectionState);
        pushCallEvent(
          `Conn: ${peer.connectionState}`,
          peer.connectionState === "connected"
            ? "ok"
            : peer.connectionState === "failed"
              ? "err"
              : "info",
        );
        if (peer.connectionState === "failed" || peer.connectionState === "disconnected") {
          console.warn(
            `[WebRTC] connectionState=${peer.connectionState} → attempting ICE restart`,
          );
          void triggerIceRestart();
          if (!callDisconnectDeadlineRef.current) {
            callDisconnectDeadlineRef.current = Date.now() + 120000;
          }
        } else if (peer.connectionState === "connected") {
          callDisconnectDeadlineRef.current = null;
          peerReconnectingRef.current = false;
          setPeerReconnecting(false);
          if (callDisconnectedTimerRef.current) {
            window.clearTimeout(callDisconnectedTimerRef.current);
            callDisconnectedTimerRef.current = null;
          }
        }
      };

      peerConnectionRef.current = peer;
      return peer;
    },
    [logSelectedIceRoute, stopCall, pushCallEvent],
  );

  const getCallMicStream = useCallback(async () => {
    const audioConstraints: any = {
      noiseSuppression: noiseReductionRef.current,
      echoCancellation: true,
      autoGainControl: true,
      googEchoCancellation: true,
      googAutoGainControl: true,
      googNoiseSuppression: noiseReductionRef.current,
      googHighpassFilter: true,
      googTypingNoiseDetection: noiseReductionRef.current,
      ...(selectedAudioInput
        ? { deviceId: { exact: selectedAudioInput } }
        : {}),
    };

    const logTrack = async (stream: MediaStream, source: string) => {
      const track = stream.getAudioTracks()[0];
      if (!track) {
        console.error(`[Mic] ${source}: NO audio track in stream!`);
        return;
      }
      const settings = track.getSettings();
      console.info(
        `[Mic] ${source} OK — label="${track.label}" deviceId=${settings.deviceId} state=${track.readyState} muted=${track.muted} enabled=${track.enabled} sampleRate=${settings.sampleRate} channels=${settings.channelCount}`,
      );
      try {
        const devs = await navigator.mediaDevices.enumerateDevices();
        const dev = devs.find(
          (d) => d.deviceId === settings.deviceId && d.kind === "audioinput",
        );
        if (dev)
          console.info(
            `[Mic] device-info: "${dev.label}" groupId=${dev.groupId}`,
          );
      } catch { }
    };

    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
      });
      await logTrack(
        s,
        selectedAudioInput
          ? `selected(${selectedAudioInput.slice(0, 8)})`
          : "default",
      );
      return s;
    } catch (err) {
      if (!selectedAudioInput) {
        console.error("[Mic] getUserMedia failed (no saved deviceId)", err);
        throw err;
      }
      console.warn(
        "[Mic] Selected mic unavailable, retrying with default input",
        err,
      );
      setSelectedAudioInput("");
      localStorage.removeItem("audio_input");
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      await logTrack(s, "fallback-default");
      return s;
    }
  }, [selectedAudioInput]);

  const runLoopbackCallTest = useCallback(async (): Promise<boolean> => {
    console.info(
      "[Loopback] ▶ start E2E test (mic → RNNoise → RTCPeerConnection loopback → audio element)",
    );
    let micStream: MediaStream | null = null;
    let processed: MediaStream | null = null;
    let pc1: RTCPeerConnection | null = null;
    let pc2: RTCPeerConnection | null = null;
    let testAudio: HTMLAudioElement | null = null;
    let monitorTimer: number | null = null;
    const cleanup = () => {
      if (monitorTimer) window.clearInterval(monitorTimer);
      try {
        pc1?.close();
      } catch { }
      try {
        pc2?.close();
      } catch { }
      try {
        processed?.getTracks().forEach((t) => t.stop());
      } catch { }
      try {
        micStream?.getTracks().forEach((t) => t.stop());
      } catch { }
      if (testAudio) {
        try {
          testAudio.pause();
        } catch { }
        testAudio.srcObject = null;
        testAudio.remove();
      }
    };

    try {
      micStream = await getCallMicStream();
      const rawT = micStream.getAudioTracks()[0];
      console.info(
        `[Loopback] mic raw track: id=${rawT?.id} state=${rawT?.readyState} muted=${rawT?.muted} enabled=${rawT?.enabled} label="${rawT?.label}"`,
      );
      if (!rawT || rawT.readyState !== "live") {
        console.error("[Loopback] FAIL: raw mic track not live");
        cleanup();
        return false;
      }

      processed = await applyRNNoiseFilter(micStream);
      const procT = processed.getAudioTracks()[0];
      console.info(
        `[Loopback] processed (post-RNNoise): id=${procT?.id} state=${procT?.readyState} muted=${procT?.muted} enabled=${procT?.enabled}`,
      );
      if (!procT || procT.readyState !== "live") {
        console.error(
          "[Loopback] FAIL: processed track not live after RNNoise",
        );
        cleanup();
        return false;
      }

      pc1 = new RTCPeerConnection();
      pc2 = new RTCPeerConnection();
      pc1.onicecandidate = (e) => {
        if (e.candidate) pc2!.addIceCandidate(e.candidate).catch(() => { });
      };
      pc2.onicecandidate = (e) => {
        if (e.candidate) pc1!.addIceCandidate(e.candidate).catch(() => { });
      };
      pc1.oniceconnectionstatechange = () =>
        console.info(`[Loopback] pc1 ICE: ${pc1!.iceConnectionState}`);
      pc2.oniceconnectionstatechange = () =>
        console.info(`[Loopback] pc2 ICE: ${pc2!.iceConnectionState}`);

      testAudio = document.createElement("audio");
      testAudio.autoplay = true;
      (testAudio as any).playsInline = true;
      testAudio.volume = 1;
      document.body.appendChild(testAudio);

      pc2.ontrack = (e) => {
        console.info(
          `[Loopback] pc2 ontrack: kind=${e.track.kind} id=${e.track.id} streams=${e.streams.length}`,
        );
        const s = e.streams[0] || new MediaStream([e.track]);
        testAudio!.srcObject = s;
        testAudio!
          .play()
          .then(() => console.info("[Loopback] testAudio.play() OK"))
          .catch((err) =>
            console.warn("[Loopback] testAudio.play() failed:", err),
          );
      };

      processed.getTracks().forEach((t) => {
        const sender = pc1!.addTrack(t, processed!);
        console.info(
          `[Loopback] pc1 addTrack kind=${t.kind} id=${t.id} senderTrack=${sender.track?.id}`,
        );
      });

      const offer = await pc1.createOffer();
      await pc1.setLocalDescription(offer);
      await pc2.setRemoteDescription(offer);
      const answer = await pc2.createAnswer();
      await pc2.setLocalDescription(answer);
      await pc1.setRemoteDescription(answer);
      const audioMline = (offer.sdp || "")
        .split("\n")
        .find((l) => l.startsWith("m=audio"));
      console.info(`[Loopback] SDP audio m-line: ${audioMline?.trim()}`);

      // Monitor inbound audio bytes for 5 sec to confirm media flow
      let lastBytes = 0;
      let samples = 0;
      let bytesEverGrew = false;
      monitorTimer = window.setInterval(async () => {
        if (!pc2) return;
        const stats = await pc2.getStats();
        let inboundBytes = 0;
        let packetsReceived = 0;
        stats.forEach((r: any) => {
          if (r.type === "inbound-rtp" && r.kind === "audio") {
            inboundBytes = r.bytesReceived || 0;
            packetsReceived = r.packetsReceived || 0;
          }
        });
        const delta = inboundBytes - lastBytes;
        if (delta > 0) bytesEverGrew = true;
        console.info(
          `[Loopback] @${++samples}s inbound bytes=${inboundBytes} (Δ${delta}) pkts=${packetsReceived}`,
        );
        lastBytes = inboundBytes;
      }, 1000);

      await new Promise((r) => setTimeout(r, 5500));
      window.clearInterval(monitorTimer);
      monitorTimer = null;
      cleanup();

      if (bytesEverGrew) {
        console.info(
          "[Loopback] ✅ PASS: media bytes flowed end-to-end. Audio pipeline OK.",
        );
        return true;
      }
      console.error(
        "[Loopback] ❌ FAIL: zero inbound audio bytes received in 5s. Pipeline broken.",
      );
      return false;
    } catch (err) {
      console.error("[Loopback] exception:", err);
      cleanup();
      return false;
    }
  }, [getCallMicStream]);

  const startCall = async (
    overridePeerId?: string,
    isUpdateResume?: boolean,
  ) => {
    const targetPeerId = overridePeerId || selectedUserId;
    if (!targetPeerId) {
      toast("Select a chat user first.");
      return;
    }
    if (targetPeerId === currentUserIdRef.current) {
      toast.error("You cannot call yourself.");
      return;
    }
    if (!socketRef.current) {
      toast.error("Socket not connected.");
      return;
    }

    try {
      // Unlock audio element within user gesture context (critical for WebView2)
      const audioEl = remoteAudioRef.current;
      if (audioEl) {
        audioEl.muted = true;
        audioEl.srcObject = new MediaStream();
        audioEl
          .play()
          .then(() => {
            audioEl.muted = false;
          })
          .catch(() => {
            audioEl.muted = false;
          });
        window.setTimeout(() => {
          if (remoteAudioRef.current) remoteAudioRef.current.muted = false;
        }, 0);
      }

      console.info(
        `[Call] ▶ startCall (OUTGOING) → peer=${targetPeerId} micVolume=${micVolume} noiseReduction=${noiseReduction}`,
      );
      setCallMicMuted(false);
      let rawStream = await getCallMicStream();
      const beforeFilter = rawStream.getAudioTracks()[0];
      console.info(
        `[Call] raw mic track before RNNoise: id=${beforeFilter?.id} state=${beforeFilter?.readyState} muted=${beforeFilter?.muted}`,
      );
      rawStream = await applyRNNoiseFilter(rawStream);
      const afterFilter = rawStream.getAudioTracks()[0];
      console.info(
        `[Call] mic track AFTER RNNoise: id=${afterFilter?.id} state=${afterFilter?.readyState} muted=${afterFilter?.muted} enabled=${afterFilter?.enabled}`,
      );
      localCallStreamRef.current = rawStream;
      pendingIceCandidatesRef.current = [];
      remoteDescriptionSetRef.current = false;
      remoteIceCandidatesBufferRef.current = [];
      setCallPeerId(targetPeerId);
      callPeerIdRef.current = targetPeerId;
      const peer = await setupPeerConnection(targetPeerId);
      rawStream.getTracks().forEach((track) => {
        const sender = peer.addTrack(track, rawStream);
        console.info(
          `[Call] addTrack kind=${track.kind} id=${track.id} senderId=${(sender as any)?.track?.id}`,
        );
      });

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const audioMline = (offer.sdp || "")
        .split("\n")
        .find((l) => l.startsWith("m=audio"));
      const sendrecv = /a=sendrecv/.test(offer.sdp || "");
      console.info(
        `[Call] Local OFFER created. audio m-line="${audioMline?.trim()}" hasSendrecv=${sendrecv}`,
      );

      socketRef.current.emit("call:offer", {
        recipientId: targetPeerId,
        sdp: offer,
        isUpdateResume: Boolean(isUpdateResume),
      });
      console.info(`[Call] ✉ call:offer SENT → ${targetPeerId}`);

      setCallStatus("calling");
      // Persist active-call state for auto-resume after restart/update
      saveActiveCallState({
        peerId: targetPeerId,
        type: "direct",
        startedAt: Date.now(),
        lastTickAt: Date.now(),
      });

      // Answer-timeout: if no call:answer arrives in 30s, abort with clear message
      if (callAnswerTimeoutRef.current) {
        window.clearTimeout(callAnswerTimeoutRef.current);
      }
      callAnswerTimeoutRef.current = window.setTimeout(() => {
        callAnswerTimeoutRef.current = null;
        if (callStatusRef.current === "calling") {
          console.warn("[Call] ⏱ No call:answer in 30s — aborting");
          toast.error(
            "Boshqa tomon javob bermadi (30s). Versiyasi eski yoki offline bo'lishi mumkin.",
          );
          // Tell the server: it stops the callee's ringing (also the push notification on a closed app)
          // and logs a missed call. stopCall(true) alone would leave the call ringing on the other side.
          if (callPeerIdRef.current && !callGroupIdRef.current) {
            socketRef.current?.emit("call:end", {
              recipientId: callPeerIdRef.current,
              reason: "ended",
            });
          }
          stopCall(true);
        }
      }, 30000);
    } catch (err) {
      console.error("Call start error:", err);
      toast.error("Failed to start call. Check microphone permission.");
      stopCall(true);
    }
  };

  // Expose latest startCall via ref so non-component code (auto-resume effect) can call it
  startCallRef.current = startCall;

  const forceReconnectCall = useCallback(async () => {
    if (callStatusRef.current === "idle") return;
    const peerId = callPeerIdRef.current;
    if (!peerId) return;
    console.info(`[Call] 🔄 forceReconnectCall requested for peer: ${peerId}`);
    toast("Qo'ng'iroq qayta ulanmoqda...", { id: "force-reconnect", duration: 3000 });
    try {
      if (peerConnectionRef.current) {
        try {
          peerConnectionRef.current.close();
        } catch { }
        peerConnectionRef.current = null;
      }
      callDisconnectDeadlineRef.current = null;
      peerReconnectingRef.current = false;
      setPeerReconnecting(false);
      await startCall(peerId, true);
    } catch (err) {
      console.error("[Call] forceReconnectCall failed:", err);
      toast.error("Qayta ulanishda xatolik yuz berdi");
    }
  }, [startCall]);
  forceReconnectCallRef.current = forceReconnectCall;

  // ── Auto-resume call after restart/update ──
  // If we were in a call within the last ACTIVE_CALL_RESUME_WINDOW_MS,
  // ── Auto-resume active call on restart/update ──
  // If the app was closed (or restarted for update) while in a call,
  // automatically re-dial the same peer once socket is connected.
  useEffect(() => {
    if (!isSocketConnected) return;
    if (autoResumeAttemptedRef.current) return;
    if (callStatusRef.current !== "idle") return;
    const saved = loadActiveCallState();
    if (!saved) return;
    const age = Date.now() - (saved.lastTickAt || saved.startedAt || 0);
    if (age > ACTIVE_CALL_RESUME_WINDOW_MS) {
      clearActiveCallState();
      return;
    }
    autoResumeAttemptedRef.current = true;
    clearActiveCallState();

    // Small delay so socket auth + handlers fully attached
    window.setTimeout(() => {
      if (callStatusRef.current !== "idle") return;
      toast.success("Ilova yangilandi! Qo'ng'iroq qayta ulanmoqda...");
      if (saved.type === "direct" && saved.peerId) {
        startCallRef.current?.(saved.peerId, true).catch((err) => {
          console.warn("[Call] auto-resume failed:", err);
        });
      }
    }, 1500);
  }, [isSocketConnected]);

  const stopScreenShare = async () => {
    const peer = peerConnectionRef.current;
    localScreenStreamRef.current?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    localScreenStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;

    setIsScreenSharing(false);
    setLocalScreenFullscreen(false);

    if (!peer || !socketRef.current || !callPeerIdRef.current) return;

    const micTrack = localCallStreamRef.current?.getAudioTracks()[0] ?? null;
    for (const sender of peer.getSenders()) {
      if (
        sender.track &&
        sender.track !== micTrack &&
        (sender.track.kind === "video" || sender.track.kind === "audio")
      ) {
        peer.removeTrack(sender);
      }
    }

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    socketRef.current.emit("call:renegotiate", {
      recipientId: callPeerIdRef.current,
      type: "offer",
      sdp: offer,
    });
  };

  const toggleScreenShare = async () => {
    if (callGroupIdRef.current) {
      toast("Group call uchun ekran ulashish hozircha o'chirilgan.");
      return;
    }
    if (
      !peerConnectionRef.current ||
      !socketRef.current ||
      !callPeerIdRef.current ||
      isScreenSharingInFlightRef.current
    ) {
      return;
    }

    isScreenSharingInFlightRef.current = true;
    try {
      if (localScreenStreamRef.current || isScreenSharing) {
        await stopScreenShare();
        return;
      }

      const stream = await navigator.mediaDevices
        .getDisplayMedia({
          video: { frameRate: { ideal: 30, max: 60 } },
          audio: false,
        })
        .catch(() => null);
      if (!stream) return;

      localScreenStreamRef.current = stream;
      setIsScreenSharing(true);

      stream.getTracks().forEach((t) => {
        if (t.kind === "video") {
          if ("contentHint" in t) {
            t.contentHint = "detail";
          }
          peerConnectionRef.current!.addTrack(t, stream);
          t.onended = () => {
            if (localScreenStreamRef.current === stream) {
              void stopScreenShare().catch(console.error);
            }
          };
        } else {
          t.stop();
        }
      });

      requestAnimationFrame(() => {
        const el = localVideoRef.current;
        if (el && el.srcObject !== stream) {
          el.srcObject = stream;
          el.play().catch(() => { });
        }
      });

      const offer = await peerConnectionRef.current.createOffer();
      await peerConnectionRef.current.setLocalDescription(offer);
      socketRef.current.emit("call:renegotiate", {
        recipientId: callPeerIdRef.current,
        type: "offer",
        sdp: offer,
      });
    } catch (err) {
      console.error(err);
    } finally {
      isScreenSharingInFlightRef.current = false;
    }
  };

  const playTtsIntoActiveCall = useCallback(
    async (text: string, voice = "uz-UZ-SardorNeural", hangupAfter = true) => {
      try {
        console.info(`[AutoAnswer] Synthesizing TTS with voice=${voice}...`);
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const audioCtx = new AudioContextClass();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume();
        }

        const currentToken = token || readPersistedToken();
        const res = await fetch(
          `${API_URL}/tts/synthesize?voice=${encodeURIComponent(
            voice,
          )}&text=${encodeURIComponent(text)}&token=${encodeURIComponent(currentToken || "")}`,
          {
            headers: currentToken
              ? { Authorization: `Bearer ${currentToken}` }
              : {},
          },
        );
        if (!res.ok) {
          console.error("[AutoAnswer] TTS synthesize HTTP error:", res.status);
          return;
        }

        const arrayBuf = await res.arrayBuffer();
        const audioBuf = await audioCtx.decodeAudioData(arrayBuf);

        const source = audioCtx.createBufferSource();
        source.buffer = audioBuf;

        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest);

        // Also route to local audio output so user in room can hear what Sardor is saying
        try {
          const localGain = audioCtx.createGain();
          localGain.gain.value = 0.35;
          source.connect(localGain);
          localGain.connect(audioCtx.destination);
        } catch { }

        const ttsTrack = dest.stream.getAudioTracks()[0];
        if (peerConnectionRef.current && ttsTrack) {
          const senders = peerConnectionRef.current.getSenders();
          const audioSender = senders.find(
            (s) => s.track && s.track.kind === "audio",
          );
          if (audioSender) {
            console.info("[AutoAnswer] Replacing WebRTC audio sender track with Sardor TTS track!");
            await audioSender.replaceTrack(ttsTrack);
          }
        }

        source.start();

        source.onended = () => {
          console.info("[AutoAnswer] Sardor TTS playback ended.");
          if (hangupAfter) {
            window.setTimeout(() => {
              if (callStatusRef.current === "in-call") {
                stopCall(true);
                toast("Avto-javobgich xabarni yetkazdi va qo'ng'iroqni yakunladi.", {
                  icon: "📞",
                });
              }
            }, 3000);
          } else {
            // Restore normal mic
            if (localCallStreamRef.current && peerConnectionRef.current) {
              const micTrack = localCallStreamRef.current.getAudioTracks()[0];
              const audioSender = peerConnectionRef.current
                .getSenders()
                .find((s) => s.track && s.track.kind === "audio");
              if (audioSender && micTrack) {
                void audioSender.replaceTrack(micTrack);
              }
            }
          }
        };
      } catch (err) {
        console.error("[AutoAnswer] Error playing TTS into call:", err);
      }
    },
    [stopCall],
  );

  const acceptCall = async (directCallPayload?: IncomingCallPayload | any) => {
    if (autoAnswerTimerRef.current) {
      window.clearTimeout(autoAnswerTimerRef.current);
      autoAnswerTimerRef.current = null;
    }
    const currentCall = (directCallPayload && "fromUserId" in directCallPayload) ? (directCallPayload as IncomingCallPayload) : incomingCall;
    if (!currentCall || !socketRef.current) {
      return;
    }
    try {
      await clearMobileCallNotification();
      // Unlock audio element within user gesture context (critical for WebView2)
      const isGroupCall = Boolean(callGroupIdRef.current);
      const audioEl = remoteAudioRef.current;
      if (audioEl) {
        if (isGroupCall) {
          audioEl.srcObject = null;
          audioEl.muted = true;
          try {
            audioEl.pause();
          } catch { }
        } else {
          audioEl.muted = true;
          audioEl.srcObject = new MediaStream();
          audioEl
            .play()
            .then(() => {
              audioEl.muted = false;
            })
            .catch(() => {
              audioEl.muted = false;
            });
          window.setTimeout(() => {
            if (remoteAudioRef.current && !callGroupIdRef.current)
              remoteAudioRef.current.muted = false;
          }, 0);
        }
      }

      console.info(
        `[Call] ▶ acceptCall (INCOMING) ← from=${currentCall.fromUserId} micVolume=${micVolume} noiseReduction=${noiseReduction} group=${callGroupIdRef.current ?? "-"}`,
      );
      setCallMicMuted(false);
      let rawStream = await getCallMicStream();
      const beforeF = rawStream.getAudioTracks()[0];
      console.info(
        `[Call] raw mic before RNNoise: id=${beforeF?.id} state=${beforeF?.readyState} muted=${beforeF?.muted}`,
      );
      rawStream = await applyRNNoiseFilter(rawStream);
      const afterF = rawStream.getAudioTracks()[0];
      console.info(
        `[Call] mic AFTER RNNoise: id=${afterF?.id} state=${afterF?.readyState} muted=${afterF?.muted} enabled=${afterF?.enabled}`,
      );
      localCallStreamRef.current = rawStream;

      if (callGroupIdRef.current) {
        const groupId = callGroupIdRef.current;
        const peer = setupGroupPeerConnection(currentCall.fromUserId);
        await peer.setRemoteDescription(
          new RTCSessionDescription(currentCall.sdp),
        );
        groupRemoteDescriptionSetRef.current.set(currentCall.fromUserId, true);
        const buffered =
          groupRemoteIceCandidatesBufferRef.current.get(
            currentCall.fromUserId,
          ) ?? [];
        groupRemoteIceCandidatesBufferRef.current.set(
          currentCall.fromUserId,
          [],
        );
        console.info(
          `[GroupCall] Flushing ${buffered.length} buffered remote ICE candidates from ${currentCall.fromUserId}`,
        );
        pushCallEvent(
          `grp flushed ${buffered.length} cand`,
          buffered.length > 0 ? "ok" : "warn",
        );
        for (const candidate of buffered) {
          await peer
            .addIceCandidate(new RTCIceCandidate(candidate))
            .catch((err) => {
              console.warn(
                "[WebRTC] group buffered addIceCandidate failed:",
                err,
              );
            });
        }

        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        socketRef.current.emit("group:call:answer", {
          groupId,
          toUserId: currentCall.fromUserId,
          sdp: answer,
        });

        socketRef.current.emit("group:call:join", { groupId });
        requestGroupCallStatus(groupId);
        setGroupCallParticipants((prev) => {
          const next = [...prev];
          const ensure = (uid: string) => {
            if (!next.some((p) => p.userId === uid)) {
              next.push({ userId: uid, speaking: false });
            }
          };
          ensure(currentUserIdRef.current);
          ensure(currentCall.fromUserId);
          return next;
        });
        startVAD(rawStream, groupId);
        setCallPeerId(groupId);
        setCallStatus("in-call");
        setCallMinimized(true);
        setIncomingCall(null);
        // Persist for auto-resume
        saveActiveCallState({
          peerId: groupId,
          type: "group",
          startedAt: Date.now(),
          lastTickAt: Date.now(),
        });
        toast.success("Call accepted.");
        return;
      }

      remoteDescriptionSetRef.current = false;
      // ⚠️ DO NOT clear remoteIceCandidatesBufferRef here!
      // Caller's ICE candidates arrive during the ringing phase (before user accepts)
      // and are buffered. If we wipe them, callee will have ZERO remote candidates
      // → ICE state stuck at "new" forever (caller doesn't re-send).
      setCallPeerId(currentCall.fromUserId);
      callPeerIdRef.current = currentCall.fromUserId;
      const peer = await setupPeerConnection(currentCall.fromUserId);
      rawStream.getTracks().forEach((track) => peer.addTrack(track, rawStream));

      await peer.setRemoteDescription(
        new RTCSessionDescription(currentCall.sdp),
      );
      remoteDescriptionSetRef.current = true;
      // Flush ALL buffered remote ICE candidates (those received during ringing + during setRemoteDescription)
      const buffered = remoteIceCandidatesBufferRef.current;
      remoteIceCandidatesBufferRef.current = [];
      console.info(
        `[Call] Flushing ${buffered.length} buffered remote ICE candidates`,
      );
      pushCallEvent(
        `flushed ${buffered.length} remote cand`,
        buffered.length > 0 ? "ok" : "warn",
      );
      for (const c of buffered) {
        await peer.addIceCandidate(new RTCIceCandidate(c)).catch((err) => {
          console.warn("[WebRTC] buffered addIceCandidate failed:", err);
        });
      }
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);

      socketRef.current.emit("call:answer", {
        recipientId: currentCall.fromUserId,
        sdp: answer,
      });

      // If this is a group call, emit join and start VAD
      if (callGroupIdRef.current) {
        socketRef.current.emit("group:call:join", {
          groupId: callGroupIdRef.current,
        });
        setGroupCallParticipants((prev) => {
          const uid = currentUserIdRef.current;
          if (prev.some((p) => p.userId === uid)) return prev;
          return [...prev, { userId: uid, speaking: false }];
        });
        startVAD(rawStream, callGroupIdRef.current);
      }

      setCallPeerId(currentCall.fromUserId);
      setCallStatus("in-call");
      setCallMinimized(true);
      setIncomingCall(null);
      // Persist for auto-resume after restart/update
      saveActiveCallState({
        peerId: currentCall.fromUserId,
        type: "direct",
        startedAt: Date.now(),
        lastTickAt: Date.now(),
      });
      toast.success("Call accepted.");

      if (isAutoAnsweringRef.current) {
        isAutoAnsweringRef.current = false;
        const autoCfg = autoAnswerConfigRef.current;
        console.info("[AutoAnswer] Scheduling Sardor TTS injection into call...");
        window.setTimeout(() => {
          void playTtsIntoActiveCall(
            autoCfg.greetingText,
            autoCfg.voice,
            autoCfg.hangupAfterGreeting,
          );
        }, 800);
      }
    } catch (err: any) {
      const stage = err?.message || String(err);
      console.error("[Call] ❌ acceptCall FAILED:", err);
      toast.error(`Accept fail: ${stage}`.slice(0, 200));
      try {
        if (incomingCall && socketRef.current) {
          if (callGroupIdRef.current) {
            socketRef.current.emit("group:call:leave", {
              groupId: callGroupIdRef.current,
            });
          } else {
            socketRef.current.emit("call:end", {
              recipientId: incomingCall.fromUserId,
              reason: `accept-error: ${stage}`.slice(0, 120),
            });
          }
        }
      } catch { }
      stopCall(true);
    }
  };

  const declineCall = () => {
    if (autoAnswerTimerRef.current) {
      window.clearTimeout(autoAnswerTimerRef.current);
      autoAnswerTimerRef.current = null;
    }
    isAutoAnsweringRef.current = false;
    if (incomingCall && socketRef.current) {
      if (callGroupIdRef.current) {
        socketRef.current.emit("group:call:leave", {
          groupId: callGroupIdRef.current,
        });
      } else {
        socketRef.current.emit("call:end", {
          recipientId: incomingCall.fromUserId,
          reason: "declined",
        });
      }
    }
    void clearMobileCallNotification();
    stopCall(true);
  };

  // Listen for accept/decline from the call notification (Wails event)
  const acceptCallRef = useRef(acceptCall);
  const declineCallRef = useRef(declineCall);
  acceptCallRef.current = acceptCall;
  declineCallRef.current = declineCall;
  pendingCallActionHandlerRef.current = (action, userId) => {
    if (callStatusRef.current !== "ringing" || !incomingCall) {
      return;
    }
    if (userId && incomingCall.fromUserId !== userId) {
      return;
    }
    if (action === "accept") {
      acceptCallRef.current();
      return;
    }
    declineCallRef.current();
  };
  useEffect(() => {
    EventsOn("call-notif:action", (action: string) => {
      if (action === "accept") {
        acceptCallRef.current();
      } else {
        declineCallRef.current();
      }
    });
    return () => {
      EventsOff("call-notif:action");
    };
  }, []);

  useEffect(() => {
    if (!isNativeMobileRuntime) {
      return;
    }

    let appStateHandle: PluginListenerHandle | undefined;
    let notificationActionHandle: PluginListenerHandle | undefined;

    CapacitorApp.getState()
      .then((state) => {
        isAppActiveRef.current = state.isActive;
        if (state.isActive) {
          void clearMobileCallNotification();
          syncActiveChatSnapshot();
        }
      })
      .catch(() => { });

    CapacitorApp.addListener("appStateChange", ({ isActive }) => {
      isAppActiveRef.current = isActive;
      if (isActive) {
        void clearMobileCallNotification();
        syncActiveChatSnapshot();
        // Back in the app while it still rings: the in-app banner and ringtone take over again.
        if (callStatusRef.current === "ringing") {
          startRingtone();
        }
      } else if (
        callStatusRef.current === "ringing" &&
        pendingCallNotificationRef.current
      ) {
        // Left the app while it is still ringing → show the system call notification now.
        const pending = pendingCallNotificationRef.current;
        void showMobileIncomingCallNotification(
          pending.title,
          pending.body,
          pending.callerName,
        );
      }
    })
      .then((handle) => {
        appStateHandle = handle;
      })
      .catch(() => { });

    LocalNotifications.addListener(
      "localNotificationActionPerformed",
      (event) => {
        const notificationKind = event.notification.extra?.kind;
        if (notificationKind === "incoming-message") {
          const target = readNotificationTarget(event.notification.extra);
          openNotificationTarget(target);
          return;
        }

        if (notificationKind !== "incoming-call") {
          return;
        }

        void clearMobileCallNotification();

        if (event.actionId === MOBILE_CALL_DECLINE_ACTION_ID) {
          declineCallRef.current();
          return;
        }

        acceptCallRef.current();
      },
    )
      .then((handle) => {
        notificationActionHandle = handle;
      })
      .catch(() => { });

    // Native Telegram-style call notification buttons (IncomingCallPlugin.java).
    let nativeCallActionHandle: PluginListenerHandle | undefined;
    if (hasNativeIncomingCall) {
      IncomingCall.addListener("callAction", ({ action, callerId }) => {
        if (action === "open") {
          return; // App comes to the front; the in-app banner takes over.
        }
        void clearMobileCallNotification();
        if (callStatusRef.current !== "ringing") {
          if (action === "answer") {
            // App was closed: wait for the (re-sent) offer and answer it on arrival.
            pendingNativeAnswerRef.current = { callerId, at: Date.now() };
          }
          return;
        }
        if (action === "decline") {
          declineCallRef.current();
        } else if (action === "answer") {
          acceptCallRef.current();
        }
      })
        .then((handle) => {
          nativeCallActionHandle = handle;
        })
        .catch(() => { });
    }

    return () => {
      void appStateHandle?.remove();
      void notificationActionHandle?.remove();
      void nativeCallActionHandle?.remove();
    };
  }, [
    clearMobileCallNotification,
    openNotificationTarget,
    showMobileIncomingCallNotification,
    syncActiveChatSnapshot,
  ]);

  // Forget the pending call notification once the call is no longer ringing.
  useEffect(() => {
    if (callStatus !== "ringing") {
      pendingCallNotificationRef.current = null;
    }
  }, [callStatus]);

  useEffect(() => {
    if (!(appLocked && appLockEnabled)) {
      return;
    }

    const forceFocus = () => {
      const el = lockPasscodeInputRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (isNativeMobileRuntime) {
        requestAnimationFrame(() => {
          const active = lockPasscodeInputRef.current;
          active?.focus({ preventScroll: true });
        });
      }
    };

    forceFocus();
    const t1 = window.setTimeout(forceFocus, 140);
    const t2 = window.setTimeout(forceFocus, 420);

    const onVisible = () => {
      if (!document.hidden) forceFocus();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [appLocked, appLockEnabled]);

  // ── Force play remote audio when call connects ──
  useEffect(() => {
    if (callStatus === "in-call") {
      const audio = remoteAudioRef.current;
      // Retry audio playback every 500ms while call is active
      const interval = setInterval(() => {
        const a = remoteAudioRef.current;
        if (a && a.srcObject) {
          a.muted = false;
          a.volume = toMediaElementVolume(speakerVolume);
          if (a.paused) {
            a.play()
              .then(() => {
                console.log("[Call] Remote audio playing via retry");
              })
              .catch(() => { });
          }
        }
      }, 500);
      // Also try immediately
      if (audio && audio.srcObject) {
        audio.muted = false;
        audio.volume = toMediaElementVolume(speakerVolume);
        audio.play().catch(() => { });
      }
      return () => clearInterval(interval);
    }
  }, [callStatus, speakerVolume]);

  // ── Tick active-call state every 5s while in-call (so resume window stays fresh) ──
  useEffect(() => {
    if (callStatus !== "in-call") return;
    const tick = () => {
      const cur = loadActiveCallState();
      if (cur) {
        cur.lastTickAt = Date.now();
        saveActiveCallState(cur);
      }
    };
    tick();
    const id = window.setInterval(tick, 5000);
    return () => window.clearInterval(id);
  }, [callStatus]);

  // ── LISTEN FOR UPDATE PROGRESS ──
  useEffect(() => {
    if (!isWails) return;
    EventsOn("update:progress", (payload: any) => {
      if (typeof payload === "number") {
        setUpdateProgress(payload);
        return;
      }
      if (payload && typeof payload === "object") {
        const percent = Number(payload.percent);
        const speedMbps = Number(payload.speedMbps);
        if (Number.isFinite(percent)) {
          setUpdateProgress(Math.max(0, Math.min(100, Math.round(percent))));
        }
        if (Number.isFinite(speedMbps)) {
          setUpdateSpeedMbps(Math.max(0, speedMbps));
        }
      }
    });
    return () => {
      EventsOff("update:progress");
    };
  }, [isWails]);

  // ── LISTEN FOR P2P TRANSFER EVENTS ──
  useEffect(() => {
    if (!isWails) return;

    EventsOn("p2p:progress", (payload: any) => {
      if (!payload?.transferId) return;
      setP2pTransfers((prev) => {
        const item = prev[payload.transferId];
        if (!item) return prev;
        return {
          ...prev,
          [payload.transferId]: {
            ...item,
            status: "transferring",
            bytes: Number(payload.bytes) || 0,
            speed: String(payload.speed || "0 MB/s"),
            percent: Number(payload.percent) || 0,
          },
        };
      });
    });

    EventsOn("p2p:completed", (payload: any) => {
      if (!payload?.transferId) return;
      setP2pTransfers((prev) => {
        const item = prev[payload.transferId];
        if (!item) return prev;
        return {
          ...prev,
          [payload.transferId]: {
            ...item,
            status: "completed",
            percent: 100,
            filePath: payload.savePath || item.filePath,
          },
        };
      });
      toast.success("ZeroTier P2P: Fayl to'liq uzatildi!");
    });

    EventsOn("p2p:error", (payload: any) => {
      if (!payload?.transferId) return;
      setP2pTransfers((prev) => {
        const item = prev[payload.transferId];
        if (!item) return prev;
        return {
          ...prev,
          [payload.transferId]: {
            ...item,
            status: "failed",
            error: String(payload.error || "Xatolik yuz berdi"),
          },
        };
      });
      toast.error(`ZeroTier P2P xatosi: ${payload.error || "Ulanish uzildi"}`);
    });

    return () => {
      EventsOff("p2p:progress");
      EventsOff("p2p:completed");
      EventsOff("p2p:error");
    };
  }, [isWails]);

  // ── DISCORD-STYLE AUTO ACTIVITY / GAME STATUS DETECTOR ──
  useEffect(() => {
    if (!isWails) return;

    const applyDetectedActivity = (act: any) => {
      if (localStorage.getItem("discord_rich_presence") === "false") return;
      if (!socketRef.current || !socketRef.current.connected) return;

      if (act && act.text) {
        socketRef.current.emit("status:update", {
          statusEmoji: act.emoji || "🎮",
          statusText: act.text,
        });
      } else {
        socketRef.current.emit("status:update", {
          statusEmoji: null,
          statusText: null,
        });
      }
    };

    EventsOn("discord:activity:changed", (act: any) => {
      applyDetectedActivity(act);
    });

    const win = window as any;
    if (typeof win.go?.main?.App?.GetDetectedActivity === "function") {
      win.go.main.App.GetDetectedActivity()
        .then((act: any) => applyDetectedActivity(act))
        .catch(() => { });
    }

    return () => {
      EventsOff("discord:activity:changed");
    };
  }, [isWails, token]);

  // ── AUTO-LOCK: lock app after idle/minimized timeout ──
  // (useAppLock hook ichiga ko'chirildi)
  // ── CHAT PIN / ARCHIVE / ORDER HELPERS ──
  const togglePin = (chatId: string) => {
    setPinnedChats((prev) => {
      const next = new Set(prev);
      if (next.has(chatId)) next.delete(chatId);
      else next.add(chatId);
      localStorage.setItem("pinned_chats", JSON.stringify([...next]));
      return next;
    });
  };
  const toggleArchive = (chatId: string) => {
    setArchivedChats((prev) => {
      const next = new Set(prev);
      if (next.has(chatId)) next.delete(chatId);
      else next.add(chatId);
      localStorage.setItem("archived_chats", JSON.stringify([...next]));
      return next;
    });
  };
  const removeChat = (chatId: string) => {
    setArchivedChats((prev) => {
      const next = new Set(prev);
      next.add(chatId);
      localStorage.setItem("archived_chats", JSON.stringify([...next]));
      return next;
    });
    if (selectedUserId === chatId) setSelectedUserId("");
    if (selectedGroupId === chatId) setSelectedGroupId("");
  };
  const clearChatLocalState = (chatId: string) => {
    setPinnedChats((prev) => {
      if (!prev.has(chatId)) return prev;
      const next = new Set(prev);
      next.delete(chatId);
      localStorage.setItem("pinned_chats", JSON.stringify([...next]));
      return next;
    });
    setArchivedChats((prev) => {
      if (!prev.has(chatId)) return prev;
      const next = new Set(prev);
      next.delete(chatId);
      localStorage.setItem("archived_chats", JSON.stringify([...next]));
      return next;
    });
    setChatOrder((prev) => {
      if (!prev.includes(chatId)) return prev;
      const next = prev.filter((id) => id !== chatId);
      localStorage.setItem("chat_order", JSON.stringify(next));
      return next;
    });
  };
  const removeGroupChat = async (groupId: string) => {
    if (!currentUser) {
      return;
    }
    try {
      await api.delete(`/groups/${groupId}`);
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
      clearChatLocalState(groupId);
      if (selectedGroupId === groupId) {
        setSelectedGroupId("");
      }
      toast.success("Group deleted.");
      return;
    } catch (error) {
      const status = getAxiosStatus(error);
      if (status !== 403 && status !== 404) {
        toast.error(readAxiosMessage(error, "Failed to remove group."));
        return;
      }
    }

    try {
      await api.delete(`/groups/${groupId}/members/${currentUser.id}`);
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
      clearChatLocalState(groupId);
      if (selectedGroupId === groupId) {
        setSelectedGroupId("");
      }
      toast.success("You left the group.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Failed to remove group."));
    }
  };
  const saveChatOrder = (order: string[]) => {
    setChatOrder(order);
    localStorage.setItem("chat_order", JSON.stringify(order));
  };

  const handleDragStart = (chatId: string) => setDraggedChatId(chatId);
  const handleDragOver = (e: React.DragEvent, chatId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (draggedChatId && chatId !== draggedChatId && dragOverId !== chatId) {
      setDragOverId(chatId);
    }
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (
      e.currentTarget &&
      e.relatedTarget &&
      e.currentTarget.contains(e.relatedTarget as Node)
    ) {
      return;
    }
    setDragOverId(null);
  };
  const handleDrop = (targetChatId: string, items: { id: string }[]) => {
    if (!draggedChatId || draggedChatId === targetChatId) {
      setDraggedChatId(null);
      setDragOverId(null);
      return;
    }
    const ids = items.map((i) => i.id);
    const fromIdx = ids.indexOf(draggedChatId);
    const toIdx = ids.indexOf(targetChatId);
    if (fromIdx < 0 || toIdx < 0) {
      setDraggedChatId(null);
      setDragOverId(null);
      return;
    }
    const newOrder = [...ids];
    newOrder.splice(fromIdx, 1);
    newOrder.splice(toIdx, 0, draggedChatId);
    const otherIds = chatOrder.filter((id) => !newOrder.includes(id));
    const merged = [...newOrder, ...otherIds];
    saveChatOrder(merged);
    setDraggedChatId(null);
    setDragOverId(null);
  };
  const handleDragEnd = () => {
    setDraggedChatId(null);
    setDragOverId(null);
  };

  const getUserTimestamp = useCallback(
    (u: PublicUser): number => {
      if (chatActivity[u.id]) return chatActivity[u.id];
      if (u.lastMessageAt) {
        const t = new Date(u.lastMessageAt).getTime();
        if (!isNaN(t) && t > 0) return t;
      }
      if (u.lastSeenAt) {
        const t = new Date(u.lastSeenAt).getTime();
        if (!isNaN(t) && t > 0) return t;
      }
      return 0;
    },
    [chatActivity],
  );

  const getGroupTimestamp = useCallback(
    (g: Group): number => {
      if (chatActivity[g.id]) return chatActivity[g.id];
      if (g.updatedAt) {
        const t = new Date(g.updatedAt).getTime();
        if (!isNaN(t) && t > 0) return t;
      }
      if (g.createdAt) {
        const t = new Date(g.createdAt).getTime();
        if (!isNaN(t) && t > 0) return t;
      }
      return 0;
    },
    [chatActivity],
  );

  // ── Filtered chat lists (sorted: pinned first, then by latest message/activity timestamp desc) ──
  const filteredUsers = useMemo(() => {
    let list = users.filter((u) => !archivedChats.has(u.id) || showArchived);
    if (chatSearch.trim()) {
      const q = chatSearch.toLowerCase();
      list = list.filter(
        (u) =>
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q),
      );
    }
    return [...list].sort((a, b) => {
      const aPinned = pinnedChats.has(a.id);
      const bPinned = pinnedChats.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      // Both pinned or both unpinned: custom order takes precedence
      const ai = chatOrder.indexOf(a.id);
      const bi = chatOrder.indexOf(b.id);
      if (ai !== -1 && bi !== -1 && ai !== bi) return ai - bi;
      if (ai !== -1 && bi === -1) return -1;
      if (ai === -1 && bi !== -1) return 1;

      const aTime = getUserTimestamp(a);
      const bTime = getUserTimestamp(b);
      if (bTime !== aTime) return bTime - aTime;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [users, chatSearch, pinnedChats, archivedChats, chatOrder, showArchived, getUserTimestamp]);

  const filteredGroups = useMemo(() => {
    let list = groups.filter((g) => !archivedChats.has(g.id) || showArchived);
    if (chatSearch.trim()) {
      const q = chatSearch.toLowerCase();
      list = list.filter((g) => g.name.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => {
      const aPinned = pinnedChats.has(a.id);
      const bPinned = pinnedChats.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      // Both pinned or both unpinned: custom order takes precedence
      const ai = chatOrder.indexOf(a.id);
      const bi = chatOrder.indexOf(b.id);
      if (ai !== -1 && bi !== -1 && ai !== bi) return ai - bi;
      if (ai !== -1 && bi === -1) return -1;
      if (ai === -1 && bi !== -1) return 1;

      const aTime = getGroupTimestamp(a);
      const bTime = getGroupTimestamp(b);
      if (bTime !== aTime) return bTime - aTime;
      return a.name.localeCompare(b.name);
    });
  }, [groups, chatSearch, pinnedChats, archivedChats, chatOrder, showArchived, getGroupTimestamp]);

  type UnifiedChatItem =
    | { kind: "user"; id: string; user: PublicUser }
    | { kind: "group"; id: string; group: Group };

  const allUnifiedChats = useMemo<UnifiedChatItem[]>(() => {
    const combined: UnifiedChatItem[] = [
      ...filteredUsers.map((u) => ({ kind: "user" as const, id: u.id, user: u })),
      ...filteredGroups.map((g) => ({ kind: "group" as const, id: g.id, group: g })),
    ];

    return combined.sort((a, b) => {
      const aPinned = pinnedChats.has(a.id);
      const bPinned = pinnedChats.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;

      // Both pinned or both unpinned: custom order takes precedence
      const ai = chatOrder.indexOf(a.id);
      const bi = chatOrder.indexOf(b.id);
      if (ai !== -1 && bi !== -1 && ai !== bi) return ai - bi;
      if (ai !== -1 && bi === -1) return -1;
      if (ai === -1 && bi !== -1) return 1;

      const aTime = a.kind === "user" ? getUserTimestamp(a.user) : getGroupTimestamp(a.group);
      const bTime = b.kind === "user" ? getUserTimestamp(b.user) : getGroupTimestamp(b.group);
      if (bTime !== aTime) return bTime - aTime;

      const aName = a.kind === "user" ? a.user.displayName : a.group.name;
      const bName = b.kind === "user" ? b.user.displayName : b.group.name;
      return aName.localeCompare(bName);
    });
  }, [filteredUsers, filteredGroups, pinnedChats, chatOrder, getUserTimestamp, getGroupTimestamp]);

  const unreadUnifiedChats = useMemo<UnifiedChatItem[]>(() => {
    return allUnifiedChats.filter((item) => (unreadCounts[item.id] || 0) > 0);
  }, [allUnifiedChats, unreadCounts]);

  useEffect(() => {
    if (mobileBottomTab === "chats") {
      setSidebarTab("contacts");
      setIsMobileChatOpen(false);
      return;
    }
    if (mobileBottomTab === "groups") {
      setSidebarTab("groups");
      setIsMobileChatOpen(false);
      return;
    }
    if (mobileBottomTab === "settings" || mobileBottomTab === "profile") {
      setIsMobileChatOpen(false);
    }
  }, [mobileBottomTab]);

  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobileViewport(mobile);
      if (!mobile) {
        setIsMobileChatOpen(false);
      }
    };

    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handleConfirmDelete = async (forEveryone: boolean) => {
    if (!deleteModalState || deleteModalState.messageIds.length === 0) return;
    const { messageIds, isGroup } = deleteModalState;
    try {
      if (isGroup) {
        for (const id of messageIds) {
          await api
            .delete(`/groups/${selectedGroupId}/messages/${id}`)
            .catch(() => { });
        }
        setGroupMessages((prev) =>
          prev.filter((m) => !messageIds.includes(m.id)),
        );
        toast.success("O'chirildi");
      } else {
        await api.delete("/messages", {
          data: { messageIds, forEveryone },
        });
        setMessages((prev) => prev.filter((m) => !messageIds.includes(m.id)));
        toast.success(
          forEveryone
            ? "Xabar barchadan o'chirildi"
            : "Xabar faqat sizdan o'chirildi",
        );
      }
    } catch (err) {
      toast.error(readAxiosMessage(err, "O'chirishda xatolik"));
    } finally {
      setSelectedMessageIds(new Set());
      setIsSelectionMode(false);
      setDeleteModalState(null);
    }
  };

  // ── APP LOCK SCREEN ──
  if (appLocked && appLockEnabled) {
    return (
      <AppLockScreen
        lockPasscodeInputRef={lockPasscodeInputRef}
        lockPasscodeInput={lockPasscodeInput}
        setLockPasscodeInput={setLockPasscodeInput}
        unlockKeyboardMode={unlockKeyboardMode}
        setUnlockKeyboardMode={setUnlockKeyboardMode}
        handleUnlock={handleUnlock}
        sanitizeUnlockInput={sanitizeUnlockInput}
        passcodeMaxLength={PASSCODE_MAX_LENGTH}
        updateModalProps={
          updateAvailable
            ? {
              updateAvailable,
              onClose: () => setUpdateAvailable(null),
              onInstall: handleUpdateInstall,
              isUpdating,
              updateActionLabel,
              updateProgress,
              updateSpeedLabel,
            }
            : undefined
        }
      />
    );
  }

  if (!token || !currentUser) {
    return (
      <AuthScreen
        token={token}
        isSessionBootstrapping={isSessionBootstrapping}
        sessionBootstrapError={sessionBootstrapError}
        onRetryBootstrap={() => setSessionBootstrapNonce((prev) => prev + 1)}
        onAuthSuccess={applySession}
        startGoogleLogin={startGoogleLogin}
        googleAuthLoading={googleAuthLoading}
        appVersion={appVersion}
        onCheckForUpdate={async () => {
          try {
            const result: any = await CheckForUpdate();
            void loadUpdateHistory();
            if (result?.available) {
              setUpdateAvailable({
                newVersion: result.newVersion,
                notes: result.notes || "",
              });
            } else {
              toast.success("Eng so'nggi versiyadasiz!");
            }
          } catch {
            toast.error("Yangilanishni tekshirib bo'lmadi");
          }
        }}
      />
    );
  }

  const hasPanelTarget =
    chatMode === "user" ? Boolean(activeUser && activeUser.id !== currentUser.id) : Boolean(activeGroup);
  const panelOpen = rightOpen && hasPanelTarget;
  const panelDocked = panelOpen && canDockPanel;

  // Per-person auto-answer switch in the profile panel.
  const toggleAutoAnswerFor = (user: PublicUser) => {
    const cfg = autoAnswerConfig;
    if (cfg.enabled && cfg.mode === "all") {
      // Everyone is covered; one person can only be changed in the full settings.
      setAutoAnswerAnchor(null);
      setShowDeviceSettings(false);
      setIsAutoAnswerModalOpen(true);
      return;
    }
    if (cfg.enabled && cfg.selectedUserIds.includes(user.id)) {
      const rest = cfg.selectedUserIds.filter((id) => id !== user.id);
      updateAutoAnswerConfig({ ...cfg, selectedUserIds: rest, enabled: rest.length > 0 });
      return;
    }
    // Turning it on from "off" must not switch on people picked earlier: it opens the mic.
    updateAutoAnswerConfig({
      ...cfg,
      enabled: true,
      mode: "selected",
      selectedUserIds: cfg.enabled ? [...cfg.selectedUserIds, user.id] : [user.id],
    });
  };

  return (
    <div
      className={`layout dark${panelDocked ? " right-docked" : ""}${isMobileChatOpen ? " mobile-chat-open" : ""}${isMobileViewport ? ` mobile-tab-${mobileBottomTab}` : ""}`}
      style={{ gridTemplateColumns: `${sidebarWidth}px 4px minmax(0, 1fr)${panelDocked ? " 300px" : ""}` }}
    >
      {/* ── GLOBAL MUSIC CONTROLLER BAR ── */}
      <GlobalMusicController />

      {/* ── MOBILE: TELEGRAM-STYLE INCOMING CALL BANNER ── */}
      {!isWails &&
        (isNativeMobileRuntime || isMobileViewport) &&
        callStatus === "ringing" &&
        incomingCall &&
        (() => {
          const caller = users.find((u) => u.id === incomingCall.fromUserId);
          return (
            <IncomingCallBanner
              callerName={caller?.displayName ?? incomingCall.fromUserId}
              avatarUrl={normalizeFileUrl(caller?.avatarUrl)}
              onAccept={() => void acceptCall()}
              onDecline={declineCall}
            />
          );
        })()}

      {/* ── FLOATING INCOMING CALL OVERLAY ── */}
      {!isNativeMobileRuntime &&
        !isMobileViewport &&
        !isWails &&
        callStatus === "ringing" &&
        incomingCall && (
          <div className="floating-call-overlay">
            <div className="floating-call-card">
              <div className="floating-call-pulse">
                <Call size={22} color="#ffffff" variant="Linear" />
              </div>
              <div className="floating-call-info">
                <div className="floating-call-title">Incoming call</div>
                <div className="floating-call-name">
                  {users.find((u) => u.id === incomingCall.fromUserId)
                    ?.displayName ?? incomingCall.fromUserId}
                </div>
              </div>
              <div className="floating-call-btns">
                <button className="floating-accept-btn" onClick={() => void acceptCall()} title="Accept call">
                  <TickCircle size={18} color="#ffffff" variant="Linear" />
                </button>
                <button className="floating-decline-btn" onClick={declineCall} title="Decline call">
                  <CallSlash size={18} color="#ffffff" variant="Linear" />
                </button>
              </div>
            </div>
          </div>
        )}

      {/* ── BURGER MENU OVERLAY (Settings/Night Mode/etc) ── */}
      <BurgerMenu
        isOpen={leftOpen}
        onClose={() => setLeftOpen(false)}
        currentUser={currentUser}
        brokenAvatarIds={brokenAvatarIds}
        setBrokenAvatarIds={setBrokenAvatarIds}
        onOpenMyProfile={() => {
          if (isMobileViewport) {
            setMobileBottomTab("profile");
            setIsMobileChatOpen(false);
          } else {
            setShowMyProfile(true);
          }
        }}
        onOpenAddFriend={() => setIsAddFriendOpen(true)}
        incomingFriendRequestsCount={incomingFriendRequests.length}
        onOpenCreateGroup={() => setShowCreateGroup(true)}
        onOpenSavedMessages={() => {
          setChatMode("user");
          setSelectedUserId(currentUser?.id || "");
          setSelectedGroupId("");
          setIsSelectionMode(false);
          setSelectedMessageIds(new Set());
          if (isMobileViewport) setIsMobileChatOpen(true);
        }}
        onOpenSettings={() => {
          if (isMobileViewport) {
            setMobileBottomTab("settings");
            setSettingsCategory("general");
            setSettingsShowPasscode(false);
            setIsMobileChatOpen(false);
          } else {
            setSettingsCategory("general");
            setSettingsShowPasscode(false);
            setShowSettings(true);
          }
        }}
        onOpenSecurityPasscode={() => {
          if (isMobileViewport) {
            setMobileBottomTab("settings");
            setSettingsCategory("security");
            setSettingsShowPasscode(true);
            setIsMobileChatOpen(false);
          } else {
            setSettingsCategory("security");
            setSettingsShowPasscode(true);
            setShowSettings(true);
          }
        }}
        appLockEnabled={appLockEnabled}
        onLockApp={() => setAppLocked(true)}
        onLogout={clearSession}
        appVersion={appVersion}
      />

      {/* ── SETTINGS MODAL ── */}
      <SettingsModal
        isInline={isMobileViewport && !isMobileChatOpen && mobileBottomTab === "settings"}
        isOpen={isMobileViewport ? (!isMobileChatOpen && mobileBottomTab === "settings") : showSettings}
        onClose={() => {
          if (isMobileViewport) {
            setMobileBottomTab("chats");
          } else {
            setShowSettings(false);
            setSettingsShowPasscode(false);
          }
        }}
        onOpenAutoAnswer={() => {
          setAutoAnswerAnchor(null);
          setIsAutoAnswerModalOpen(true);
        }}
        autoAnswerConfig={autoAnswerConfig}
        initialCategory={settingsCategory}
        initialShowSetPasscode={settingsShowPasscode}
        currentUser={currentUser}
        setCurrentUser={setCurrentUser}
        startupEnabled={startupEnabled}
        toggleStartup={toggleStartup}
        launchMinimizedOnStartup={launchMinimizedOnStartup}
        toggleLaunchMinimizedOnStartup={toggleLaunchMinimizedOnStartup}
        closeToTray={closeToTray}
        setCloseToTray={setCloseToTray}
        toastPosition={toastPosition}
        setToastPositionState={setToastPositionState}
        smoothCaret={smoothCaret}
        setSmoothCaret={setSmoothCaret}
        cursorBlink={cursorBlink}
        setCursorBlink={setCursorBlink}
        sendSound={sendSound}
        setSendSound={setSendSound}
        ringtoneUrl={ringtoneUrl}
        ringtoneLabel={ringtoneLabel}
        ringtoneUploading={ringtoneUploading}
        useServerRingtone={useServerRingtone}
        previewRingtone={previewRingtone}
        resetCustomRingtone={resetCustomRingtone}
        handleRingtoneUpload={handleRingtoneUpload}
        dialToneUrl={dialToneUrl}
        dialToneLabel={dialToneLabel}
        dialToneUploading={dialToneUploading}
        previewDialTone={previewDialTone}
        resetCustomDialTone={resetCustomDialTone}
        handleDialToneUpload={handleDialToneUpload}
        themeAccentColor={themeAccentColor}
        setThemeAccentColor={setThemeAccentColor}
        themeLayoutColor={themeLayoutColor}
        setThemeLayoutColor={setThemeLayoutColor}
        themeTextColor={themeTextColor}
        setThemeTextColor={setThemeTextColor}
        themeBackgroundColor={themeBackgroundColor}
        setThemeBackgroundColor={setThemeBackgroundColor}
        themeInputColor={themeInputColor}
        setThemeInputColor={setThemeInputColor}
        themeProfileName={themeProfileName}
        setThemeProfileName={setThemeProfileName}
        saveCurrentThemeProfileLocally={saveCurrentThemeProfileLocally}
        exportThemeProfilesToFile={exportThemeProfilesToFile}
        importThemeProfilesFromFile={importThemeProfilesFromFile}
        shareCurrentThemeProfile={shareCurrentThemeProfile}
        themeProfilesSharing={themeProfilesSharing}
        localThemeProfiles={localThemeProfiles}
        setLocalThemeProfiles={setLocalThemeProfiles}
        communityThemeProfiles={communityThemeProfiles}
        themeProfilesLoading={themeProfilesLoading}
        applyThemePalette={applyThemePalette}
        chatBackgroundImage={chatBackgroundImage}
        setChatBackgroundImage={setChatBackgroundImage}
        appLockEnabled={appLockEnabled}
        setAppLockEnabled={setAppLockEnabled}
        setAppLocked={setAppLocked}
        autoLockEnabled={autoLockEnabled}
        setAutoLockEnabled={setAutoLockEnabled}
        autoLockMinutes={autoLockMinutes}
        setAutoLockMinutes={setAutoLockMinutes}
        appVersion={appVersion}
        setUpdateAvailable={setUpdateAvailable}
        loadUpdateHistory={loadUpdateHistory}
        autoUpdateEnabled={autoUpdateEnabled}
        setAutoUpdateEnabled={setAutoUpdateEnabled}
        silentAutoUpdateEnabled={silentAutoUpdateEnabled}
        setSilentAutoUpdateEnabled={setSilentAutoUpdateEnabled}
        selectedUpdateVersion={selectedUpdateVersion}
        setSelectedUpdateVersion={setSelectedUpdateVersion}
        isLoadingUpdateHistory={isLoadingUpdateHistory}
        updateHistory={updateHistory}
        isUpdating={isUpdating}
        handleUpdateInstall={handleUpdateInstall}
        selectedUpdateHistoryItem={selectedUpdateHistoryItem}
        runLoopbackCallTest={runLoopbackCallTest}
        probeAllIceServers={probeAllIceServers}
        iceProbeResults={iceProbeResults}
        setIceProbeResults={setIceProbeResults}
      />

      {/* ── MY PROFILE MODAL ── */}
      <MyProfileModal
        isInline={isMobileViewport && !isMobileChatOpen && mobileBottomTab === "profile"}
        isOpen={isMobileViewport ? (!isMobileChatOpen && mobileBottomTab === "profile") : showMyProfile}
        onClose={() => {
          if (isMobileViewport) {
            setMobileBottomTab("chats");
          } else {
            setShowMyProfile(false);
          }
        }}
        currentUser={currentUser}
        setCurrentUser={setCurrentUser}
        socketRef={socketRef}
        setLightboxUrl={setLightboxUrl}
        brokenAvatarIds={brokenAvatarIds}
        setBrokenAvatarIds={setBrokenAvatarIds}
        onLogout={clearSession}
      />

      {/* ── USER PROFILE VIEW POPUP ── */}
      {profileViewUser && (
        <UserProfileModal
          user={profileViewUser}
          onClose={() => setProfileViewUser(null)}
          apiUrl={API_URL}
          myZeroTierNetworks={myZeroTierNetworks}
          onSendMessage={(u) => {
            setChatMode("user");
            setSelectedUserId(u.id);
            setSelectedGroupId("");
            if (isMobileViewport) setIsMobileChatOpen(true);
            setSidebarTab("contacts");
          }}
          onCall={
            callStatus === "idle" && profileViewUser.id !== currentUser.id
              ? (u) => {
                  setChatMode("user");
                  setSelectedUserId(u.id);
                  setSelectedGroupId("");
                  if (isMobileViewport) setIsMobileChatOpen(true);
                  void startCall(u.id);
                }
              : undefined
          }
          onOpenLightbox={(url) => setLightboxUrl(url)}
          brokenAvatars={brokenAvatarIds}
          onAvatarError={(uid) =>
            setBrokenAvatarIds((prev) => ({ ...prev, [uid]: true }))
          }
          hasUsableAvatar={hasUsableAvatar}
          getInitialLetter={getInitialLetter}
          formatLastSeen={formatLastSeen}
        />
      )}

      {/* ── SCHEDULE SEND MODAL ── */}
      <ScheduleModal
        isOpen={showScheduleModal}
        onClose={() => setShowScheduleModal(false)}
        onConfirm={handleStartSchedule}
      />

      {/* ── AUTO-ANSWER MODAL ── */}
      <AutoAnswerModal
        isOpen={isAutoAnswerModalOpen}
        onClose={() => setIsAutoAnswerModalOpen(false)}
        anchor={autoAnswerAnchor}
        config={autoAnswerConfig}
        onSaveConfig={updateAutoAnswerConfig}
        users={users.filter((u) => u.id !== currentUser?.id)}
      />

      {/* ── ADD FRIEND & REQUESTS MODAL ── */}
      <AddFriendModal
        isOpen={isAddFriendOpen}
        onClose={() => setIsAddFriendOpen(false)}
        onOpenChatWithUser={(u) => {
          setChatMode("user");
          setSelectedUserId(u.id);
          setSelectedGroupId("");
          if (isMobileViewport) setIsMobileChatOpen(true);
          setSidebarTab("contacts");
          void fetchUsers();
        }}
        incomingRequests={incomingFriendRequests}
        outgoingRequests={outgoingFriendRequests}
        onRefreshFriends={fetchFriends}
        brokenAvatarIds={brokenAvatarIds}
        setBrokenAvatarIds={setBrokenAvatarIds}
      />

      {/* ── LEFT CHAT LIST (always visible like Telegram) ── */}
      <aside className="chat-list-panel">
        <div className="chat-list-header">
          <button
            className="burger-btn"
            onClick={() => setLeftOpen(!leftOpen)}
            aria-label="Menu"
            style={{ position: "relative" }}
          >
            <HambergerMenu size="20" color="currentColor" />
            {incomingFriendRequests.length > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: "2px",
                  right: "2px",
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: "#f43f5e",
                  border: "2px solid var(--theme-layout, #18222d)",
                }}
              />
            )}
          </button>
          <div className="chat-search-wrapper">
            <SearchNormal1 size="16" variant="Linear" color="currentColor" className="chat-search-icon" />
            <input
              type="text"
              className="chat-search-input"
              placeholder="Search"
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
            />
            {chatSearch && (
              <button
                className="chat-search-clear"
                onClick={() => setChatSearch("")}
              >
                ✕
              </button>
            )}
          </div>
          <button
            type="button"
            className="header-instagram-btn"
            onClick={() => void OpenInstagramWindow()}
            title="Instagram (Reels / Phone View)"
            aria-label="Instagram"
          >
            <svg
              viewBox="0 0 24 24"
              width="19"
              height="19"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ display: "block" }}
            >
              <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
              <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
            </svg>
          </button>
        </div>

        <div className="sidebar-tabs">
          <button
            className={`sidebar-tab${sidebarTab === "all" ? " active" : ""}`}
            onClick={() => setSidebarTab("all")}
          >
            All
          </button>
          <button
            className={`sidebar-tab${sidebarTab === "contacts" ? " active" : ""}`}
            onClick={() => setSidebarTab("contacts")}
          >
            Direct
          </button>
          <button
            className={`sidebar-tab${sidebarTab === "groups" ? " active" : ""}`}
            onClick={() => setSidebarTab("groups")}
          >
            Groups
          </button>
          <button
            className={`sidebar-tab${sidebarTab === "unread" ? " active" : ""}`}
            onClick={() => setSidebarTab("unread")}
          >
            Unread
            {Object.values(unreadCounts).reduce((a, b) => a + (b || 0), 0) > 0 && (
              <span className="unread-tab-badge">
                {Object.values(unreadCounts).reduce((a, b) => a + (b || 0), 0)}
              </span>
            )}
          </button>
        </div>

        {/* Archive toggle */}
        {archivedChats.size > 0 && (
          <button
            className="archived-toggle"
            onClick={() => setShowArchived(!showArchived)}
          >
            <Archive size="18" variant="Linear" color="currentColor" />
            <span>{showArchived ? "Hide archive" : "Archived"}</span>
            {!showArchived && <span className="archived-count">{archivedChats.size}</span>}
          </button>
        )}

        <div className="user-list">
          {/* ── Saved Messages (self-chat) ── */}
          {sidebarTab !== "unread" &&
            (!chatSearch.trim() ||
              "saved messages".includes(chatSearch.toLowerCase()) ||
              "saqlangan".includes(chatSearch.toLowerCase())) && (
              <button
                className={`user-item saved-messages-entry${chatMode === "user" && currentUser.id === selectedUserId ? " active" : ""}`}
                onClick={() => {
                  setChatMode("user");
                  setSelectedUserId(currentUser.id);
                  setSelectedGroupId("");
                  setIsSelectionMode(false);
                  setSelectedMessageIds(new Set());
                  if (isMobileViewport) setIsMobileChatOpen(true);
                }}
              >
                <div className="user-avatar saved-avatar" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Bookmark2 size={18} variant="Linear" color="#ffffff" />
                </div>
                <div className="user-meta">
                  <span>Saved Messages</span>
                  <small>your cloud storage</small>
                </div>
              </button>
            )}

          {/* ── ALL TAB (Direct + Groups combined in a single scroll list) ── */}
          {sidebarTab === "all" &&
            allUnifiedChats.map((item) =>
              item.kind === "user" ? (
                <button
                  key={item.user.id}
                  className={`user-item${chatMode === "user" && item.user.id === selectedUserId ? " active" : ""}${pinnedChats.has(item.user.id) ? " pinned" : ""}${draggedChatId === item.user.id ? " dragging" : ""}${dragOverId === item.user.id ? " drag-over" : ""}`}
                  onClick={() => {
                    setChatMode("user");
                    setSelectedUserId(item.user.id);
                    setSelectedGroupId("");
                    setIsSelectionMode(false);
                    setSelectedMessageIds(new Set());
                    setUnreadCounts((prev) => {
                      const next = { ...prev };
                      delete next[item.user.id];
                      return next;
                    });
                    setMentionCounts((prev) => {
                      const next = { ...prev };
                      delete next[item.user.id];
                      return next;
                    });
                    if (isMobileViewport) setIsMobileChatOpen(true);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      chatId: item.user.id,
                      type: "user",
                    });
                  }}
                  draggable
                  onDragStart={() => handleDragStart(item.user.id)}
                  onDragOver={(e) => handleDragOver(e, item.user.id)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDrop(item.user.id, allUnifiedChats);
                  }}
                  onDragEnd={handleDragEnd}
                >
                  {pinnedChats.has(item.user.id) && (
                    <span className="pin-badge"><DirectNormal size={11} variant="Linear" /></span>
                  )}
                  {hasUsableAvatar(item.user.avatarUrl) &&
                    !brokenAvatarIds[item.user.id] ? (
                    <div className="user-avatar">
                      <img
                        src={`${API_URL}${item.user.avatarUrl}`}
                        alt=""
                        className="user-avatar-img"
                        onError={() =>
                          setBrokenAvatarIds((prev) => ({
                            ...prev,
                            [item.user.id]: true,
                          }))
                        }
                      />
                      {item.user.isOnline && <span className="online-dot" />}
                    </div>
                  ) : (
                    <div className="user-avatar" style={{ background: avatarTint(item.user.id) }}>
                      {getInitialLetter(item.user.displayName)}
                      {item.user.isOnline && <span className="online-dot" />}
                    </div>
                  )}
                  <div className="user-meta">
                    <div className="user-name-row">
                      <span className="user-display-name">{item.user.displayName}</span>
                    </div>
                    <small>
                      {item.user.isOnline
                        ? (item.user.statusText ? `online • ${item.user.statusText}` : "online")
                        : formatLastSeen(item.user.lastSeenAt)}
                    </small>
                  </div>
                  {(unreadCounts[item.user.id] || 0) > 0 && (
                    <span className="unread-badge">
                      {unreadCounts[item.user.id]}
                    </span>
                  )}
                  {(mentionCounts[item.user.id] || 0) > 0 && (
                    <span className="mention-notify-badge">@</span>
                  )}
                </button>
              ) : (
                <button
                  key={item.group.id}
                  className={`user-item${chatMode === "group" && item.group.id === selectedGroupId ? " active" : ""}${pinnedChats.has(item.group.id) ? " pinned" : ""}${draggedChatId === item.group.id ? " dragging" : ""}${dragOverId === item.group.id ? " drag-over" : ""}`}
                  onClick={() => {
                    setChatMode("group");
                    setSelectedGroupId(item.group.id);
                    setSelectedUserId("");
                    setIsSelectionMode(false);
                    setSelectedMessageIds(new Set());
                    setUnreadCounts((prev) => {
                      const next = { ...prev };
                      delete next[item.group.id];
                      return next;
                    });
                    setMentionCounts((prev) => {
                      const next = { ...prev };
                      delete next[item.group.id];
                      return next;
                    });
                    if (isMobileViewport) setIsMobileChatOpen(true);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      chatId: item.group.id,
                      type: "group",
                    });
                  }}
                  draggable
                  onDragStart={() => handleDragStart(item.group.id)}
                  onDragOver={(e) => handleDragOver(e, item.group.id)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDrop(item.group.id, allUnifiedChats);
                  }}
                  onDragEnd={handleDragEnd}
                >
                  {pinnedChats.has(item.group.id) && (
                    <span className="pin-badge"><DirectNormal size={11} variant="Linear" /></span>
                  )}
                  {item.group.avatarUrl ? (
                    <div className="user-avatar group-avatar">
                      <img
                        src={normalizeFileUrl(item.group.avatarUrl) ?? ""}
                        alt=""
                        className="user-avatar-img"
                      />
                    </div>
                  ) : (
                    <div className="user-avatar group-avatar">
                      {item.group.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="user-meta">
                    <span>{item.group.name}</span>
                    <small>
                      {item.group._count?.members ??
                        item.group.members?.length ??
                        0}{" "}
                      members
                    </small>
                  </div>
                  {(unreadCounts[item.group.id] || 0) > 0 && (
                    <span className="unread-badge">
                      {unreadCounts[item.group.id]}
                    </span>
                  )}
                  {(mentionCounts[item.group.id] || 0) > 0 && (
                    <span className="mention-notify-badge">@</span>
                  )}
                </button>
              ),
            )}

          {/* ── DIRECT TAB ── */}
          {sidebarTab === "contacts" &&
            filteredUsers.map((user) => (
              <button
                key={user.id}
                className={`user-item${chatMode === "user" && user.id === selectedUserId ? " active" : ""}${pinnedChats.has(user.id) ? " pinned" : ""}${draggedChatId === user.id ? " dragging" : ""}${dragOverId === user.id ? " drag-over" : ""}`}
                onClick={() => {
                  setChatMode("user");
                  setSelectedUserId(user.id);
                  setSelectedGroupId("");
                  setIsSelectionMode(false);
                  setSelectedMessageIds(new Set());
                  setUnreadCounts((prev) => {
                    const next = { ...prev };
                    delete next[user.id];
                    return next;
                  });
                  setMentionCounts((prev) => {
                    const next = { ...prev };
                    delete next[user.id];
                    return next;
                  });
                  if (isMobileViewport) setIsMobileChatOpen(true);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    chatId: user.id,
                    type: "user",
                  });
                }}
                draggable
                onDragStart={() => handleDragStart(user.id)}
                onDragOver={(e) => handleDragOver(e, user.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(user.id, filteredUsers);
                }}
                onDragEnd={handleDragEnd}
              >
                {pinnedChats.has(user.id) && (
                  <span className="pin-badge"><DirectNormal size={11} variant="Linear" /></span>
                )}
                {hasUsableAvatar(user.avatarUrl) &&
                  !brokenAvatarIds[user.id] ? (
                  <div className="user-avatar">
                    <img
                      src={`${API_URL}${user.avatarUrl}`}
                      alt=""
                      className="user-avatar-img"
                      onError={() =>
                        setBrokenAvatarIds((prev) => ({
                          ...prev,
                          [user.id]: true,
                        }))
                      }
                    />
                    {user.isOnline && <span className="online-dot" />}
                  </div>
                ) : (
                  <div className="user-avatar" style={{ background: avatarTint(user.id) }}>
                    {getInitialLetter(user.displayName)}
                    {user.isOnline && <span className="online-dot" />}
                  </div>
                )}
                <div className="user-meta">
                  <div className="user-name-row">
                    <span className="user-display-name">{user.displayName}</span>
                  </div>
                  <small>
                    {user.isOnline
                      ? (user.statusText ? `online • ${user.statusText}` : "online")
                      : formatLastSeen(user.lastSeenAt)}
                  </small>
                </div>
                {(unreadCounts[user.id] || 0) > 0 && (
                  <span className="unread-badge">{unreadCounts[user.id]}</span>
                )}
                {(mentionCounts[user.id] || 0) > 0 && (
                  <span className="mention-notify-badge">@</span>
                )}
              </button>
            ))}

          {/* ── GROUPS TAB ── */}
          {sidebarTab === "groups" &&
            filteredGroups.map((group) => (
              <button
                key={group.id}
                className={`user-item${chatMode === "group" && group.id === selectedGroupId ? " active" : ""}${pinnedChats.has(group.id) ? " pinned" : ""}${draggedChatId === group.id ? " dragging" : ""}${dragOverId === group.id ? " drag-over" : ""}`}
                onClick={() => {
                  setChatMode("group");
                  setSelectedGroupId(group.id);
                  setSelectedUserId("");
                  setIsSelectionMode(false);
                  setSelectedMessageIds(new Set());
                  setUnreadCounts((prev) => {
                    const next = { ...prev };
                    delete next[group.id];
                    return next;
                  });
                  setMentionCounts((prev) => {
                    const next = { ...prev };
                    delete next[group.id];
                    return next;
                  });
                  if (isMobileViewport) setIsMobileChatOpen(true);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    chatId: group.id,
                    type: "group",
                  });
                }}
                draggable
                onDragStart={() => handleDragStart(group.id)}
                onDragOver={(e) => handleDragOver(e, group.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(group.id, filteredGroups);
                }}
                onDragEnd={handleDragEnd}
              >
                {pinnedChats.has(group.id) && (
                  <span className="pin-badge"><DirectNormal size={11} variant="Linear" /></span>
                )}
                {group.avatarUrl ? (
                  <div className="user-avatar group-avatar">
                    <img
                      src={normalizeFileUrl(group.avatarUrl) ?? ""}
                      alt=""
                      className="user-avatar-img"
                    />
                  </div>
                ) : (
                  <div className="user-avatar group-avatar">
                    {group.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="user-meta">
                  <span>{group.name}</span>
                  <small>
                    {group._count?.members ?? group.members?.length ?? 0}{" "}
                    members
                  </small>
                </div>
                {(unreadCounts[group.id] || 0) > 0 && (
                  <span className="unread-badge">{unreadCounts[group.id]}</span>
                )}
                {(mentionCounts[group.id] || 0) > 0 && (
                  <span className="mention-notify-badge">@</span>
                )}
              </button>
            ))}

          {/* ── UNREAD TAB ── */}
          {sidebarTab === "unread" &&
            unreadUnifiedChats.map((item) =>
              item.kind === "user" ? (
                <button
                  key={item.user.id}
                  className={`user-item${chatMode === "user" && item.user.id === selectedUserId ? " active" : ""}${pinnedChats.has(item.user.id) ? " pinned" : ""}${draggedChatId === item.user.id ? " dragging" : ""}${dragOverId === item.user.id ? " drag-over" : ""}`}
                  onClick={() => {
                    setChatMode("user");
                    setSelectedUserId(item.user.id);
                    setSelectedGroupId("");
                    setIsSelectionMode(false);
                    setSelectedMessageIds(new Set());
                    setUnreadCounts((prev) => {
                      const next = { ...prev };
                      delete next[item.user.id];
                      return next;
                    });
                    setMentionCounts((prev) => {
                      const next = { ...prev };
                      delete next[item.user.id];
                      return next;
                    });
                    if (isMobileViewport) setIsMobileChatOpen(true);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      chatId: item.user.id,
                      type: "user",
                    });
                  }}
                  draggable
                  onDragStart={() => handleDragStart(item.user.id)}
                  onDragOver={(e) => handleDragOver(e, item.user.id)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDrop(item.user.id, unreadUnifiedChats);
                  }}
                  onDragEnd={handleDragEnd}
                >
                  {pinnedChats.has(item.user.id) && (
                    <span className="pin-badge"><DirectNormal size={11} variant="Linear" /></span>
                  )}
                  {hasUsableAvatar(item.user.avatarUrl) &&
                    !brokenAvatarIds[item.user.id] ? (
                    <div className="user-avatar">
                      <img
                        src={`${API_URL}${item.user.avatarUrl}`}
                        alt=""
                        className="user-avatar-img"
                        onError={() =>
                          setBrokenAvatarIds((prev) => ({
                            ...prev,
                            [item.user.id]: true,
                          }))
                        }
                      />
                      {item.user.isOnline && <span className="online-dot" />}
                    </div>
                  ) : (
                    <div className="user-avatar" style={{ background: avatarTint(item.user.id) }}>
                      {getInitialLetter(item.user.displayName)}
                      {item.user.isOnline && <span className="online-dot" />}
                    </div>
                  )}
                  <div className="user-meta">
                    <span>{item.user.displayName}</span>
                    <small>
                      {item.user.statusEmoji || item.user.statusText
                        ? `${item.user.statusEmoji ?? ""} ${item.user.statusText ?? ""}`.trim()
                        : item.user.isOnline
                          ? "online"
                          : formatLastSeen(item.user.lastSeenAt)}
                    </small>
                  </div>
                  {(unreadCounts[item.user.id] || 0) > 0 && (
                    <span className="unread-badge">
                      {unreadCounts[item.user.id]}
                    </span>
                  )}
                  {(mentionCounts[item.user.id] || 0) > 0 && (
                    <span className="mention-notify-badge">@</span>
                  )}
                </button>
              ) : (
                <button
                  key={item.group.id}
                  className={`user-item${chatMode === "group" && item.group.id === selectedGroupId ? " active" : ""}${pinnedChats.has(item.group.id) ? " pinned" : ""}${draggedChatId === item.group.id ? " dragging" : ""}${dragOverId === item.group.id ? " drag-over" : ""}`}
                  onClick={() => {
                    setChatMode("group");
                    setSelectedGroupId(item.group.id);
                    setSelectedUserId("");
                    setIsSelectionMode(false);
                    setSelectedMessageIds(new Set());
                    setUnreadCounts((prev) => {
                      const next = { ...prev };
                      delete next[item.group.id];
                      return next;
                    });
                    setMentionCounts((prev) => {
                      const next = { ...prev };
                      delete next[item.group.id];
                      return next;
                    });
                    if (isMobileViewport) setIsMobileChatOpen(true);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      chatId: item.group.id,
                      type: "group",
                    });
                  }}
                  draggable
                  onDragStart={() => handleDragStart(item.group.id)}
                  onDragOver={(e) => handleDragOver(e, item.group.id)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDrop(item.group.id, unreadUnifiedChats);
                  }}
                  onDragEnd={handleDragEnd}
                >
                  {pinnedChats.has(item.group.id) && (
                    <span className="pin-badge"><DirectNormal size={11} variant="Linear" /></span>
                  )}
                  {item.group.avatarUrl ? (
                    <div className="user-avatar group-avatar">
                      <img
                        src={normalizeFileUrl(item.group.avatarUrl) ?? ""}
                        alt=""
                        className="user-avatar-img"
                      />
                    </div>
                  ) : (
                    <div className="user-avatar group-avatar">
                      {item.group.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="user-meta">
                    <span>{item.group.name}</span>
                    <small>
                      {item.group._count?.members ??
                        item.group.members?.length ??
                        0}{" "}
                      members
                    </small>
                  </div>
                  {(unreadCounts[item.group.id] || 0) > 0 && (
                    <span className="unread-badge">
                      {unreadCounts[item.group.id]}
                    </span>
                  )}
                  {(mentionCounts[item.group.id] || 0) > 0 && (
                    <span className="mention-notify-badge">@</span>
                  )}
                </button>
              ),
            )}

          {/* ── Empty state messages ── */}
          {sidebarTab === "all" && allUnifiedChats.length === 0 && (
            <p
              style={{
                padding: "16px",
                color: "var(--muted)",
                fontSize: 13,
                textAlign: "center",
              }}
            >
              {chatSearch ? "No results found" : "No chats yet"}
            </p>
          )}

          {sidebarTab === "contacts" && filteredUsers.length === 0 && (
            <div
              style={{
                padding: "24px 16px",
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <p
                style={{
                  margin: 0,
                  color: "var(--muted)",
                  fontSize: 13,
                }}
              >
                {chatSearch ? "Foydalanuvchi topilmadi" : "Suhbatlar ro'yxati bo'sh"}
              </p>
              {!chatSearch && (
                <button
                  type="button"
                  onClick={() => setIsAddFriendOpen(true)}
                  style={{
                    background: "rgba(56, 189, 248, 0.15)",
                    color: "var(--theme-accent, #38bdf8)",
                    border: "1px solid rgba(56, 189, 248, 0.3)",
                    borderRadius: "8px",
                    padding: "6px 12px",
                    fontSize: "12.5px",
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  + Do'st qo'shish
                </button>
              )}
            </div>
          )}

          {sidebarTab === "groups" && filteredGroups.length === 0 && (
            <p
              style={{
                padding: "16px",
                color: "var(--muted)",
                fontSize: 13,
                textAlign: "center",
              }}
            >
              {chatSearch ? "No results found" : "No groups yet"}
            </p>
          )}

          {sidebarTab === "unread" && unreadUnifiedChats.length === 0 && (
            <p
              style={{
                padding: "16px",
                color: "var(--muted)",
                fontSize: 13,
                textAlign: "center",
              }}
            >
              No unread messages
            </p>
          )}
        </div>
      </aside>

      {/* ── SIDEBAR RESIZE HANDLE ── */}
      <div
        className="sidebar-resize-handle"
        onMouseDown={handleSidebarMouseDown}
      />

      <main className="chat-panel">
        <header className="chat-header">
          {isMobileViewport && isMobileChatOpen && (
            <button
              className="mobile-chat-back-btn"
              onClick={() => setIsMobileChatOpen(false)}
              aria-label="Back to chats"
            >
              <ArrowLeft size="18" color="currentColor" />
            </button>
          )}
          {/* User/Group avatar in header */}
          {chatMode === "user" && selectedUserId === currentUser.id ? (
            <div
              className="chat-header-avatar saved-avatar"
              style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              <Bookmark2 size={20} color="#ffffff" variant="Linear" />
            </div>
          ) : (
            chatMode === "user" &&
            activeUser &&
            (hasUsableAvatar(activeUser.avatarUrl) &&
              !brokenAvatarIds[activeUser.id] ? (
              <div
                className="chat-header-avatar"
                onClick={() => setRightOpen(!rightOpen)}
                title="View profile"
              >
                <img
                  src={`${API_URL}${activeUser.avatarUrl}`}
                  alt=""
                  className="chat-header-avatar-img"
                  onError={() =>
                    setBrokenAvatarIds((prev) => ({
                      ...prev,
                      [activeUser.id]: true,
                    }))
                  }
                />
                {activeUser.isOnline && <span className="online-dot" />}
              </div>
            ) : (
              <div
                className="chat-header-avatar"
                style={{ background: avatarTint(activeUser.id) }}
                onClick={() => setRightOpen(!rightOpen)}
                title="View profile"
              >
                {getInitialLetter(activeUser.displayName)}
                {activeUser.isOnline && <span className="online-dot" />}
              </div>
            ))
          )}
          {chatMode === "group" &&
            activeGroup &&
            (activeGroup.avatarUrl ? (
              <div
                className="chat-header-avatar group-avatar"
                onClick={() => setRightOpen(!rightOpen)}
                title="View profile"
              >
                <img
                  src={normalizeFileUrl(activeGroup.avatarUrl) ?? ""}
                  alt=""
                  className="chat-header-avatar-img"
                />
              </div>
            ) : (
              <div
                className="chat-header-avatar group-avatar"
                onClick={() => setRightOpen(!rightOpen)}
                title="View profile"
              >
                {activeGroup.name.charAt(0).toUpperCase()}
              </div>
            ))}
          <div
            className="chat-header-info"
            onClick={() =>
              selectedUserId !== currentUser.id && setRightOpen(!rightOpen)
            }
            style={{ cursor: "pointer" }}
          >
            {chatMode === "user" ? (
              selectedUserId === currentUser.id ? (
                <>
                  <strong>Saved Messages</strong>
                  <p>your notes &amp; saved content</p>
                </>
              ) : (
                <>
                  <strong style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span>{activeUser?.displayName ?? "Select a contact"}</span>
                    {activeUser && autoAnswerConfig.selectedUserIds.includes(activeUser.id) && (
                      <span
                        title="Bu do'stingiz avto-javobgichda kutilmoqda"
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          padding: "1px 6px",
                          borderRadius: 8,
                          background: autoAnswerConfig.enabled
                            ? "rgba(34, 197, 94, 0.2)"
                            : "rgba(255, 255, 255, 0.1)",
                          color: autoAnswerConfig.enabled
                            ? "#22c55e"
                            : "var(--text-muted)",
                          border: `1px solid ${autoAnswerConfig.enabled
                            ? "#22c55e"
                            : "rgba(255, 255, 255, 0.2)"
                            }`,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 3,
                        }}
                      >
                        <Flash size={10} variant="Linear" /> Kutilmoqda
                      </span>
                    )}
                  </strong>
                  <p>
                    {activeUser?.isOnline ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#22c55e" }}>
                        <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#22c55e", display: "inline-block" }} />
                        online{activeUser.statusText ? ` • ${activeUser.statusText}` : ""}
                      </span>
                    ) : activeUser ? (
                      formatLastSeen(activeUser.lastSeenAt)
                    ) : (
                      ""
                    )}
                  </p>
                </>
              )
            ) : (
              <>
                <strong>{activeGroup?.name ?? "Select a group"}</strong>
                <p>
                  {activeGroup
                    ? `${activeGroup._count?.members ?? activeGroup.members?.length ?? 0} a'zo`
                    : ""}
                </p>
              </>
            )}
          </div>

          <div className="call-actions">
            {activeUser && activeUser.clientType && (
              <span
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  marginRight: 4,
                  opacity: 0.6,
                }}
              >
                {activeUser.clientType === "web"
                  ? "web"
                  : `v${activeUser.clientVersion || "?"}`}
              </span>
            )}
            {incomingCall ? (
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <button
                  className="btn-call-header-accept"
                  style={{
                    background: "#16a34a",
                    color: "#ffffff",
                    fontWeight: 700,
                    borderRadius: 8,
                    padding: "6px 12px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    border: "none",
                    cursor: "pointer",
                    boxShadow: "0 0 12px rgba(22, 163, 74, 0.7)"
                  }}
                  onClick={() => void acceptCall()}
                >
                  <Call size={16} color="#ffffff" variant="Bold" />
                  <span>Accept</span>
                </button>
                <button
                  className="btn-call-header-decline"
                  style={{
                    background: "#dc2626",
                    color: "#ffffff",
                    fontWeight: 700,
                    borderRadius: 8,
                    padding: "6px 12px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    border: "none",
                    cursor: "pointer"
                  }}
                  onClick={() => declineCall()}
                >
                  <CallSlash size={16} color="#ffffff" variant="Bold" />
                  <span>Deny</span>
                </button>
              </div>
            ) : (
              callStatus === "idle" &&
              chatMode === "user" &&
              selectedUserId !== currentUser.id && (
                <button
                  className="hdr-ic"
                  disabled={!activeUser}
                  onClick={() => startCall()}
                  title="Call"
                  aria-label="Call"
                >
                  <Call size={20} color="currentColor" variant="Linear" />
                </button>
              )
            )}
            {callStatus === "idle" && chatMode === "group" && activeGroup && (
              <button
                className={joinableActiveGroupUserIds.length > 0 ? "header-call-btn" : "hdr-ic"}
                title={joinableActiveGroupUserIds.length > 0 ? "Join" : "Group Call"}
                aria-label={joinableActiveGroupUserIds.length > 0 ? "Join" : "Group Call"}
                onClick={async () => {
                  if (!socketRef.current || !selectedGroupId) return;
                  try {
                    // In group calls, individual audio elements are created per participant.
                    // remoteAudioRef remains inactive to avoid double playback.
                    const audioEl = remoteAudioRef.current;
                    if (audioEl) {
                      audioEl.srcObject = null;
                      audioEl.muted = true;
                      try {
                        audioEl.pause();
                      } catch { }
                    }

                    callGroupIdRef.current = selectedGroupId;
                    setCallMicMuted(false);
                    let rawStream = await getCallMicStream();
                    rawStream = await applyRNNoiseFilter(rawStream);
                    localCallStreamRef.current = rawStream;

                    socketRef.current.emit("group:call:join", {
                      groupId: selectedGroupId,
                    });
                    setGroupCallParticipants([
                      { userId: currentUser.id, speaking: false },
                    ]);
                    setGroupActiveCallUsers((prev) => {
                      const existing = new Set(prev[selectedGroupId] ?? []);
                      existing.add(currentUser.id);
                      return { ...prev, [selectedGroupId]: [...existing] };
                    });
                    startVAD(rawStream, selectedGroupId);
                    setCallPeerId(selectedGroupId);
                    setCallStatus("in-call");
                    setCallMinimized(true);

                    const activeTargetIds = joinableActiveGroupUserIds;
                    const fallbackMemberIds = (activeGroup.members ?? [])
                      .map((member) => member.userId)
                      .filter((memberId) => memberId !== currentUser.id);
                    const isJoiningExisting = activeTargetIds.length > 0;
                    const memberIds = isJoiningExisting
                      ? activeTargetIds
                      : fallbackMemberIds;

                    for (const memberId of memberIds) {
                      // If starting new call, ring all members.
                      // If joining existing call, only initiate offer if my ID < target ID to avoid glare.
                      if (!isJoiningExisting || currentUser.id < memberId) {
                        const peer = setupGroupPeerConnection(memberId);
                        const offer = await peer.createOffer();
                        await peer.setLocalDescription(offer);
                        socketRef.current.emit("group:call:offer", {
                          groupId: selectedGroupId,
                          toUserId: memberId,
                          sdp: offer,
                        });
                      }
                    }
                  } catch (err) {
                    console.error("Group call start error:", err);
                    toast.error("Group callni boshlab bo'lmadi.");
                    stopCall(true);
                  }
                }}
              >
                <Call size={20} color="currentColor" variant="Linear" />
                {joinableActiveGroupUserIds.length > 0 && <span>Join</span>}
              </button>
            )}
            {callStatus !== "idle" && (
              <button
                className="end-call-btn"
                onClick={() => {
                  stopCall(false);
                }}
              >
                End call ({callStatus})
              </button>
            )}
            <button
              ref={deviceSettingsBtnRef}
              className="hdr-ic"
              onClick={() => {
                if (!showDeviceSettings) {
                  void enumerateAudioDevices();
                  setIsAutoAnswerModalOpen(false);
                }
                setShowDeviceSettings((prev) => !prev);
              }}
              title="Ovoz sozlamalari (Audio Settings)"
              style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}
            >
              <Setting4 size="20" variant="Linear" color="currentColor" />
            </button>
            <button
              className="hdr-ic"
              data-auto-answer-trigger
              onClick={(e) => {
                // Open from the same corner as the audio panel (header top-right).
                const header = (e.currentTarget as HTMLElement).closest("header");
                if (header) {
                  const r = header.getBoundingClientRect();
                  // Keep the 400px panel fully on screen.
                  const right = Math.min(
                    window.innerWidth - r.right + 8,
                    Math.max(8, window.innerWidth - 408),
                  );
                  setAutoAnswerAnchor({ top: r.top + 50, right });
                } else {
                  setAutoAnswerAnchor(null);
                }
                setShowDeviceSettings(false);
                setIsAutoAnswerModalOpen((prev) => !prev);
              }}
              title={
                autoAnswerConfig.enabled
                  ? `Avto-javobgich FAOL (${autoAnswerConfig.voice === "uz-UZ-SardorNeural"
                    ? "Sardor"
                    : "Madina"
                  } ovozi)`
                  : "Avto-javobgich (Kutish rejimi)"
              }
            >
              <Flash size="20" variant="Linear" color="currentColor" />
              {autoAnswerConfig.enabled && <span className="hdr-ic-dot" />}
            </button>
            {hasPanelTarget && !isMobileViewport && (
              <button
                className={`hdr-ic${rightOpen ? " on" : ""}`}
                onClick={() => setRightOpen(!rightOpen)}
                title="Profile"
                aria-label="Profile"
                aria-pressed={rightOpen}
              >
                <SidebarRight size="20" variant="Linear" color="currentColor" />
              </button>
            )}
          </div>
          {showDeviceSettings && (
            <div className="device-settings-dropdown aud-panel" ref={deviceSettingsRef}>
              <div className="device-settings-header">
                <div className="aud-title">
                  <Setting4 size="18" variant="Linear" color="var(--accent)" />
                  <span>Audio</span>
                </div>
                <button
                  className="device-settings-close"
                  onClick={() => setShowDeviceSettings(false)}
                  title="Yopish"
                >
                  <CloseCircle size="18" variant="Linear" color="currentColor" />
                </button>
              </div>

              <div className="aud-card">
                <div className="aud-card-head">
                  <span className="aud-card-label">
                    <Microphone2 size={15} color="currentColor" variant="Linear" />
                    Mikrofon
                  </span>
                  <span className="aud-pct">{Math.round(micVolume * 100)}%</span>
                </div>
                <select
                  className="aud-select"
                  value={selectedAudioInput}
                  onChange={(e) => {
                    setSelectedAudioInput(e.target.value);
                    localStorage.setItem("audio_input", e.target.value);
                  }}
                >
                  {audioInputDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Mikrofon ${d.deviceId.slice(0, 8)}`}
                    </option>
                  ))}
                </select>
                <MicLevelMeter
                  getStream={() => micTestStreamRef.current ?? localCallStreamRef.current}
                />
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.05"
                  value={micVolume}
                  title="Ikki marta bosing: 100%"
                  onDoubleClick={() => {
                    setMicVolume(1);
                    if (micGainNodeRef.current) micGainNodeRef.current.gain.value = 1;
                    localStorage.setItem("mic_volume", "1");
                  }}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setMicVolume(v);
                    if (micGainNodeRef.current) micGainNodeRef.current.gain.value = v;
                    localStorage.setItem("mic_volume", String(v));
                  }}
                  className="volume-slider aud-slider"
                  style={{ ["--fill" as any]: `${(micVolume / 2) * 100}%` }}
                />
              </div>

              <div className="aud-card">
                <div className="aud-card-head">
                  <span className="aud-card-label">
                    <VolumeHigh size={15} color="currentColor" variant="Linear" />
                    Karnay
                  </span>
                  <span className="aud-pct">{Math.round(speakerVolume * 100)}%</span>
                </div>
                <select
                  className="aud-select"
                  value={selectedAudioOutput}
                  onChange={(e) => {
                    setSelectedAudioOutput(e.target.value);
                    localStorage.setItem("audio_output", e.target.value);
                  }}
                >
                  {audioOutputDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Karnay ${d.deviceId.slice(0, 8)}`}
                    </option>
                  ))}
                </select>
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.05"
                  value={speakerVolume}
                  title="Ikki marta bosing: 100%"
                  onDoubleClick={() => {
                    setSpeakerVolume(1);
                    if (remoteAudioRef.current) remoteAudioRef.current.volume = toMediaElementVolume(1);
                    localStorage.setItem("speaker_volume", "1");
                  }}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setSpeakerVolume(v);
                    if (remoteAudioRef.current)
                      remoteAudioRef.current.volume = toMediaElementVolume(v);
                    localStorage.setItem("speaker_volume", String(v));
                  }}
                  className="volume-slider aud-slider"
                  style={{ ["--fill" as any]: `${(speakerVolume / 2) * 100}%` }}
                />
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={noiseReduction}
                className={`aud-nr${noiseReduction ? " on" : ""}`}
                onClick={() => {
                  const next = !noiseReduction;
                  setNoiseReduction(next);
                  localStorage.setItem("noise_reduction", next.toString());
                }}
              >
                <MagicStar size={18} variant="Linear" color="currentColor" />
                <span className="aud-nr-text">
                  <span className="aud-nr-title">
                    {noiseReduction ? "Shovqin filtri yoqilgan" : "Shovqin filtri o'chiq"}
                  </span>
                  <span className="aud-nr-sub">
                    {noiseReduction
                      ? "Faqat sizning mikrofoningiz"
                      : "Yoqish uchun bosing"}
                  </span>
                </span>
                {noiseReduction ? (
                  <TickCircle size={18} variant="Linear" color="currentColor" />
                ) : (
                  <span className="aud-nr-dot" />
                )}
              </button>
              <button
                className={`btn-test-audio aud-test${isMicTesting ? " active" : ""}`}
                onClick={async () => {
                  if (isMicTesting) {
                    // Stop test
                    const testAudio = document.getElementById("mic-test-audio") as HTMLAudioElement | null;
                    if (testAudio) {
                      testAudio.pause();
                      testAudio.srcObject = null;
                    }
                    micTestStreamRef.current
                      ?.getTracks()
                      .forEach((t) => t.stop());
                    micTestStreamRef.current = null;
                    micTestAudioCtxRef.current?.close().catch(() => { });
                    micTestAudioCtxRef.current = null;
                    setIsMicTesting(false);
                    return;
                  }
                  try {
                    const audioConstraints: any = {
                      noiseSuppression: noiseReduction,
                      echoCancellation: true,
                      autoGainControl: true,
                      googEchoCancellation: true,
                      googAutoGainControl: true,
                      googNoiseSuppression: noiseReduction,
                      googHighpassFilter: true,
                      googTypingNoiseDetection: noiseReduction,
                      ...(selectedAudioInput
                        ? { deviceId: { exact: selectedAudioInput } }
                        : {}),
                    };
                    let stream = await navigator.mediaDevices.getUserMedia({
                      audio: audioConstraints,
                    });
                    stream = await applyRNNoiseFilter(stream);
                    micTestStreamRef.current = stream;

                    let testAudio = document.getElementById("mic-test-audio") as HTMLAudioElement | null;
                    if (!testAudio) {
                      testAudio = document.createElement("audio");
                      testAudio.id = "mic-test-audio";
                      testAudio.autoplay = true;
                      testAudio.style.display = "none";
                      document.body.appendChild(testAudio);
                    }
                    testAudio.srcObject = stream;
                    testAudio.volume = toMediaElementVolume(speakerVolume);
                    if (selectedAudioOutput && typeof (testAudio as any).setSinkId === "function") {
                      (testAudio as any).setSinkId(selectedAudioOutput).catch(() => { });
                    }
                    await testAudio.play().catch(() => { });
                    setIsMicTesting(true);
                    toast.success("🎤 Mikrofon test — gapiring yoki klaviaturani bosing!");
                  } catch {
                    toast.error("Mikrofon ruxsati yo'q!");
                  }
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {isMicTesting ? (
                    <>
                      <StopCircle size={15} variant="Linear" /> Testni to'xtatish
                    </>
                  ) : (
                    <>
                      <Microphone size={15} variant="Linear" /> Mikrofonni tekshirish
                    </>
                  )}
                </span>
              </button>
            </div>
          )}
        </header>

        <section
          className={`messages${isSelectionMode ? " selection-active" : ""}`}
        >
          {chatMode === "user" && (
            <>
              {isLoadingMessages && (
                <p style={{ color: "var(--muted)", textAlign: "center" }}>
                  Loading...
                </p>
              )}
              {!isLoadingMessages &&
                (() => {
                  const userVoiceQueue = messages
                    .filter(
                      (m) =>
                        m.type === "VOICE" && !!normalizeFileUrl(m.fileUrl),
                    )
                    .map((m) => ({
                      id: m.id,
                      src: normalizeFileUrl(m.fileUrl) ?? "",
                      durationSec: m.durationSec,
                    }));
                  return messages.map((message, idx) => {
                    const isMine = message.senderId === currentUser.id;
                    const dayLabel = daySeparatorLabel(message.createdAt, messages[idx - 1]?.createdAt);
                    return (
                      <Fragment key={message.id}>
                      {dayLabel && <div className="day-separator">{dayLabel}</div>}
                      <div
                        id={`msg-${message.id}`}
                        className={`message-row${isMine ? " mine" : ""}${isSelectionMode ? " selectable" : ""}${selectedMessageIds.has(message.id) ? " selected" : ""}`}
                        onClick={(e) => {
                          if (isSelectionMode) {
                            if (
                              e.shiftKey &&
                              lastSelectedIndexRef.current !== null
                            ) {
                              // Shift+Click: select range
                              const start = Math.min(
                                lastSelectedIndexRef.current,
                                idx,
                              );
                              const end = Math.max(
                                lastSelectedIndexRef.current,
                                idx,
                              );
                              setSelectedMessageIds((prev) => {
                                const next = new Set(prev);
                                for (let i = start; i <= end; i++) {
                                  next.add(messages[i].id);
                                }
                                return next;
                              });
                            } else {
                              setSelectedMessageIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(message.id))
                                  next.delete(message.id);
                                else next.add(message.id);
                                return next;
                              });
                              lastSelectedIndexRef.current = idx;
                            }
                          }
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          if (isSelectionMode) {
                            setSelectedMessageIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(message.id)) next.delete(message.id);
                              else next.add(message.id);
                              return next;
                            });
                            lastSelectedIndexRef.current = idx;
                          } else {
                            setMsgContextMenu({
                              x: e.clientX,
                              y: e.clientY,
                              message,
                              isGroup: (chatMode as string) === "group",
                            });
                          }
                        }}
                      >
                        {isSelectionMode && (
                          <label
                            className="msg-checkbox"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={selectedMessageIds.has(message.id)}
                              onChange={(e) => {
                                if (
                                  e.nativeEvent instanceof MouseEvent &&
                                  e.nativeEvent.shiftKey &&
                                  lastSelectedIndexRef.current !== null
                                ) {
                                  const start = Math.min(
                                    lastSelectedIndexRef.current,
                                    idx,
                                  );
                                  const end = Math.max(
                                    lastSelectedIndexRef.current,
                                    idx,
                                  );
                                  setSelectedMessageIds((prev) => {
                                    const next = new Set(prev);
                                    for (let i = start; i <= end; i++) {
                                      next.add(messages[i].id);
                                    }
                                    return next;
                                  });
                                } else {
                                  setSelectedMessageIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(message.id))
                                      next.delete(message.id);
                                    else next.add(message.id);
                                    return next;
                                  });
                                  lastSelectedIndexRef.current = idx;
                                }
                              }}
                            />
                          </label>
                        )}
                        <article
                          className={isMine ? "message mine" : "message"}
                        >
                          {message.replyTo && (
                            <div
                              className="msg-reply-quote"
                              onClick={(e) => {
                                e.stopPropagation();
                                scrollToMessage(message.replyToId);
                              }}
                            >
                              <div className="msg-reply-quote-body">
                                <span className="msg-reply-quote-sender">
                                  {message.replyTo.senderId === currentUser.id
                                    ? "Siz"
                                    : users.find(
                                      (u) => u.id === message.replyTo?.senderId,
                                    )?.displayName || "Suhbatdosh"}
                                </span>
                                <span className="msg-reply-quote-text">
                                  {message.replyTo.type === "FILE"
                                    ? message.replyTo.fileName
                                      ? `Fayl: ${message.replyTo.fileName}`
                                      : "Fayl"
                                    : message.replyTo.type === "VOICE"
                                      ? "Ovozli xabar"
                                      : message.replyTo.type === "LOCATION"
                                        ? "Geolokatsiya"
                                        : message.replyTo.text || "Xabar"}
                                </span>
                              </div>
                            </div>
                          )}
                          <div className={bubbleClass(message)}>
                            {renderMessage(
                              message,
                              setLightboxUrl,
                              isMine,
                              handleMentionClick,
                              userVoiceQueue,
                              isMine
                                ? "Siz"
                                : users.find((u) => u.id === message.senderId)?.displayName,
                            )}
                          <time
                            title={
                              message.isPending
                                ? "Yuborilmoqda..."
                                : isMine
                                  ? message.readAt
                                    ? `Yetkazildi: ${new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}\nO'qildi: ${formatReadReceiptTime(message.readAt)}`
                                    : `Yetkazildi: ${new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}\nHali o'qilmagan`
                                  : `Qabul qilindi: ${new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                            }
                          >
                            {message.editedAt && (
                              <span
                                className="msg-edited-tag"
                                title={new Date(message.editedAt).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              >
                                tahrirlangan
                              </span>
                            )}
                            {new Date(message.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                            <span
                              className={`msg-check${message.readAt ? " read" : ""}${!isMine && message.seenAt ? " seen" : ""}`}
                              title={
                                isMine
                                  ? message.readAt
                                    ? `O'qilgan vaqti: ${formatReadReceiptTime(message.readAt)}`
                                    : "Hali o'qilmagan"
                                  : undefined
                              }
                              style={{ display: "inline-flex", alignItems: "center", gap: 2, cursor: isMine ? "help" : "default" }}
                            >
                              {message.isPending ? (
                                <Clock size="12" variant="Linear" />
                              ) : isMine ? (
                                <ReadTicks read={Boolean(message.readAt)} />
                              ) : null}
                            </span>
                          </time>
                          </div>
                          {messageReactions[message.id] &&
                            Object.keys(messageReactions[message.id]).length > 0 && (
                              <div
                                className="msg-reactions-row"
                                style={{
                                  display: "flex",
                                  flexWrap: "wrap",
                                  gap: 4,
                                  marginTop: 4,
                                  marginBottom: 2,
                                }}
                              >
                                {Object.entries(messageReactions[message.id]).map(
                                  ([emoji, userIds]) => {
                                    const hasReacted = userIds.includes(
                                      currentUser.id,
                                    );
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        className={`msg-reaction-badge${hasReacted ? " active" : ""}`}
                                        style={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: 3,
                                          fontSize: "12px",
                                          padding: "2px 7px",
                                          borderRadius: "12px",
                                          border: hasReacted
                                            ? "1px solid #16a34a"
                                            : "1px solid rgba(255,255,255,0.15)",
                                          background: hasReacted
                                            ? "rgba(22, 163, 74, 0.25)"
                                            : "rgba(0,0,0,0.35)",
                                          color: "#fff",
                                          cursor: "pointer",
                                        }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleReaction(message.id, emoji, false);
                                        }}
                                      >
                                        <span>{emoji}</span>
                                        <span
                                          style={{
                                            fontSize: 10,
                                            fontWeight: 600,
                                            opacity: 0.85,
                                          }}
                                        >
                                          {userIds.length}
                                        </span>
                                      </button>
                                    );
                                  },
                                )}
                              </div>
                            )}
                        </article>
                      </div>
                      </Fragment>
                    );
                  });
                })()}
              {typingFromUserId === selectedUserId && (
                <div className="typing-indicator-row">
                  <span className="typing-name">yozmoqda</span>
                  <span className="typing-dots">
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                  </span>
                </div>
              )}
            </>
          )}

          {chatMode === "group" && (
            <>
              {isLoadingGroupMessages && (
                <p style={{ color: "var(--muted)", textAlign: "center" }}>
                  Loading...
                </p>
              )}
              {!isLoadingGroupMessages &&
                (() => {
                  const groupVoiceQueue = groupMessages
                    .filter(
                      (m) =>
                        m.type === "VOICE" && !!normalizeFileUrl(m.fileUrl),
                    )
                    .map((m) => ({
                      id: m.id,
                      src: normalizeFileUrl(m.fileUrl) ?? "",
                      durationSec: m.durationSec,
                    }));
                  return groupMessages.map((message, idx) => {
                    const isMine = message.senderId === currentUser.id;
                    const dayLabel = daySeparatorLabel(message.createdAt, groupMessages[idx - 1]?.createdAt);
                    return (
                      <Fragment key={message.id}>
                      {dayLabel && <div className="day-separator">{dayLabel}</div>}
                      <div
                        id={`msg-${message.id}`}
                        className={`message-row${isMine ? " mine" : ""}${isSelectionMode ? " selectable" : ""}${selectedMessageIds.has(message.id) ? " selected" : ""}`}
                        onClick={(e) => {
                          if (isSelectionMode) {
                            if (
                              e.shiftKey &&
                              lastSelectedIndexRef.current !== null
                            ) {
                              const start = Math.min(
                                lastSelectedIndexRef.current,
                                idx,
                              );
                              const end = Math.max(
                                lastSelectedIndexRef.current,
                                idx,
                              );
                              setSelectedMessageIds((prev) => {
                                const next = new Set(prev);
                                for (let i = start; i <= end; i++) {
                                  next.add(groupMessages[i].id);
                                }
                                return next;
                              });
                            } else {
                              setSelectedMessageIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(message.id))
                                  next.delete(message.id);
                                else next.add(message.id);
                                return next;
                              });
                              lastSelectedIndexRef.current = idx;
                            }
                          }
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          if (isSelectionMode) {
                            setSelectedMessageIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(message.id)) next.delete(message.id);
                              else next.add(message.id);
                              return next;
                            });
                            lastSelectedIndexRef.current = idx;
                          } else {
                            setMsgContextMenu({
                              x: e.clientX,
                              y: e.clientY,
                              message,
                              isGroup: (chatMode as string) === "group",
                            });
                          }
                        }}
                      >
                        {isSelectionMode && (
                          <label
                            className="msg-checkbox"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={selectedMessageIds.has(message.id)}
                              onChange={(e) => {
                                if (
                                  e.nativeEvent instanceof MouseEvent &&
                                  e.nativeEvent.shiftKey &&
                                  lastSelectedIndexRef.current !== null
                                ) {
                                  const start = Math.min(
                                    lastSelectedIndexRef.current,
                                    idx,
                                  );
                                  const end = Math.max(
                                    lastSelectedIndexRef.current,
                                    idx,
                                  );
                                  setSelectedMessageIds((prev) => {
                                    const next = new Set(prev);
                                    for (let i = start; i <= end; i++) {
                                      next.add(groupMessages[i].id);
                                    }
                                    return next;
                                  });
                                } else {
                                  setSelectedMessageIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(message.id))
                                      next.delete(message.id);
                                    else next.add(message.id);
                                    return next;
                                  });
                                  lastSelectedIndexRef.current = idx;
                                }
                              }}
                            />
                          </label>
                        )}
                        <article
                          className={isMine ? "message mine" : "message"}
                          title={(() => {
                            if (!isMine) return undefined;
                            const seenEntries = (message.seenBy ?? [])
                              .filter((seen) => seen.userId !== message.senderId);
                            if (seenEntries.length === 0) return "Hali hech kim ko'rmagan";
                            const formatted = seenEntries.map((seen) => {
                              const name =
                                seen.user?.displayName ||
                                users.find((u) => u.id === seen.userId)?.displayName ||
                                "Guruh a'zosi";
                              const timeStr = seen.seenAt ? ` (${formatReadReceiptTime(seen.seenAt)})` : "";
                              return `• ${name}${timeStr}`;
                            });
                            return `Ko'rganlar:\n${formatted.join("\n")}`;
                          })()}
                        >
                          {!isMine && (
                            <small className="group-sender">
                              {message.sender?.displayName ?? "?"}
                            </small>
                          )}
                          {message.replyTo && (
                            <div
                              className="msg-reply-quote"
                              onClick={(e) => {
                                e.stopPropagation();
                                scrollToMessage(message.replyToId);
                              }}
                            >
                              <div className="msg-reply-quote-body">
                                <span className="msg-reply-quote-sender">
                                  {message.replyTo.senderId === currentUser.id
                                    ? "Siz"
                                    : (message.replyTo as GroupMessage).sender
                                      ?.displayName ||
                                    users.find(
                                      (u) => u.id === message.replyTo?.senderId,
                                    )?.displayName ||
                                    "Guruh a'zosi"}
                                </span>
                                <span className="msg-reply-quote-text">
                                  {message.replyTo.type === "FILE"
                                    ? message.replyTo.fileName
                                      ? `Fayl: ${message.replyTo.fileName}`
                                      : "Fayl"
                                    : message.replyTo.type === "VOICE"
                                      ? "Ovozli xabar"
                                      : message.replyTo.type === "LOCATION"
                                        ? "Geolokatsiya"
                                        : message.replyTo.text || "Xabar"}
                                </span>
                              </div>
                            </div>
                          )}
                          <div className={bubbleClass(message as unknown as Message)}>
                            {renderMessage(
                              message as unknown as Message,
                              setLightboxUrl,
                              isMine,
                              handleMentionClick,
                              groupVoiceQueue,
                              isMine ? "Siz" : message.sender?.displayName,
                            )}
                          <time
                            title={(() => {
                              if (!isMine) {
                                return `Qabul qilindi: ${new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
                              }
                              const seenEntries = (message.seenBy ?? [])
                                .filter((seen) => seen.userId !== message.senderId);
                              if (seenEntries.length === 0) {
                                return `Yetkazildi: ${new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}\nHali hech kim ko'rmagan`;
                              }
                              const formatted = seenEntries.map((seen) => {
                                const name =
                                  seen.user?.displayName ||
                                  users.find((u) => u.id === seen.userId)?.displayName ||
                                  "Guruh a'zosi";
                                const timeStr = seen.seenAt ? ` (${formatReadReceiptTime(seen.seenAt)})` : "";
                                return `• ${name}${timeStr}`;
                              });
                              return `Ko'rganlar:\n${formatted.join("\n")}`;
                            })()}
                          >
                            {message.editedAt && (
                              <span
                                className="msg-edited-tag"
                                title={new Date(message.editedAt).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              >
                                tahrirlangan
                              </span>
                            )}
                            {new Date(message.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                            {message.isPending ? (
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  marginLeft: 4,
                                }}
                              >
                                <Clock size="12" variant="Linear" />
                              </span>
                            ) : isMine ? (
                              <span
                                className={`msg-check${(message.seenBy?.length ?? 0) > 0 ? " read" : ""}`}
                                style={{ display: "inline-flex", alignItems: "center", gap: 2, marginLeft: 2 }}
                              >
                                <ReadTicks read={(message.seenBy?.length ?? 0) > 0} />
                              </span>
                            ) : null}
                          </time>
                          </div>
                          {messageReactions[message.id] &&
                            Object.keys(messageReactions[message.id]).length > 0 && (
                              <div
                                className="msg-reactions-row"
                                style={{
                                  display: "flex",
                                  flexWrap: "wrap",
                                  gap: 4,
                                  marginTop: 4,
                                  marginBottom: 2,
                                }}
                              >
                                {Object.entries(messageReactions[message.id]).map(
                                  ([emoji, userIds]) => {
                                    const hasReacted = userIds.includes(
                                      currentUser.id,
                                    );
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        className={`msg-reaction-badge${hasReacted ? " active" : ""}`}
                                        style={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: 3,
                                          fontSize: "12px",
                                          padding: "2px 7px",
                                          borderRadius: "12px",
                                          border: hasReacted
                                            ? "1px solid #16a34a"
                                            : "1px solid rgba(255,255,255,0.15)",
                                          background: hasReacted
                                            ? "rgba(22, 163, 74, 0.25)"
                                            : "rgba(0,0,0,0.35)",
                                          color: "#fff",
                                          cursor: "pointer",
                                        }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleReaction(message.id, emoji, true);
                                        }}
                                      >
                                        <span>{emoji}</span>
                                        <span
                                          style={{
                                            fontSize: 10,
                                            fontWeight: 600,
                                            opacity: 0.85,
                                          }}
                                        >
                                          {userIds.length}
                                        </span>
                                      </button>
                                    );
                                  },
                                )}
                              </div>
                            )}
                        </article>
                      </div>
                      </Fragment>
                    );
                  });
                })()}
              {groupTypingUserId && (
                <div className="typing-indicator-row">
                  <span className="typing-name">
                    {users.find((u) => u.id === groupTypingUserId)?.displayName ??
                      "Kimdir"}{" "}
                    yozmoqda
                  </span>
                  <span className="typing-dots">
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                  </span>
                </div>
              )}
            </>
          )}
          <div ref={messagesEndRef} />
        </section>

        {/* ── Selection action bar ── */}
        {isSelectionMode && (
          <div className="selection-bar">
            <button
              className="sel-btn sel-forward"
              onClick={() => setShowForwardModal(true)}
            >
              ⤳ Forward ({selectedMessageIds.size})
            </button>
            <button
              className="sel-btn sel-save"
              onClick={async () => {
                try {
                  await api.post("/messages/forward", {
                    messageIds: [...selectedMessageIds],
                    recipientId: currentUser.id,
                  });
                  toast.success(
                    `${selectedMessageIds.size} message(s) saved to Saved Messages`,
                  );
                } catch (err) {
                  toast.error(readAxiosMessage(err, "Failed to save"));
                }
                setSelectedMessageIds(new Set());
                setIsSelectionMode(false);
              }}
            >
              🔖 Save ({selectedMessageIds.size})
            </button>
            {/* Show in Explorer — only when 1 file message selected and already downloaded */}
            {selectedMessageIds.size === 1 &&
              (() => {
                const selMsg = messages.find((m) =>
                  selectedMessageIds.has(m.id),
                );
                return selMsg && selMsg.type === "FILE" && selMsg.fileUrl ? (
                  <>
                    <button
                      className="sel-btn sel-explorer"
                      onClick={async () => {
                        try {
                          const rawUrl = selMsg.fileUrl ?? "";
                          const url = normalizeFileUrl(rawUrl) ?? rawUrl;
                          const savedPath = await SaveFileFromURL(
                            url,
                            selMsg.fileName ?? "file",
                          );
                          await ShowInExplorer(savedPath);
                        } catch (err) {
                          toast.error("Error opening file");
                        }
                      }}
                    >
                      📂 Show in Explorer
                    </button>
                  </>
                ) : null;
              })()}
            <button
              className="sel-btn sel-delete"
              onClick={() => {
                if (selectedMessageIds.size === 0) return;
                const isGroup = (chatMode as string) === "group";
                const hasMyMessage = isGroup
                  ? false
                  : messages.some(
                    (m) =>
                      selectedMessageIds.has(m.id) &&
                      m.senderId === currentUser?.id,
                  );
                const activePartnerName =
                  users.find((u) => u.id === selectedUserId)?.displayName ||
                  "suhbatdosh";
                setDeleteModalState({
                  isOpen: true,
                  messageIds: [...selectedMessageIds],
                  canDeleteForEveryone: hasMyMessage,
                  recipientName: activePartnerName,
                  isGroup,
                });
              }}
            >
              🗑 Delete ({selectedMessageIds.size})
            </button>
            <button
              className="sel-btn sel-cancel"
              onClick={() => {
                setIsSelectionMode(false);
                setSelectedMessageIds(new Set());
              }}
            >
              ✕ Cancel
            </button>
          </div>
        )}

        {/* ── Forward modal ── */}
        <ForwardModal
          isOpen={showForwardModal}
          onClose={() => setShowForwardModal(false)}
          currentUser={currentUser}
          users={users}
          selectedMessageIds={selectedMessageIds}
          onForwardComplete={() => {
            setSelectedMessageIds(new Set());
            setIsSelectionMode(false);
          }}
        />

        <section className="composer">
          {/* Attachment preview area */}
          {messageType === "FILE" && (
            <div className="composer-attach-area">
              {pendingAttachments.length > 0 ? (
                <div className="composer-attachment-list">
                  {pendingAttachments.map((item) => (
                    <div key={item.id} className="composer-attachment-item">
                      {item.previewUrl ? (
                        <button
                          className="composer-attachment-preview"
                          type="button"
                          onClick={() => setLightboxUrl(item.previewUrl)}
                          title="Preview"
                        >
                          <img src={item.previewUrl} alt={item.file.name} />
                        </button>
                      ) : (
                        <div className="composer-attachment-preview composer-attachment-file">
                          <DocumentUpload size="18" variant="Linear" />
                        </div>
                      )}
                      <button
                        className="composer-attachment-name"
                        type="button"
                        onClick={() =>
                          item.previewUrl && setLightboxUrl(item.previewUrl)
                        }
                        title={item.file.name}
                      >
                        {item.file.name}
                      </button>
                      <button
                        className="attach-cancel"
                        onClick={() => removePendingAttachment(item.id)}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              ) : selectedFile ? (
                <span>📎 {selectedFile.name}</span>
              ) : (
                <span>Fayl tanlang yoki Ctrl+V bilan rasm qo'ying</span>
              )}
              <button
                className="attach-cancel"
                onClick={() => {
                  setMessageType("TEXT");
                  setSelectedFile(null);
                  clearPendingAttachments();
                }}
              >
                ✕
              </button>
            </div>
          )}

          {messageType === "LOCATION" && (
            <div className="composer-attach-area">
              <span>
                📍{" "}
                {locationLat && locationLng
                  ? `Location: ${Number(locationLat).toFixed(5)}, ${Number(locationLng).toFixed(5)}`
                  : "Detecting location..."}
              </span>
              <button
                className="attach-cancel"
                onClick={() => {
                  setMessageType("TEXT");
                  setLocationLat("");
                  setLocationLng("");
                  setLocationAccuracy(null);
                }}
              >
                ✕
              </button>
            </div>
          )}

          {messageType === "VOICE" && !isRecordingVoice && voiceBlob && (
            <div className="composer-attach-area">
              <span>🎤 Voice yozuv ({voiceDurationSec}s)</span>
              <button
                className="attach-cancel"
                onClick={() => {
                  setMessageType("TEXT");
                  setVoiceBlob(null);
                  setVoiceDurationSec(null);
                }}
              >
                ✕
              </button>
            </div>
          )}

          {/* ── SCHEDULED MESSAGE COUNTDOWN BANNER ── */}
          {scheduledMessage && (
            <div className="composer-scheduled-banner">
              <div className="scheduled-banner-info">
                <span style={{ fontSize: 18 }}>⏱️</span>
                <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <strong style={{ color: "var(--accent, #0088cc)" }}>
                      Kutilmoqda ({scheduledMessage.remainingSec}s):
                    </strong>
                    <span style={{ fontSize: 11, opacity: 0.75 }}>
                      {scheduledMessage.targetName}ga
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: 12,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      maxWidth: "280px",
                    }}
                    title={scheduledMessage.messageText}
                  >
                    {scheduledMessage.messageText ||
                      (scheduledMessage.messageType === "VOICE"
                        ? "🎤 Ovozli xabar"
                        : "📁 Fayl / media")}
                  </span>
                </div>
              </div>
              <div className="scheduled-banner-actions">
                <button
                  type="button"
                  className="scheduled-btn-send-now"
                  onClick={() => executeScheduledSend(scheduledMessage, true)}
                  title="Darhol hozir yuborish"
                >
                  🚀 Hozir yuborish
                </button>
                <button
                  type="button"
                  className="scheduled-btn-cancel"
                  onClick={cancelScheduledMessage}
                  title="Bekor qilish va matnni qaytarish"
                >
                  ✕ Bekor qilish
                </button>
              </div>
            </div>
          )}

          {/* ── ACTIVE P2P TRANSFERS BANNER FOR THIS CHAT ── */}
          {chatMode === "user" &&
            selectedUserId &&
            Object.values(p2pTransfers)
              .filter((t) => t.peerUserId === selectedUserId)
              .map((t) => (
                <div key={t.id} className="p2p-transfer-card">
                  <div className="p2p-transfer-header">
                    <div className="p2p-transfer-icon">🌐</div>
                    <div className="p2p-transfer-info">
                      <div className="p2p-transfer-title">
                        {t.status === "incoming" && (
                          <span>
                            <strong>{t.peerName}</strong> sizga fayl yubormoqchi:
                          </span>
                        )}
                        {t.status === "offered" && (
                          <span>ZeroTier P2P fayl taklifi (kutilmoqda...)</span>
                        )}
                        {t.status === "saving" && (
                          <span>Fayl saqlash joyi tanlanmoqda...</span>
                        )}
                        {t.status === "transferring" && (
                          <span>
                            {t.isReceiver ? "⬇ Yuklab olinmoqda" : "⬆ Yuborilmoqda"}:{" "}
                            <strong>{t.speed}</strong>
                          </span>
                        )}
                        {t.status === "completed" && (
                          <span style={{ color: "var(--success, #10b981)" }}>
                            ✅ Fayl to'liq uzatildi!
                          </span>
                        )}
                        {t.status === "declined" && (
                          <span style={{ color: "var(--danger, #ef4444)" }}>
                            ✕ Rad etildi
                          </span>
                        )}
                        {t.status === "failed" && (
                          <span style={{ color: "var(--danger, #ef4444)" }}>
                            ✕ Xatolik: {t.error || "Uzildi"}
                          </span>
                        )}
                      </div>
                      <div className="p2p-transfer-filename">
                        📄 {t.fileName} <small>({formatFileSize(t.fileSize)})</small>
                      </div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  {(t.status === "transferring" || t.status === "completed") && (
                    <div className="p2p-transfer-progress-box">
                      <div className="p2p-progress-track">
                        <div
                          className="p2p-progress-fill"
                          style={{ width: `${t.percent}%` }}
                        />
                      </div>
                      <div className="p2p-progress-meta">
                        <span>
                          {formatFileSize(t.bytes)} / {formatFileSize(t.fileSize)}
                        </span>
                        <span>{t.percent}%</span>
                      </div>
                    </div>
                  )}

                  {/* Action buttons */}
                  <div className="p2p-transfer-actions">
                    {t.status === "incoming" && (
                      <>
                        <button
                          type="button"
                          className="p2p-btn-accept"
                          onClick={() => handleAcceptP2P(t)}
                        >
                          ✓ Qabul qilish
                        </button>
                        <button
                          type="button"
                          className="p2p-btn-decline"
                          onClick={() => handleDeclineP2P(t.id, t.peerUserId)}
                        >
                          ✕ Rad etish
                        </button>
                      </>
                    )}
                    {t.status === "offered" && (
                      <button
                        type="button"
                        className="p2p-btn-cancel"
                        onClick={() => handleCancelP2P(t.id, t.peerUserId)}
                      >
                        Bekor qilish
                      </button>
                    )}
                    {t.status === "transferring" && (
                      <button
                        type="button"
                        className="p2p-btn-cancel"
                        onClick={() => handleCancelP2P(t.id, t.peerUserId)}
                      >
                        Bekor qilish
                      </button>
                    )}
                    {t.status === "completed" && (
                      <>
                        {t.isReceiver && t.filePath && (
                          <button
                            type="button"
                            className="p2p-btn-open-folder"
                            onClick={() => handleOpenP2PFolder(t.filePath)}
                          >
                            📁 Papkani ochish
                          </button>
                        )}
                        <button
                          type="button"
                          className="p2p-btn-dismiss"
                          onClick={() => {
                            setP2pTransfers((prev) => {
                              const copy = { ...prev };
                              delete copy[t.id];
                              return copy;
                            });
                          }}
                        >
                          Yopish
                        </button>
                      </>
                    )}
                    {(t.status === "declined" || t.status === "failed") && (
                      <button
                        type="button"
                        className="p2p-btn-dismiss"
                        onClick={() => {
                          setP2pTransfers((prev) => {
                            const copy = { ...prev };
                            delete copy[t.id];
                            return copy;
                          });
                        }}
                      >
                        Yopish
                      </button>
                    )}
                  </div>
                </div>
              ))}

          {/* ── REPLY / EDIT ACTION BAR ── */}
          {replyingToMessage && (
            <div className="composer-action-bar reply-bar">
              <div className="composer-action-icon">
                <Back size={18} variant="Linear" />
              </div>
              <div className="composer-action-details">
                <span className="composer-action-title">
                  {replyingToMessage.senderName}ga javob
                </span>
                <span className="composer-action-preview">
                  {replyingToMessage.text}
                </span>
              </div>
              <button
                type="button"
                className="composer-action-close"
                onClick={() => setReplyingToMessage(null)}
                title="Bekor qilish (Esc)"
              >
                <CloseCircle size={18} variant="Linear" />
              </button>
            </div>
          )}

          {editingMessage && (
            <div className="composer-action-bar edit-bar">
              <div className="composer-action-icon">
                <Edit2 size={18} variant="Linear" />
              </div>
              <div className="composer-action-details">
                <span className="composer-action-title">Xabarni tahrirlash</span>
                <span className="composer-action-preview">
                  {editingMessage.text}
                </span>
              </div>
              <button
                type="button"
                className="composer-action-close"
                onClick={handleCancelEdit}
                title="Bekor qilish (Esc)"
              >
                <CloseCircle size={18} variant="Linear" />
              </button>
            </div>
          )}

          {/* Main input row */}
          <div
            className={`composer-row${composerDragActive ? " file-drag-active" : ""}`}
            onDragOver={handleComposerDragOver}
            onDragEnter={handleComposerDragOver}
            onDragLeave={() => setComposerDragActive(false)}
            onDrop={handleComposerDrop}
          >
            {isRecordingVoice ? (
              <div className="voice-composer-active">
                <button
                  type="button"
                  className="voice-cancel-circle"
                  onClick={cancelVoiceRecording}
                  title="Bekor qilish (Esc)"
                >
                  ✕
                </button>
                <div className="voice-live-indicator">
                  <span className="voice-rec-dot" />
                  <span className="rec-timer">
                    {formatDuration(recordingDurationSec)}
                  </span>
                </div>
                <div className="waveform-live">
                  {recordingWaveform.length > 0 ? (
                    recordingWaveform.map((v, i) => (
                      <div
                        key={i}
                        className="waveform-bar"
                        style={{ height: `${Math.max(4, Math.round(v * 28))}px` }}
                      />
                    ))
                  ) : (
                    <div style={{ color: "var(--muted, #94a3b8)", fontSize: 13, fontStyle: "italic" }}>
                      Gapiring...
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="send-btn-round voice-send-btn"
                  onClick={() => stopVoiceRecording(true)}
                  disabled={isSending}
                  title="Yuborish (Enter yoki qo'yib yuboring)"
                >
                  {isSending ? (
                    <Clock size="18" variant="Linear" />
                  ) : (
                    <Send2 size="18" variant="Bold" />
                  )}
                </button>
              </div>
            ) : (
              <>
                <div className="attach-wrapper">
                  <button
                    className="attach-btn"
                    onClick={() => setShowAttachMenu(!showAttachMenu)}
                    title="Fayl biriktirish"
                  >
                    <Paperclip2 size="20" variant="Linear" />
                  </button>
                  <input
                    ref={composerFileInputRef}
                    type="file"
                    multiple
                    style={{ display: "none" }}
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      if (files.length > 0) {
                        queueComposerFiles(files);
                      }
                      event.currentTarget.value = "";
                    }}
                  />
                  {showAttachMenu && (
                    <>
                      <div
                        className="attach-menu-backdrop"
                        onClick={() => setShowAttachMenu(false)}
                      />
                      <div className="attach-menu">
                        <button
                          onClick={() => {
                            composerFileInputRef.current?.click();
                            setShowAttachMenu(false);
                          }}
                          style={{ display: "flex", alignItems: "center", gap: 8 }}
                        >
                          <DocumentUpload size="18" variant="Linear" />
                          <span>Fayl yuborish (Cloud)</span>
                        </button>
                        {chatMode === "user" && isWails && (
                          <button
                            onClick={() => {
                              void handleStartP2PTransfer();
                              setShowAttachMenu(false);
                            }}
                            style={{ display: "flex", alignItems: "center", gap: 8 }}
                          >
                            <DirectInbox size="18" variant="Linear" />
                            <span>To'g'ridan-to'g'ri (ZeroTier P2P)</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            handleGetLocation();
                            setShowAttachMenu(false);
                          }}
                          style={{ display: "flex", alignItems: "center", gap: 8 }}
                        >
                          <Location size="18" variant="Linear" />
                          <span>Joylashuv</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>

                <div className="textarea-mention-wrapper">
                  {/* Mention dropdown */}
                  {showMentionDropdown && mentionCandidates.length > 0 && (
                    <div className="mention-dropdown">
                      {mentionCandidates.map((u, idx) => (
                        <div
                          key={u.id}
                          className={`mention-dropdown-item${idx === mentionSelectedIdx ? " selected" : ""}`}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            insertMention(u);
                          }}
                          onMouseEnter={() => setMentionSelectedIdx(idx)}
                        >
                          {u.avatarUrl ? (
                            <img
                              src={`${API_URL}${u.avatarUrl}`}
                              alt=""
                              className="mention-dropdown-avatar-img"
                            />
                          ) : (
                            <div className="mention-dropdown-avatar">
                              {u.displayName.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="mention-dropdown-info">
                            <span className="mention-dropdown-name">
                              {u.displayName}
                            </span>
                            {u.username && (
                              <small className="mention-dropdown-username">
                                @{u.username}
                              </small>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* ── TEXT FORMATTING FLOATING TOOLBAR ── */}
                  {showFormatBar && (
                    <div
                      className="formatting-bubble-toolbar"
                      onMouseDown={(e) => e.preventDefault()}
                    >
                      {showLinkPrompt ? (
                        <div className="format-link-box">
                          <input
                            type="text"
                            className="format-link-input"
                            placeholder="https://..."
                            value={linkInputUrl}
                            autoFocus
                            onChange={(e) => setLinkInputUrl(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                applyLinkFormatting(linkInputUrl);
                              } else if (e.key === "Escape") {
                                setShowLinkPrompt(false);
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="format-link-btn"
                            onClick={() => applyLinkFormatting(linkInputUrl)}
                          >
                            OK
                          </button>
                          <button
                            type="button"
                            className="format-btn"
                            style={{ fontSize: 11 }}
                            onClick={() => setShowLinkPrompt(false)}
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="format-btn"
                            title="Havola qo'shish (Ctrl+K)"
                            onClick={() => {
                              setShowLinkPrompt(true);
                              setShowFormatDropdown(false);
                            }}
                          >
                            <span style={{ fontSize: 13 }}>🔗</span>
                          </button>
                          <button
                            type="button"
                            className="format-btn bold"
                            title="Qalin / Bold (Ctrl+B)"
                            onClick={() => applyFormatting("bold")}
                          >
                            B
                          </button>
                          <button
                            type="button"
                            className="format-btn italic"
                            title="Qiya / Italic (Ctrl+I)"
                            onClick={() => applyFormatting("italic")}
                          >
                            I
                          </button>
                          <div className="format-divider" />
                          <div style={{ position: "relative" }}>
                            <button
                              type="button"
                              className="format-btn"
                              style={{ gap: 2, fontSize: 12, fontWeight: 500 }}
                              title="Boshqa formatlar"
                              onClick={() => setShowFormatDropdown((prev) => !prev)}
                            >
                              Text <span style={{ fontSize: 9 }}>▼</span>
                            </button>
                            {showFormatDropdown && (
                              <div className="format-dropdown-menu">
                                <button
                                  type="button"
                                  className="format-dropdown-item"
                                  onClick={() => applyFormatting("strike")}
                                >
                                  <span style={{ textDecoration: "line-through" }}>
                                    Chizilgan (Strike)
                                  </span>
                                  <small
                                    style={{ marginLeft: "auto", opacity: 0.6 }}
                                  >
                                    Ctrl+Shift+X
                                  </small>
                                </button>
                                <button
                                  type="button"
                                  className="format-dropdown-item"
                                  onClick={() => applyFormatting("mono")}
                                >
                                  <code style={{ fontFamily: "monospace" }}>
                                    Monospace
                                  </code>
                                  <small
                                    style={{ marginLeft: "auto", opacity: 0.6 }}
                                  >
                                    Ctrl+Shift+M
                                  </small>
                                </button>
                                <button
                                  type="button"
                                  className="format-dropdown-item"
                                  onClick={() => applyFormatting("spoiler")}
                                >
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                    <EyeSlash size={14} variant="Linear" /> Spoiler
                                  </span>
                                  <small
                                    style={{ marginLeft: "auto", opacity: 0.6 }}
                                  >
                                    Ctrl+Shift+P
                                  </small>
                                </button>
                                <button
                                  type="button"
                                  className="format-dropdown-item"
                                  onClick={() => applyFormatting("underline")}
                                >
                                  <span style={{ textDecoration: "underline" }}>
                                    Tagiga chizilgan
                                  </span>
                                  <small
                                    style={{ marginLeft: "auto", opacity: 0.6 }}
                                  >
                                    Ctrl+U
                                  </small>
                                </button>
                                <button
                                  type="button"
                                  className="format-dropdown-item"
                                  onClick={() => applyFormatting("quote")}
                                >
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                    <QuoteUp size={14} variant="Linear" /> Iqtibos (Quote)
                                  </span>
                                </button>
                                <div
                                  style={{
                                    height: 1,
                                    background: "rgba(255,255,255,0.1)",
                                    margin: "2px 0",
                                  }}
                                />
                                <button
                                  type="button"
                                  className="format-dropdown-item"
                                  style={{ color: "var(--danger, #f44336)" }}
                                  onClick={() => applyFormatting("clear")}
                                >
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                    <Trash size={14} variant="Linear" /> Tozalash
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <textarea
                    ref={textareaRef}
                    rows={1}
                    className={`${smoothCaret ? "smooth-caret" : ""}${cursorBlink ? " cursor-blink-phase" : " cursor-no-blink"}`}
                    placeholder="Write a message..."
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="none"
                    autoComplete="off"
                    value={messageText}
                    onSelect={() => {
                      const ta = textareaRef.current;
                      if (
                        ta &&
                        ta.selectionStart != null &&
                        ta.selectionEnd != null &&
                        ta.selectionStart !== ta.selectionEnd
                      ) {
                        setShowFormatBar(true);
                      } else if (!showLinkPrompt) {
                        setShowFormatBar(false);
                        setShowFormatDropdown(false);
                      }
                    }}
                    onMouseUp={() => {
                      const ta = textareaRef.current;
                      if (
                        ta &&
                        ta.selectionStart != null &&
                        ta.selectionEnd != null &&
                        ta.selectionStart !== ta.selectionEnd
                      ) {
                        setShowFormatBar(true);
                      } else if (!showLinkPrompt) {
                        setShowFormatBar(false);
                        setShowFormatDropdown(false);
                      }
                    }}
                    onChange={(event) => {
                      handleTextChange(event.target.value);
                      const ta = textareaRef.current;
                      if (!ta || ta.selectionStart === ta.selectionEnd) {
                        if (!showLinkPrompt) {
                          setShowFormatBar(false);
                          setShowFormatDropdown(false);
                        }
                      }
                    }}
                    onKeyDown={(event) => {
                      // Keyboard shortcuts for formatting
                      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
                        const key = event.key.toLowerCase();
                        const ta = textareaRef.current;
                        const hasSelection =
                          ta && ta.selectionStart !== ta.selectionEnd;
                        if (hasSelection) {
                          if (key === "b") {
                            event.preventDefault();
                            applyFormatting("bold");
                            return;
                          }
                          if (key === "i") {
                            event.preventDefault();
                            applyFormatting("italic");
                            return;
                          }
                          if (key === "u") {
                            event.preventDefault();
                            applyFormatting("underline");
                            return;
                          }
                          if (key === "k") {
                            event.preventDefault();
                            setShowFormatBar(true);
                            setShowLinkPrompt(true);
                            return;
                          }
                          if (event.shiftKey && (key === "x" || key === "s")) {
                            event.preventDefault();
                            applyFormatting("strike");
                            return;
                          }
                          if (event.shiftKey && key === "m") {
                            event.preventDefault();
                            applyFormatting("mono");
                            return;
                          }
                          if (event.shiftKey && key === "p") {
                            event.preventDefault();
                            applyFormatting("spoiler");
                            return;
                          }
                        }
                      }

                      if (
                        event.key === "Escape" &&
                        (showFormatBar || showFormatDropdown || showLinkPrompt)
                      ) {
                        setShowFormatBar(false);
                        setShowFormatDropdown(false);
                        setShowLinkPrompt(false);
                        return;
                      }

                      if (showMentionDropdown && mentionCandidates.length > 0) {
                        if (event.key === "ArrowDown") {
                          event.preventDefault();
                          setMentionSelectedIdx(
                            (prev) => (prev + 1) % mentionCandidates.length,
                          );
                          return;
                        }
                        if (event.key === "ArrowUp") {
                          event.preventDefault();
                          setMentionSelectedIdx(
                            (prev) =>
                              (prev - 1 + mentionCandidates.length) %
                              mentionCandidates.length,
                          );
                          return;
                        }
                        if (event.key === "Tab" || event.key === "Enter") {
                          event.preventDefault();
                          insertMention(mentionCandidates[mentionSelectedIdx]);
                          return;
                        }
                      }
                      if (event.key === "Escape") {
                        if (editingMessage) {
                          handleCancelEdit();
                          return;
                        }
                        if (replyingToMessage) {
                          setReplyingToMessage(null);
                          return;
                        }
                        if (showEmojiPicker) {
                          setShowEmojiPicker(false);
                          return;
                        }
                        if (showMentionDropdown) {
                          setShowMentionDropdown(false);
                          return;
                        }
                      }
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        if (event.repeat) return;
                        if (
                          messageType === "TEXT" &&
                          !messageText.trim() &&
                          !selectedFile &&
                          pendingAttachments.length === 0
                        ) {
                          return;
                        }
                        void sendMessage();
                      }
                    }}
                    onBlur={() => {
                      setTimeout(() => {
                        setShowMentionDropdown(false);
                        if (!showLinkPrompt) {
                          setShowFormatBar(false);
                          setShowFormatDropdown(false);
                        }
                      }, 180);
                    }}
                    onPaste={(event) => {
                      const items = event.clipboardData?.items;
                      if (!items) return;

                      const pastedImages: File[] = [];
                      for (let i = 0; i < items.length; i++) {
                        if (!items[i].type.startsWith("image/")) continue;
                        const blob = items[i].getAsFile();
                        if (!blob) continue;
                        const ext = items[i].type.split("/")[1] || "png";
                        pastedImages.push(
                          new File([blob], `clipboard_${Date.now()}_${i}.${ext}`, {
                            type: items[i].type,
                          }),
                        );
                      }

                      if (pastedImages.length > 0) {
                        event.preventDefault();
                        queueComposerFiles(pastedImages);
                      }
                    }}
                  />
                  {messageText.length > 0 && (
                    <span className="composer-char-counter" aria-hidden="true">
                      {messageText.length}
                    </span>
                  )}
                  <button
                    type="button"
                    className={`composer-emoji-btn${showEmojiPicker ? " active" : ""}`}
                    onClick={() => setShowEmojiPicker((prev) => !prev)}
                    title="Emojilar"
                  >
                    <EmojiNormal size="20" variant="Linear" />
                  </button>
                  {showEmojiPicker && (
                    <EmojiPicker
                      onSelect={handleSelectEmoji}
                      onClose={() => setShowEmojiPicker(false)}
                    />
                  )}
                </div>

                {messageText.trim() || messageType !== "TEXT" ? (
                  <button
                    className="send-btn-round"
                    onClick={() => void sendMessage()}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      const rect = e.currentTarget.getBoundingClientRect();
                      setSendMenuPos({
                        x: Math.max(10, rect.right - 220),
                        y: Math.max(10, rect.top - 95),
                      });
                      setShowSendMenu(true);
                    }}
                    disabled={isSending}
                    title="Xabar yuborish (O'ng tugma: Timer / Rejalashtirish yoki Ovozsiz)"
                  >
                    {isSending ? (
                      uploadProgress > 0 ? (
                        `${uploadProgress}%`
                      ) : (
                        <Clock size="18" variant="Linear" />
                      )
                    ) : (
                      <Send2 size="18" variant="Bold" />
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="mic-btn"
                    onMouseDown={handleMicMouseDown}
                    onTouchStart={handleMicMouseDown}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        void startVoiceRecording();
                      }
                    }}
                    title="Ovozli xabar: ushlab turing yoki bosing (toggle)"
                  >
                    <Microphone2 size="19" variant="Bold" />
                  </button>
                )}
              </>
            )}
          </div>

          {/* ── SEND CONTEXT MENU (Right Click on Send Button) ── */}
          {showSendMenu && (
            <div
              className="send-context-menu"
              style={{
                left: sendMenuPos.x,
                top: sendMenuPos.y,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="send-context-menu-item"
                onClick={() => {
                  setShowSendMenu(false);
                  setShowScheduleModal(true);
                }}
              >
                <span style={{ fontSize: 16 }}>⏱️</span>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <strong style={{ fontSize: 13 }}>Timer / Delay yuborish</strong>
                  <span style={{ fontSize: 11, opacity: 0.7 }}>
                    Belgilangan vaqtda jo'natish
                  </span>
                </div>
              </button>
              <button
                type="button"
                className="send-context-menu-item"
                onClick={() => {
                  setShowSendMenu(false);
                  void sendMessage({ silent: true });
                  toast("Ovozsiz yuborildi");
                }}
              >
                <VolumeCross size={18} variant="Linear" />
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <strong style={{ fontSize: 13 }}>Ovozsiz yuborish</strong>
                  <span style={{ fontSize: 11, opacity: 0.7 }}>
                    Bildirishnoma ovozisiz boradi
                  </span>
                </div>
              </button>
            </div>
          )}
          {token && (!networkOnline || (!isSocketConnected && hasSocketConnectedOnceRef.current)) && (
            <div
              className="composer-connection-warning"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                justifyContent: "center",
              }}
            >
              <Clock size="14" variant="Linear" />
              <span>
                {!networkOnline
                  ? "Internet aloqasi yo'q. Yozgan xabarlaringiz internet tiklanganda avtomatik yuboriladi."
                  : "Aloqa tiklanmoqda... Xabarlaringiz navbatga olindi."}
              </span>
            </div>
          )}
        </section>
      </main>
      <nav
        className={`mobile-bottom-nav${leftOpen || isMobileChatOpen ? " hidden" : ""}`}
        aria-label="Mobile Navigation"
      >
        <button
          className={`mobile-bottom-nav-btn${mobileBottomTab === "chats" ? " active" : ""}`}
          onClick={() => setMobileBottomTab("chats")}
        >
          <MessageText size="22" variant={mobileBottomTab === "chats" ? "Bold" : "Linear"} color="currentColor" />
          <span>Chats</span>
        </button>
        <button
          className={`mobile-bottom-nav-btn${mobileBottomTab === "groups" ? " active" : ""}`}
          onClick={() => setMobileBottomTab("groups")}
        >
          <People size="22" variant={mobileBottomTab === "groups" ? "Bold" : "Linear"} color="currentColor" />
          <span>Groups</span>
        </button>
        <button
          className={`mobile-bottom-nav-btn${mobileBottomTab === "settings" ? " active" : ""}`}
          onClick={() => setMobileBottomTab("settings")}
        >
          <Setting2 size="22" variant={mobileBottomTab === "settings" ? "Bold" : "Linear"} color="currentColor" />
          <span>Settings</span>
        </button>
        <button
          className={`mobile-bottom-nav-btn${mobileBottomTab === "profile" ? " active" : ""}`}
          onClick={() => setMobileBottomTab("profile")}
        >
          <User size="22" variant={mobileBottomTab === "profile" ? "Bold" : "Linear"} color="currentColor" />
          <span>Profile</span>
        </button>
      </nav>

      {/* ── CONTEXT MENU ── */}
      <ChatContextMenu
        contextMenu={contextMenu}
        onClose={() => setContextMenu(null)}
        pinnedChats={pinnedChats}
        archivedChats={archivedChats}
        onTogglePin={togglePin}
        onToggleArchive={toggleArchive}
        onClearHistory={async (chatId) => {
          try {
            await api.delete(`/messages/clear/${chatId}`);
            if (activeUser?.id === chatId) {
              setMessages([]);
            }
            toast.success("Chat tarixi tozalandi");
          } catch {
            toast.error("O'chirishda xatolik yuz berdi");
          }
        }}
        onRemoveChat={async (chatId, type) => {
          if (type === "group") {
            await removeGroupChat(chatId);
            return;
          }
          removeChat(chatId);
        }}
        isExpectedAutoAnswer={
          contextMenu
            ? autoAnswerConfig.selectedUserIds.includes(contextMenu.chatId)
            : false
        }
        onToggleAutoAnswerExpected={(targetUserId) => {
          const isSelected =
            autoAnswerConfig.selectedUserIds.includes(targetUserId);
          const nextUserIds = isSelected
            ? autoAnswerConfig.selectedUserIds.filter(
              (id) => id !== targetUserId,
            )
            : [...autoAnswerConfig.selectedUserIds, targetUserId];
          const nextCfg: AutoAnswerConfig = {
            ...autoAnswerConfig,
            selectedUserIds: nextUserIds,
          };
          updateAutoAnswerConfig(nextCfg);
          const targetName =
            users.find((u) => u.id === targetUserId)?.displayName ||
            "Foydalanuvchi";
          if (!isSelected) {
            toast.success(`${targetName} avto-javobgichda kutilmoqda! 🤖`);
          } else {
            toast(`${targetName} kutish ro'yxatidan olib tashlandi.`, {
              icon: "ℹ️",
            });
          }
        }}
      />

      {/* ── MESSAGE CONTEXT MENU ── */}
      <MessageContextMenu
        msgContextMenu={msgContextMenu}
        onClose={() => setMsgContextMenu(null)}
        onToggleReaction={toggleReaction}
        onReply={handleStartReply}
        onEdit={handleStartEdit}
        currentUserId={currentUser?.id}
        onForward={(messageId) => {
          setSelectedMessageIds(new Set([messageId]));
          setShowForwardModal(true);
        }}
        onDelete={(message, isGroup) => {
          const isMine = message.senderId === currentUser?.id;
          const activePartnerName =
            users.find((u) => u.id === selectedUserId)?.displayName ||
            "suhbatdosh";
          setDeleteModalState({
            isOpen: true,
            messageIds: [message.id],
            canDeleteForEveryone: isMine && !isGroup,
            recipientName: activePartnerName,
            isGroup,
          });
        }}
        copyImageToClipboard={copyImageToClipboard}
      />

      {/* ── RIGHT SIDEBAR OVERLAY ── */}
      <RightPanel
        isOpen={panelOpen}
        docked={panelDocked}
        onClose={() => setRightOpen(false)}
        chatMode={chatMode}
        activeUser={activeUser}
        activeGroup={activeGroup}
        currentUser={currentUser}
        users={users}
        brokenAvatarIds={brokenAvatarIds}
        setBrokenAvatarIds={setBrokenAvatarIds}
        setLightboxUrl={setLightboxUrl}
        setProfileViewUser={setProfileViewUser}
        canManageGroupMembers={canManageGroupMembers}
        canAssignGroupAdmins={canAssignGroupAdmins}
        myGroupRole={myGroupRole}
        setShowEditGroup={setShowEditGroup}
        setShowAddGroupMembers={setShowAddGroupMembers}
        setAddMemberIds={setAddMemberIds}
        removeGroupAvatar={removeGroupAvatar}
        handleGroupAvatarChange={handleGroupAvatarChange}
        updateGroupMemberRole={updateGroupMemberRole}
        kickGroupMember={kickGroupMember}
        onCall={() => startCall()}
        autoAnswerConfig={autoAnswerConfig}
        onToggleAutoAnswer={toggleAutoAnswerFor}
        callStatus={callStatus}
        incomingCall={incomingCall}
        acceptCall={acceptCall}
        declineCall={declineCall}
        myZeroTierNetworks={myZeroTierNetworks}
        onRefreshZeroTier={() => {
          void syncZeroTierNetworks();
          void fetchUsers();
          toast.success("ZeroTier holati yangilandi! 🔄");
        }}
      />

      {/* ── CALL OVERLAY & SCREENSHARE ── */}
      <CallOverlay
        micStreamRef={localCallStreamRef}
        callPeerId={callPeerId}
        getRemoteStream={() => {
          const s = remoteAudioRef.current?.srcObject;
          return s instanceof MediaStream ? s : null;
        }}
        micDeviceLabel={
          audioInputDevices.find((d) => d.deviceId === selectedAudioInput)?.label ||
          audioInputDevices.find((d) => d.deviceId === "default")?.label ||
          "Standart mikrofon"
        }
        callStatus={callStatus}
        callMinimized={callMinimized}
        setCallMinimized={setCallMinimized}
        isMobileViewport={isMobileViewport}
        sidebarWidth={sidebarWidth}
        rightPanelOpen={panelOpen}
        callStats={callStats}
        isSocketConnected={isSocketConnected}
        networkOnline={networkOnline}
        callGroupId={callGroupIdRef.current}
        groupCallParticipants={groupCallParticipants}
        callMicMuted={callMicMuted}
        toggleCallMicMute={toggleCallMicMute}
        stopCall={stopCall}
        forceReconnect={forceReconnectCall}
        callEvents={callEvents}
        currentUser={currentUser}
        users={users}
        micVolume={micVolume}
        setMicVolume={setMicVolume}
        participantVolumes={participantVolumes}
        setParticipantVolumes={setParticipantVolumes}
        participantLatencyMs={participantLatencyMs}
        brokenAvatarIds={brokenAvatarIds}
        setBrokenAvatarIds={setBrokenAvatarIds}
        micGainNodeRef={micGainNodeRef}
        groupAudioNodesRef={groupAudioNodesRef}
        groupAudioContextRef={groupAudioContextRef}
        remoteVideoRef={remoteVideoRef}
        localVideoRef={localVideoRef}
        localScreenStreamRef={localScreenStreamRef}
        isScreenSharing={isScreenSharing}
        isRemoteScreenSharing={isRemoteScreenSharing}
        toggleScreenShare={toggleScreenShare}
        screenFullscreen={screenFullscreen}
        setScreenFullscreen={setScreenFullscreen}
        localScreenFullscreen={localScreenFullscreen}
        setLocalScreenFullscreen={setLocalScreenFullscreen}
        isRecordingCall={isRecordingCall}
        callRecordDurationSec={callRecordDurationSec}
        toggleCallRecording={toggleCallRecording}
        captionsEnabled={captionsEnabled}
        setCaptionsEnabled={setCaptionsEnabled}
        captionLang={captionLang}
        setCaptionLang={setCaptionLang}
        activeCaptions={activeCaptions}
      />

      <audio ref={remoteAudioRef} autoPlay />


      <MediaViewerHost />

      {lightboxUrl && (
        <div className="lightbox-overlay" onClick={() => setLightboxUrl(null)}>
          <img
            src={lightboxUrl}
            alt="Preview"
            className="lightbox-image"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            className="lightbox-copy"
            onClick={(e) => {
              e.stopPropagation();
              copyImageToClipboard(lightboxUrl);
            }}
            title="Copy Image"
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}
          >
            <Copy size={18} variant="Linear" />
          </button>
          <button
            className="lightbox-close"
            onClick={() => setLightboxUrl(null)}
            title="Close"
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}
          >
            <CloseCircle size={22} variant="Linear" />
          </button>
        </div>
      )}

      {/* ── CREATE GROUP DIALOG ── */}
      <CreateGroupModal
        isOpen={showCreateGroup}
        onClose={() => setShowCreateGroup(false)}
        newGroupName={newGroupName}
        setNewGroupName={setNewGroupName}
        users={users}
        newGroupMembers={newGroupMembers}
        setNewGroupMembers={setNewGroupMembers}
        onCreateGroup={createGroup}
      />

      <EditGroupModal
        isOpen={showEditGroup && Boolean(activeGroup)}
        onClose={() => setShowEditGroup(false)}
        editGroupName={editGroupName}
        setEditGroupName={setEditGroupName}
        onSaveGroupName={saveGroupName}
      />

      <AddMembersModal
        isOpen={showAddGroupMembers && Boolean(activeGroup)}
        onClose={() => setShowAddGroupMembers(false)}
        activeGroup={activeGroup}
        users={users}
        addMemberIds={addMemberIds}
        setAddMemberIds={setAddMemberIds}
        brokenAvatarIds={brokenAvatarIds}
        setBrokenAvatarIds={setBrokenAvatarIds}
        onAddMembers={addMembersToGroup}
      />

      {/* ── AUTO-UPDATE DIALOG ── */}
      {updateAvailable && !isSilentUpdatingRef.current && (
        <UpdateModal
          updateAvailable={updateAvailable}
          onClose={() => setUpdateAvailable(null)}
          onInstall={handleUpdateInstall}
          isUpdating={isUpdating}
          updateActionLabel={updateActionLabel}
          updateProgress={updateProgress}
          updateSpeedLabel={updateSpeedLabel}
        />
      )}

      {/* ── TELEGRAM STYLE DELETE CONFIRM MODAL ── */}
      <DeleteConfirmModal
        isOpen={Boolean(deleteModalState?.isOpen)}
        onClose={() => setDeleteModalState(null)}
        onConfirm={handleConfirmDelete}
        canDeleteForEveryone={Boolean(deleteModalState?.canDeleteForEveryone)}
        recipientName={deleteModalState?.recipientName}
        messageCount={deleteModalState?.messageIds.length || 1}
      />

      {/* ── DEVELOPER INSPECTOR & PROMPT BRIDGE (Ctrl+Shift+D) ── */}
      <DevBridge />
    </div>
  );
}

function disconnectSocket(socketRef: MutableRefObject<Socket | null>) {
  socketRef.current?.removeAllListeners();
  socketRef.current?.disconnect();
  socketRef.current = null;
}

// Clean up active call silently (no toast) when app is closing
function silentCallCleanup(
  peerConnectionRef: MutableRefObject<RTCPeerConnection | null>,
  localCallStreamRef: MutableRefObject<MediaStream | null>,
  localScreenStreamRef: MutableRefObject<MediaStream | null>,
) {
  peerConnectionRef.current?.close();
  peerConnectionRef.current = null;
  localCallStreamRef.current?.getTracks().forEach((t) => t.stop());
  localCallStreamRef.current = null;
  localScreenStreamRef.current?.getTracks().forEach((t) => t.stop());
  localScreenStreamRef.current = null;
}

export default App;

