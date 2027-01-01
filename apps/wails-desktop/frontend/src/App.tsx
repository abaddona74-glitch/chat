import { useForceReconnect } from "./hooks/useForceReconnect";
import { useIceRouteLog } from "./hooks/useIceRouteLog";
import { useNetworkWatch } from "./hooks/useNetworkWatch";
import { useP2PTransferEvents } from "./hooks/useP2PTransferEvents";
import { useActivityStatus } from "./hooks/useActivityStatus";
import { useMobilePush } from "./hooks/useMobilePush";
import { useWailsCallNotifications } from "./hooks/useWailsCallNotifications";
import { useOpenChat } from "./hooks/useOpenChat";
import { useCallMicMute } from "./hooks/useCallMicMute";
import { useMobileCallActions } from "./hooks/useMobileCallActions";
import { useMobileGoogleReturn } from "./hooks/useMobileGoogleReturn";
import { useIceProbe } from "./hooks/useIceProbe";
import { useCallStats } from "./hooks/useCallStats";
import { ComposerInput } from "./components/composer/ComposerInput";
import { ConnectionWarning } from "./components/composer/ConnectionWarning";
import { ImageLightbox } from "./components/media/ImageLightbox";
import { BotAlert, ReplyKeyboard } from "./components/chat/BotButtons";
import { BotIntro, BotStartBar } from "./components/chat/BotParts";
import { MutedBar } from "./components/chat/MutedBar";
import { setBlocked } from "./lib/blocks";
import { upgradeToken } from "./lib/sessions";
import { EditBar } from "./components/composer/EditBar";
import { ReplyBar } from "./components/composer/ReplyBar";
import { SendMenu } from "./components/composer/SendMenu";
import { FileAttachments } from "./components/composer/FileAttachments";
import { CallActions } from "./components/call/CallActions";
import { MobileBottomNav } from "./components/navigation/MobileBottomNav";
import { ChatListPanel } from "./components/navigation/ChatListPanel";
import { useDrafts } from "./hooks/useDrafts";
import { useLastMessages } from "./hooks/useLastMessages";
import { ConfirmDialog } from "./components/modals/ConfirmDialog";
import { useChatRemoval } from "./hooks/useChatRemoval";
import { useMessageDeletion } from "./hooks/useMessageDeletion";
import { useAcceptCall } from "./hooks/useAcceptCall";
import { useStartCall } from "./hooks/useStartCall";
import { useMobileCallLink } from "./hooks/useMobileCallLink";
import { useScheduledMessage } from "./hooks/useScheduledMessage";
import { useBotChat } from "./hooks/useBotChat";
import { useGameInvites } from "./hooks/useGameInvites";
import { useReminderCall } from "./hooks/useReminderCall";
import { useSendMessage } from "./hooks/useSendMessage";
import { useVoiceMessageSender } from "./hooks/useVoiceMessageSender";
import { useOutbox } from "./hooks/useOutbox";
import { useComposerInput } from "./hooks/useComposerInput";
import { useGroupSocketHandlers } from "./hooks/useGroupSocketHandlers";
import { useChatSocketHandlers } from "./hooks/useChatSocketHandlers";
import { useCallSocketHandlers } from "./hooks/useCallSocketHandlers";
import { usePeerConnection } from "./hooks/usePeerConnection";
import { useCallMicStream } from "./hooks/useCallMicStream";
import { useIncomingNotifications, type MessageToShow } from "./hooks/useIncomingNotifications";
import { useChatData } from "./hooks/useChatData";
import { useReadReceipts } from "./hooks/useReadReceipts";
import { useVoiceActivity } from "./hooks/useVoiceActivity";
import { useAutoAnswer } from "./hooks/useAutoAnswer";
import { useReactions } from "./hooks/useReactions";
import { useChatScroll } from "./hooks/useChatScroll";
import { useMessageSearch } from "./hooks/useMessageSearch";
import { EmptyChat, NoChatOpen } from "./components/chat/ChatPlaceholder";
import { useReplyAndEdit } from "./hooks/useReplyAndEdit";
import { useSidebarWidth } from "./hooks/useSidebarWidth";
import { useStartupSettings } from "./hooks/useStartupSettings";
import { useAppUpdate } from "./hooks/useAppUpdate";
import { useKeepComposerFocus } from "./hooks/useKeepComposerFocus";
import { useGroupPeers } from "./hooks/useGroupPeers";
import { useAttachments } from "./hooks/useAttachments";
import { useLocationPicker } from "./hooks/useLocationPicker";
import { useVoiceRecorder } from "./hooks/useVoiceRecorder";
import { useNoiseFilter } from "./hooks/useNoiseFilter";
import { useScreenShare } from "./hooks/useScreenShare";
import { useRemoteControl } from "./hooks/useRemoteControl";
import { useGroupAdmin } from "./hooks/useGroupAdmin";
import { useChatOrganizer } from "./hooks/useChatOrganizer";
import { useMobileNotifications } from "./hooks/useMobileNotifications";
import { useGoogleLogin } from "./hooks/useGoogleLogin";
import { useCallCaptions } from "./hooks/useCallCaptions";
import { useCallRecording } from "./hooks/useCallRecording";
import { FloatingDate } from "./components/chat/FloatingDate";
import { FileDropPanel } from "./components/chat/FileDropPanel";
import { useMentions } from "./hooks/useMentions";
import { useLoopbackCallTest } from "./hooks/useLoopbackCallTest";
import { useP2PTransfers } from "./hooks/useP2PTransfers";
import { useTextFormatting } from "./hooks/useTextFormatting";
import { useAudioDevices } from "./hooks/useAudioDevices";
import type { CallStatus, ChatMode, PendingAttachment, MobileBottomTab } from "./types";
import { AttachMenu } from "./components/composer/AttachMenu";
import { VoiceRecorderBar } from "./components/composer/VoiceRecorderBar";
import { P2PTransferCard } from "./components/composer/P2PTransferCard";
import { ScheduledBanner } from "./components/composer/ScheduledBanner";
import { SelectionBar } from "./components/chat/SelectionBar";
import { ChatHeaderInfo } from "./components/chat/ChatHeaderInfo";
import { AudioSettingsPanel } from "./components/call/AudioSettingsPanel";
import {
  MutableRefObject,
  useCallback,
  useEffect, useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import {
  Send2,
  Microphone2,
  Clock,
  ArrowLeft,
  ArrowDown2,
  Bookmark2,
  HambergerMenu,
  Keyboard,
} from "iconsax-react";
import { api, API_URL, persistToken, readPersistedToken } from "./lib/api";
import { listenToClicks, playSound, startLoop, stopLoop } from "./lib/sounds";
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
  FoundMessage,
  FriendRequestItem,
} from "./types";
import { AutoAnswerModal } from "./components/modals/AutoAnswerModal";
// @ts-ignore
import {
  HideCallNotif, CheckForUpdate, GetAppVersionInfo, RestoreNormalWindow, EventsOn,
  EventsOff, ConsumePendingNotificationTarget, OpenSteamGame,
  GetZeroTierNetworks, SaveMonitorAuth,
  ClearMonitorAuth,
  isWailsRuntime,
  isNativeMobileRuntime
} from "./platform/bridge";
import { DeleteConfirmModal } from "./components/DeleteConfirmModal";
import { MessageList } from "./components/chat/MessageList";
import { UserProfileModal } from "./components/UserProfileModal";
import { AppLockScreen } from "./components/AppLockScreen";
import { UpdateModal } from "./components/UpdateModal";
import { CreateGroupModal } from "./components/modals/CreateGroupModal";
import { EditGroupModal } from "./components/modals/EditGroupModal";
import { AddMembersModal } from "./components/modals/AddMembersModal";
import { MyProfileModal } from "./components/modals/MyProfileModal";
import { ForwardModal } from "./components/modals/ForwardModal";
import { GameInviteDialog } from "./components/modals/GameInviteDialog";
import { GameInviteBanner } from "./components/chat/GameInviteBanner";
import { ScheduleModal } from "./components/modals/ScheduleModal";
import { RemindersDialog } from "./components/modals/RemindersDialog";
import { AddFriendModal } from "./components/modals/AddFriendModal";
import { AddTelegramDialog } from "./components/modals/AddTelegramDialog";
import { CallLinkDialog } from "./components/modals/CallLinkDialog";
import { AuthScreen } from "./components/auth/AuthScreen";
import { CallOverlay } from "./components/call/CallOverlay";
import { IncomingCallBanner } from "./components/call/IncomingCallBanner";
import { ReminderCallCard } from "./components/call/ReminderCallCard";
import { SettingsModal } from "./components/settings/SettingsModal";
import { DevBridge } from "./components/dev/DevBridge";
import { groupAlbums } from "./utils/albums";
import { isImageFile, isSticker } from "./utils/messageUtils";
import { RightPanel } from "./components/chat/RightPanel";
import { BurgerMenu } from "./components/navigation/BurgerMenu";
import {
  ChatContextMenu,
  MessageContextMenu,
} from "./components/chat/ContextMenus";
import {
  normalizeFileUrl,
  getInitialLetter,
  hasUsableAvatar, normalizeVolumeLevel,
  toMediaElementVolume, formatLastSeen,
  avatarTint, mutedUntilLabel,
  readAxiosMessage,
} from "./utils/formatters";
import {
  GlobalMusicController
} from "./components/media/MusicMessagePlayer";
import { MediaViewerHost } from "./components/media/MediaViewer";
import { useThemeSettings } from "./hooks/useThemeSettings";
import { useAppLock } from "./hooks/useAppLock";
import { useChatBackground } from "./hooks/useChatBackground";
import { probeAllIceServers } from "./lib/webrtc";
import { useIceServers } from "./hooks/useIceServers";
import {
  ACTIVE_CALL_RESUME_WINDOW_MS,
  clearActiveCallState,
  loadActiveCallState,
  saveActiveCallState,
} from "./lib/callState";
import { loadMicFilters, saveMicFilters } from "./lib/micFilters";
import type { MicFilters } from "./lib/micFilters";
import type {
  IncomingCallPayload
} from "./lib/callEvents";
import { readNotificationTarget } from "./lib/notificationTarget";
import { PASSCODE_MAX_LENGTH, sanitizeUnlockInput } from "./lib/passcode";
import { MOBILE_PUSH_TOKEN_KEY } from "./lib/mobileNotificationIds";
import { copyImageToClipboard } from "./utils/clipboard";








function App() {
  const [token, setToken] = useState<string | null>(() => readPersistedToken());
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
  const [chatMode, setChatMode] = useState<ChatMode>("user");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const { drafts, messageText, setMessageText, startEditText, endEditText, forgetDrafts } = useDrafts(
    currentUser?.id,
    chatMode === "group" ? selectedGroupId : selectedUserId,
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [typingFromUserId, setTypingFromUserId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [networkOnline, setNetworkOnline] = useState(() => navigator.onLine);
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const hasSocketConnectedOnceRef = useRef(false);

  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpenState] = useState(false);

  // ── SCHEDULED / DELAY SEND & CONTEXT MENU ──
  const [showSendMenu, setShowSendMenu] = useState(false);
  const [sendMenuPos, setSendMenuPos] = useState({ x: 0, y: 0 });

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
    lockPasscodeInputRef,
    handleUnlock,
  } = useAppLock();

  // ── SETTINGS / NIGHT MODE ──
  const [showSettings, setShowSettings] = useState(false);
  /** Where the settings open: a section, the new passcode window or the new bot form. */
  const [settingsStart, setSettingsStart] = useState<"general" | "passcode" | "newBot">("general");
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
    applyThemePalette,
    saveCurrentThemeProfileLocally,
    exportThemeProfilesToFile,
    importThemeProfilesFromFile,
    shareCurrentThemeProfile,
  } = useThemeSettings({ token, currentUser, showSettings });
  const [brokenAvatarIds, setBrokenAvatarIds] = useState<Record<string, true>>(
    {},
  );
  const { chatBackgroundImage, setChatBackgroundImage } = useChatBackground();

  // ── CURSOR SETTINGS ──
  const [smoothCaret, setSmoothCaret] = useState(
    () => localStorage.getItem("smooth_caret") !== "false",
  );
  const [cursorBlink, setCursorBlink] = useState(
    () => localStorage.getItem("cursor_blink") !== "false",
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
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [mentionCounts, setMentionCounts] = useState<Record<string, number>>(
    {},
  );
  const [showMyProfile, setShowMyProfile] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composerFileInputRef = useRef<HTMLInputElement>(null);
  const pendingAttachmentsRef = useRef<PendingAttachment[]>([]);

  // ── USER PROFILE VIEW (popup for any user) ──
  const [profileViewUser, setProfileViewUser] = useState<PublicUser | null>(
    null,
  );
  const [myZeroTierNetworks, setMyZeroTierNetworks] = useState<ZeroTierNetwork[]>([]);
  const sendVoiceBlobRef = useRef<((blob: Blob, duration: number) => Promise<void>) | null>(null);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [messageToShow, setMessageToShow] = useState<MessageToShow | null>(null);

  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<Set<string>>(
    new Set(),
  );
  const [showForwardModal, setShowForwardModal] = useState(false);

  const scrollToMessage = (msgId?: string | null) => {
    if (msgId) void showMessageRef.current(msgId);
  };

  const {
    replyingToMessage,
    setReplyingToMessage,
    editingMessage,
    setEditingMessage,
    handleStartReply,
    handleStartEdit,
    handleCancelEdit,
  } = useReplyAndEdit({
    currentUser,
    users,
    textareaRef,
    startEditText,
    endEditText,
  });

  const [callStatus, setCallStatus] = useState<CallStatus>("idle");
  const [callPeerId, setCallPeerId] = useState<string | null>(null);
  const [isRemoteScreenSharing, setIsRemoteScreenSharing] = useState(false);
  const [screenFullscreen, setScreenFullscreen] = useState(false);
  const [localScreenFullscreen, setLocalScreenFullscreen] = useState(false);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callMicMuted, setCallMicMuted] = useState(false);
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
  const [micFilters, setMicFilters] = useState<MicFilters>(loadMicFilters);
  const micFiltersRef = useRef(micFilters);
  micFiltersRef.current = micFilters;
  // Every running mic chain (call, mic test, voice message) follows the switches live.
  const micChainUpdatersRef = useRef(new Set<() => void>());
  useEffect(() => {
    micChainUpdatersRef.current.forEach((update) => update());
  }, [noiseReduction, micFilters]);
  const [micVolume, setMicVolume] = useState<number>(() =>
    normalizeVolumeLevel(parseFloat(localStorage.getItem("mic_volume") ?? "1")),
  );
  const [speakerVolume, setSpeakerVolume] = useState<number>(() =>
    normalizeVolumeLevel(
      parseFloat(localStorage.getItem("speaker_volume") ?? "1"),
    ),
  );
  const [isMicTesting, setIsMicTesting] = useState(false);

  // ── GROUP STATE ──
  const chatModeRef = useRef(chatMode);
  chatModeRef.current = chatMode;
  const [mobileBottomTab, setMobileBottomTab] =
    useState<MobileBottomTab>("chats");
  const [isMobileChatOpen, setIsMobileChatOpen] = useState(false);
  const isMobileChatOpenRef = useRef(isMobileChatOpen);
  isMobileChatOpenRef.current = isMobileChatOpen;
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 768 : false,
  );
  const [groups, setGroups] = useState<Group[]>([]);

  useEffect(() => {
    setShowEmojiPicker(false);
    setReplyingToMessage(null);
    setEditingMessage(null);
  }, [selectedUserId, selectedGroupId, chatMode]);
  const [groupMessages, setGroupMessages] = useState<GroupMessage[]>([]);
  // Photos of the open chat, for the arrows in the lightbox.
  const chatImages = useMemo(
    () =>
      (chatMode === "group" ? groupMessages : messages).flatMap((m) =>
        m.type === "FILE" && isImageFile(m) && !isSticker(m) ? [normalizeFileUrl(m.fileUrl) ?? ""] : [],
      ),
    [chatMode, groupMessages, messages],
  );
  /** The album of the photo whose menu is open. */
  const menuAlbumIds = useMemo(() => {
    if (!msgContextMenu) return undefined;
    const { message, isGroup } = msgContextMenu;
    const album = groupAlbums<Message | GroupMessage>(isGroup ? groupMessages : messages).find(
      (row) => row.some((m) => m.id === message.id),
    );
    return album && album.length > 1 ? album.map((m) => m.id) : undefined;
  }, [msgContextMenu, groupMessages, messages]);
  const [isLoadingGroupMessages, setIsLoadingGroupMessages] = useState(false);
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
  const [appVersion, setAppVersion] = useState("...");
  const appVersionRef = useRef("...");

  const {
    sidebarWidth,
    handleSidebarMouseDown,
  } = useSidebarWidth();
  useEffect(() => {
    // 300px panel + 4px handle, leaving at least 420px for the chat.
    const check = () =>
      setCanDockPanel(window.innerWidth > 768 && window.innerWidth - sidebarWidth - 304 >= 420);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [sidebarWidth]);

  const socketRef = useRef<Socket | null>(null);
  const selectedUserIdRef = useRef("");
  const currentUserIdRef = useRef("");
  const selectedGroupIdRef = useRef("");
  const messagesRef = useRef<Message[]>([]);
  const groupMessagesRef = useRef<GroupMessage[]>([]);
  const usersRef = useRef<PublicUser[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const showMessageRef = useRef<(messageId: string) => Promise<void>>(async () => { });
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const callAnswerTimeoutRef = useRef<number | null>(null);
  const localCallStreamRef = useRef<MediaStream | null>(null);
  const localScreenStreamRef = useRef<MediaStream | null>(null);
  const remoteScreenStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteScreenAudioRef = useRef<HTMLAudioElement | null>(null);
  const callPeerIdRef = useRef<string | null>(null);
  const callGroupIdRef = useRef<string | null>(null);

  const {
    changeScreenRate,
    readScreenFps,
    toggleScreenShare,
    isScreenSharing,
    setIsScreenSharing,
    screenRate,
    isScreenSharingInFlightRef,
  } = useScreenShare({
    peerConnectionRef,
    localScreenStreamRef,
    localVideoRef,
    setLocalScreenFullscreen,
    socketRef,
    callPeerIdRef,
    callGroupIdRef,
    peerPlaysScreenAudio: () => remoteControl.peerPlaysScreenAudio(),
  });

  const getCallPeerName = () =>
    usersRef.current.find((u) => u.id === callPeerIdRef.current)?.displayName ?? "Suhbatdosh";
  const remoteControl = useRemoteControl({
    callStatus,
    isScreenSharing,
    localScreenStreamRef,
    getPeerName: getCallPeerName,
    openRemoteScreen: () => setScreenFullscreen(true),
    notifyAsk: (title, body) => {
      const userId = callPeerIdRef.current;
      void notifyIncoming(title, body, userId ? { chatMode: "user", userId } : undefined);
    },
  });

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

  useEffect(() => {
    if (!isRemoteScreenSharing && remoteScreenAudioRef.current) remoteScreenAudioRef.current.srcObject = null;
  }, [isRemoteScreenSharing]);

  const micGainNodeRef = useRef<GainNode | null>(null);
  const micAudioContextRef = useRef<AudioContext | null>(null);
  const micTestStreamRef = useRef<MediaStream | null>(null);
  const micTestAudioCtxRef = useRef<AudioContext | null>(null);
  const callStatusRef = useRef<CallStatus>("idle");
  const callMicMutedRef = useRef(false);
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
  const startCallRef = useRef<
    ((overridePeerId?: string, isUpdateResume?: boolean) => Promise<void>) | null
  >(null);
  const forceReconnectCallRef = useRef<(() => Promise<void>) | null>(null);
  const stopCallRef = useRef<
    ((keepRemoteState?: boolean, keepPersistentState?: boolean) => void) | null
  >(null);
  const autoResumeAttemptedRef = useRef<boolean>(false);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const triggerDirectIceRestartRef = useRef<(() => Promise<void>) | null>(null);
  const iceRestartNeededRef = useRef<boolean>(false);
  const lastIceRestartTsRef = useRef<number>(0);
  const remoteIceCandidatesBufferRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteDescriptionSetRef = useRef<boolean>(false);
  const flushOutboxQueueRef = useRef<(() => Promise<void>) | null>(null);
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
  const autoUpdateTriggeredVersionRef = useRef<string | null>(null);
  const scrollHideTimerRef = useRef<number | null>(null);

  selectedUserIdRef.current = selectedUserId;
  currentUserIdRef.current = currentUser?.id ?? "";
  callMicMutedRef.current = callMicMuted;
  selectedGroupIdRef.current = selectedGroupId;
  messagesRef.current = messages;
  groupMessagesRef.current = groupMessages;
  usersRef.current = users;
  callStatusRef.current = callStatus;
  callPeerIdRef.current = callPeerId;

  const {
    audioInputDevices,
    audioOutputDevices,
    selectedAudioInput,
    setSelectedAudioInput,
    selectedAudioOutput,
    setSelectedAudioOutput,
    enumerateAudioDevices,
  } = useAudioDevices();

  // Apply output device to <audio> elements
  useEffect(() => {
    const screenAudio = remoteScreenAudioRef.current;
    if (screenAudio && selectedAudioOutput && typeof (screenAudio as any).setSinkId === "function") {
      (screenAudio as any).setSinkId(selectedAudioOutput).catch(() => { });
    }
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
    if (remoteScreenAudioRef.current) remoteScreenAudioRef.current.volume = nextVolume;
    const testAudio = document.getElementById("mic-test-audio") as HTMLAudioElement | null;
    if (testAudio) testAudio.volume = nextVolume;
    groupParticipantAudiosRef.current.forEach((participantAudio, uid) => {
      const userVol = (participantVolumes[uid] ?? 100) / 100;
      participantAudio.volume = Math.max(0, Math.min(1, userVol * nextVolume));
    });
  }, [speakerVolume, participantVolumes]);

  // Play call sounds based on status
  useEffect(() => {
    if (callStatus === "ringing") startLoop("incoming");
    else if (callStatus === "calling") startLoop("outgoing");
    else if (callStatus === "in-call") playSound("connect");
    return stopLoop;
  }, [callStatus]);

  useEffect(() => listenToClicks(), []);

  const {
    iceProbeResults,
    setIceProbeResults,
  } = useIceProbe();
  useIceServers(token);

  const activeUser = useMemo(
    () => (users ?? []).find((item) => item.id === selectedUserId) ?? null,
    [users, selectedUserId],
  );

  /** Everyone who can take a call. */
  const people = useMemo(() => users.filter((u) => !u.isBot && !u.isTelegram), [users]);
  /** Everyone who can be in a group. */
  const groupCandidates = useMemo(() => users.filter((u) => !u.isTelegram), [users]);
  const telegramUser = chatMode === "user" && activeUser?.isTelegram ? activeUser : null;
  const botToStart =
    chatMode === "user" && activeUser?.isBot && !activeUser.botActive ? activeUser : null;
  const blockedUser = chatMode === "user" && activeUser?.isBlocked ? activeUser : null;
  const [userToBlock, setUserToBlock] = useState<PublicUser | null>(null);
  const closeBlocking = useCallback(() => setUserToBlock(null), []);
  const canBlock = (user?: PublicUser | null) => Boolean(user && !user.isBot && !user.isTelegram && user.id !== currentUser?.id);
  const changeBlock = async (user: PublicUser, isBlocked: boolean) => {
    try {
      await setBlocked(user.id, isBlocked);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, isBlocked } : u)));
      if (isBlocked && callPeerId === user.id) {
        socketRef.current?.emit("call:end", { recipientId: user.id });
        stopCall();
      }
      toast.success(`${user.displayName} ${isBlocked ? "bloklandi" : "blokdan chiqarildi"}`);
    } catch (error) {
      toast.error(readAxiosMessage(error, isBlocked ? "Bloklab bo'lmadi" : "Blokdan chiqarib bo'lmadi"));
    }
  };
  /** Blocking is asked about first, unblocking is not. */
  const toggleBlock = (user: PublicUser) => (user.isBlocked ? void changeBlock(user, false) : setUserToBlock(user));
  const setBotActive = (botId: string, botActive: boolean) =>
    setUsers((prev) => prev.map((u) => (u.id === botId ? { ...u, botActive } : u)));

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

  const myMutedUntil =
    chatMode === "group"
      ? activeGroup?.members?.find((member) => member.userId === currentUser?.id)?.mutedUntil
      : null;

  const canManageGroupMembers =
    myGroupRole === "OWNER" || myGroupRole === "ADMIN";
  const canAssignGroupAdmins = myGroupRole === "OWNER";

  const isWails = isWailsRuntime;
  const updateActionLabel = isNativeMobileRuntime ? "Yangilashni o'rnatish" : "Yangilash";

  useKeepComposerFocus(textareaRef);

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

  // ── USER ACTIVITY TRACKING FOR IDLE / TRAY / SMART READ RECEIPTS ──
  const lastUserActivityRef = useRef(Date.now());

  const {
    applyRNNoiseFilter,
  } = useNoiseFilter({
    noiseReduction,
    micFilters,
    onStrongUnavailable: () => {
      const next = { ...micFiltersRef.current, strong: false };
      setMicFilters(next);
      saveMicFilters(next);
    },
    micVolume,
    micGainNodeRef,
    noiseReductionRef,
    micFiltersRef,
    micChainUpdatersRef,
  });

  const {
    isRecordingVoice,
    recordingDurationSec,
    voiceBlob,
    setVoiceBlob,
    voiceDurationSec,
    setVoiceDurationSec,
    recordingWaveform,
    isRecordingVoiceRef,
    startVoiceRecording,
    stopVoiceRecording,
    cancelVoiceRecording,
    handleMicMouseDown,
  } = useVoiceRecorder({
    noiseReductionRef,
    micFiltersRef,
    selectedAudioInput,
    applyRNNoiseFilter,
    sendVoiceBlobRef,
    setMessageType,
  });

  const {
    handleGetLocation,
    locationLat,
    setLocationLat,
    locationLng,
    setLocationLng,
    locationAccuracy,
    setLocationAccuracy,
  } = useLocationPicker({
    setMessageType,
  });

  const {
    pendingAttachments,
    queueComposerFiles: queueFiles,
    removePendingAttachment,
    clearPendingAttachments,
    uploadFile,
    uploadFiles,
  } = useAttachments({
    setSelectedFile,
    setVoiceBlob,
    setVoiceDurationSec,
    setLocationLat,
    setLocationLng,
    setLocationAccuracy,
    setMessageType,
    messageType,
  });
  const queueComposerFiles = (files: File[]) => {
    if (telegramUser) toast.error("Telegram'ga hozircha faqat matn yuboriladi.");
    else queueFiles(files);
  };

  const {
    updateAvailable,
    setUpdateAvailable,
    isUpdating,
    updateProgress,
    updateSpeedMbps,
    autoUpdateEnabled,
    setAutoUpdateEnabled,
    silentAutoUpdateEnabled,
    setSilentAutoUpdateEnabled,
    updateHistory,
    selectedUpdateVersion,
    setSelectedUpdateVersion,
    isLoadingUpdateHistory,
    selectedUpdateHistoryItem,
    loadUpdateHistory,
    handleUpdateInstall,
    isSilentUpdatingRef,
    startRemoteUpdate,
  } = useAppUpdate({
    callStatusRef,
    callPeerIdRef,
    callGroupIdRef,
    socketRef,
    stopCallRef,
    isWails,
    isRecordingVoiceRef,
    isSending,
    pendingAttachments,
    lastUserActivityRef,
  });

  // ── NIGHT MODE EFFECT ──
  // (useThemeSettings hook ichiga ko'chirildi)

  const closeUpdateDialog = useCallback(() => setUpdateAvailable(null), [setUpdateAvailable]);
  const updateSpeedLabel = useMemo(() => {
    if (updateSpeedMbps === null) return "";
    return `${(updateSpeedMbps / 8).toFixed(1)} MB/s`;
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

  const {
    startupEnabled,
    toggleStartup,
    closeToTray,
    setCloseToTray,
    launchMinimizedOnStartup,
    toggleLaunchMinimizedOnStartup,
    toastPosition,
    setToastPositionState,
  } = useStartupSettings({
    isWails,
    setAppVersion,
    appVersionRef,
    loadUpdateHistory,
  });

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
          .delete("/users/push-token", {
            data: { token: savedPushToken },
            // Axios reads the saved token later, when it is already gone.
            headers: { Authorization: `Bearer ${readPersistedToken()}` },
          })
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
    setSidebarTab("all");
    setUnreadCounts({});
    setMentionCounts({});
    disconnectSocket(socketRef);
  }, []);
  const logout = () => {
    forgetDrafts();
    const headers = { Authorization: `Bearer ${readPersistedToken()}` };
    clearSession();
    api.post("/auth/logout", null, { headers }).catch(() => undefined);
  };

  useEffect(() => {
    if (!token) {
      setIsSessionBootstrapping(false);
      setSessionBootstrapError(null);
      return;
    }

    setIsSessionBootstrapping(true);
    setSessionBootstrapError(null);
  }, [token]);

  const {
    lastMessages,
    noteLastMessage,
    editLastMessage,
    forgetDeletedMessages,
    clearLastMessages,
  } = useLastMessages();

  const {
    setChatOrder,
    pinnedChats,
    setPinnedChats,
    archivedChats,
    setArchivedChats,
    showArchived,
    setShowArchived,
    updateChatActivity,
    draggedChatId,
    dragOverId,
    togglePin,
    toggleArchive,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd,
    filteredGroups,
    allUnifiedChats,
    unreadUnifiedChats,
    visibleChats,
    chatSearch,
    setChatSearch,
    sidebarTab,
    setSidebarTab,
    sortChats,
  } = useChatOrganizer({
    users,
    groups,
    unreadCounts,
  });
  const forwardChats = useMemo(
    () => sortChats(users.filter((u) => (u.isBot ? u.botActive : !u.isTelegram || u.telegramActive)), groups),
    [sortChats, users, groups],
  );

  useEffect(() => {
    if (!token) clearLastMessages();
  }, [token, clearLastMessages]);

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

  const {
    googleAuthLoading,
    setGoogleAuthLoading,
    stopGoogleLoginPolling,
    pollGoogleLoginOnce,
    startGoogleLoginPolling,
    startGoogleLogin,
    googleAuthStateRef,
  } = useGoogleLogin({
    applySession,
  });

  const {

  } = useMobileGoogleReturn({
    googleAuthStateRef,
    stopGoogleLoginPollingFnRef,
    setGoogleAuthLoading,
    startGoogleLoginPollingFnRef,
    pollGoogleLoginOnceFnRef,
    token,
    currentUser,
  });
  const pendingReadSenderIdsRef = useRef<Set<string>>(new Set());
  const pendingSeenGroupIdsRef = useRef<Set<string>>(new Set());
  const checkPendingReadsOnActivityRef = useRef<() => void>(() => { }); // 25 seconds OS / user idle threshold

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

  const {
    clearMobileCallNotification,
    showMobileIncomingCallNotification,
    showMobileMessageNotification,
    showMobileUpdateNotification,
  } = useMobileNotifications({
    pendingCallNotificationRef,
    isAppActiveRef,
    callStatusRef,
  });

  const {

  } = useMobilePush({
    token,
    currentUser,
    setUpdateAvailable,
    showMobileUpdateNotification,
  });

  const {
    markGroupMessagesSeen,
    isUserActiveForReads,
    checkPendingReadsOnActivity,
  } = useReadReceipts({
    socketRef,
    currentUserIdRef,
    chatModeRef,
    selectedGroupIdRef,
    isAppActiveRef,
    isMobileChatOpenRef,
    callStatusRef,
    lastUserActivityRef,
    pendingSeenGroupIdsRef,
    selectedUserIdRef,
    pendingReadSenderIdsRef,
    setUnreadCounts,
    groupMessagesRef,
  });

  useEffect(() => {
    checkPendingReadsOnActivityRef.current = checkPendingReadsOnActivity;
  }, [checkPendingReadsOnActivity]);

  const { toggleReaction, messageReactions, setMessageReactions } = useReactions({
    currentUserIdRef,
    socketRef,
  });

  const {
    fetchUsers,
    fetchFriends,
    fetchMessages,
    fetchGroups,
    fetchGroupMessages,
    fetchMe,
    loadOlder,
    hasOlder,
    isLoadingOlder,
  } = useChatData({
    setUsers,
    updateChatActivity,
    noteLastMessage,
    chatModeRef,
    selectedUserIdRef,
    selectedGroupIdRef,
    messagesRef,
    groupMessagesRef,
    setUnreadCounts,
    setMessageReactions,
    setIncomingFriendRequests,
    setOutgoingFriendRequests,
    setMessages,
    setIsLoadingMessages,
    socketRef,
    setGroups,
    setGroupMessages,
    setIsLoadingGroupMessages,
    markGroupMessagesSeen,
    setCurrentUser,
  });

  const withSocketAck = useCallback(<T,>(event: string, payload: unknown) => {
    const socket = socketRef.current;
    if (!socket) {
      return Promise.reject(new Error("Serverga ulanmagan. Birozdan keyin urinib ko'ring."));
    }
    return new Promise<T>((resolve, reject) => {
      socket.emit(
        event,
        payload,
        (ack: { ok: boolean; message?: T; error?: string }) => {
          if (!ack?.ok) {
            reject(new Error(ack?.error ?? "Server bilan aloqada xatolik."));
            return;
          }
          resolve(ack.message as T);
        },
      );
    });
  }, []);

  const openBot = chatMode === "user" && activeUser?.isBot ? activeUser : null;
  const openGroup = chatMode === "group" ? activeGroup : null;
  const {
    botAlert,
    closeBotAlert,
    onBotCallbackAnswer,
    onBotKeyboard,
    pressBotButton,
    sendToBot,
    sendInlineResult,
    commands: botCommands,
    keyboard,
    keyboardOpen,
    setKeyboardOpen,
    pressKeyboardButton,
  } = useBotChat({
    bot: openBot,
    group: openGroup,
    chatId: chatMode === "user" ? selectedUserId : selectedGroupId,
    isGroup: chatMode === "group",
    setUsers,
    withSocketAck,
    updateChatActivity,
  });

  const {
    notifyIncoming,
    openNotificationTarget,
    syncActiveChatSnapshot,
  } = useIncomingNotifications({
    isWails,
    users,
    groups,
    showMobileMessageNotification,
    setChatMode,
    setSelectedUserId,
    setSelectedGroupId,
    setMobileBottomTab,
    isMobileViewport,
    setIsMobileChatOpen,
    token,
    appLocked,
    chatMode,
    selectedUserIdRef,
    fetchMessages,
    selectedGroupIdRef,
    fetchGroupMessages,
    setLightboxUrl,
    setMessageToShow,
  });

  const {
    waiting: waitingInvites,
    setOpenChat: setOpenInviteChat,
    stopRing: stopInviteRing,
    dismissInvite,
    sendInvite,
    answerInvite,
    announceInvite,
    attachInviteHandlers,
  } = useGameInvites({
    socketRef,
    currentUserIdRef,
    callStatusRef,
    users,
    groups,
    setMessages,
    setGroupMessages,
    notifyIncoming,
  });
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);
  const [isRemindersOpen, setIsRemindersOpen] = useState(false);
  const [isAddTelegramOpen, setIsAddTelegramOpen] = useState(false);
  const openAddTelegram = useCallback(() => setIsAddTelegramOpen(true), []);
  const closeAddTelegram = useCallback(() => setIsAddTelegramOpen(false), []);
  // Opened from a call page; waits here until the person has signed in.
  const [callLink, setCallLink] = useState<string | null>(null);
  const closeCallLink = useCallback(() => setCallLink(null), []);
  useMobileCallLink(setCallLink);

  useEffect(() => {
    if (!isWails) {
      return;
    }

    const takePopupChoice = () => {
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
          if (parsed?.kind === "call-link") {
            setCallLink(String(parsed.token));
            return;
          }
          if (parsed?.kind === "invite-answer") {
            void answerInvite(parsed.inviteId, parsed.answer);
            return;
          }
          if (parsed?.kind === "invite-hide") {
            stopInviteRing(parsed.inviteId);
            return;
          }
          openNotificationTarget(readNotificationTarget(parsed));
        } catch {
          // Ignore malformed target payload and continue polling.
        }
      });
    };
    const timer = window.setInterval(takePopupChoice, 750);
    // Timers of a window in the tray or behind a game are slowed down; this event isn't.
    EventsOn("toast:closed", takePopupChoice);

    return () => {
      window.clearInterval(timer);
      EventsOff("toast:closed");
    };
  }, [isWails, openNotificationTarget, answerInvite]);

  const stopCall = useCallback(
    (keepRemoteState = false, keepPersistentState = false) => {
      if (callDisconnectedTimerRef.current) {
        window.clearTimeout(callDisconnectedTimerRef.current);
        callDisconnectedTimerRef.current = null;
      }
      callDisconnectDeadlineRef.current = null;
      peerReconnectingRef.current = false;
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
      if (callStatusRef.current !== "idle") playSound("end");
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

  const {
    isRecordingCall,
    setIsRecordingCall,
    callRecordDurationSec,
    setCallRecordDurationSec,
    callRecorderRef,
    callRecordAudioCtxRef,
    callRecordTimerRef,
    toggleCallRecording,
  } = useCallRecording({
    callStatusRef,
    localCallStreamRef,
    remoteAudioRef,
    groupParticipantAudiosRef,
  });

  const {
    captionsEnabled,
    setCaptionsEnabled,
    captionLang,
    setCaptionLang,
    activeCaptions,
    setActiveCaptions,
    captionsEnabledRef,
    peerWantsCaptionsRef,
    speechRecognitionRef,
    isSpeechListeningRef,
    captionsMapRef,
    stopSpeechRecognition,
    startSpeechRecognition,
  } = useCallCaptions({
    currentUserIdRef,
    callGroupIdRef,
    socketRef,
    callPeerIdRef,
    callStatusRef,
    callMicMutedRef,
  });

  const {
    logSelectedIceRoute,
  } = useIceRouteLog({
    pushCallEvent,
  });

  const selectedAudioOutputRef = useRef(selectedAudioOutput);
  const speakerVolumeRef = useRef(speakerVolume);

  const {
    groupPeerConnectionsRef,
    removeGroupPeerConnection,
    setupGroupPeerConnection,
  } = useGroupPeers({
    groupPeerStatsTimersRef,
    setParticipantLatencyMs,
    groupAudioContextRef,
    groupAudioMasterGainRef,
    groupAudioDestinationRef,
    groupAudioSilentGainRef,
    groupParticipantAudiosRef,
    participantVolumesRef,
    speakerVolumeRef,
    selectedAudioOutputRef,
    callStatusRef,
    groupAudioNodesRef,
    groupRemoteAudioTracksRef,
    groupRemoteDescriptionSetRef,
    groupRemoteIceCandidatesBufferRef,
    localCallStreamRef,
    socketRef,
    callGroupIdRef,
    logSelectedIceRoute,
  });

  const {
    callStats,
    setCallStats,
  } = useCallStats({
    callStatus,
    peerConnectionRef,
    groupPeerConnectionsRef,
    callGroupIdRef,
    socketRef,
    peerReconnectingRef,
    callStatusRef,
    callDisconnectDeadlineRef,
    stopCall,
    currentUserIdRef,
    callPeerIdRef,
    forceReconnectCallRef,
    lastIceRestartTsRef,
    triggerDirectIceRestartRef,
    remoteAudioRef,
  });

  const {
    startVAD,
    vadIntervalRef,
    wasSpeakingRef,
  } = useVoiceActivity({
    currentUserIdRef,
    setGroupCallParticipants,
    socketRef,
  });
  stopCallRef.current = stopCall;

  const {
    toggleCallMicMute,
  } = useCallMicMute({
    callStatusRef,
    callMicMutedRef,
    setCallMicMuted,
    localCallStreamRef,
    localScreenStreamRef,
    peerConnectionRef,
    callGroupIdRef,
    socketRef,
    currentUserIdRef,
    setGroupCallParticipants,
  });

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

  const requestGroupCallStatus = useCallback((groupId: string) => {
    if (!groupId || !socketRef.current) return;
    socketRef.current.emit("group:call:status", { groupId });
  }, []);
  selectedAudioOutputRef.current = selectedAudioOutput;
  speakerVolumeRef.current = speakerVolume;

  const {
    attachGroupHandlers,
  } = useGroupSocketHandlers({
    setGroups,
    selectedGroupIdRef,
    setSelectedGroupId,
    setGroupMessages,
    updateChatActivity,
    noteLastMessage,
    editLastMessage,
    forgetDeletedMessages,
    fetchGroups,
    currentUserIdRef,
    usersRef,
    currentUser,
    isUserActiveForReads,
    markGroupMessagesSeen,
    pendingSeenGroupIdsRef,
    setUnreadCounts,
    setMentionCounts,
    notifyIncoming,
    announceInvite,
    setGroupTypingUserId,
    setGroupActiveCallUsers,
    callStatusRef,
    callGroupIdRef,
    setIncomingCall,
    setCallPeerId,
    setCallStatus,
    showMobileIncomingCallNotification,
    localCallStreamRef,
    groupPeerConnectionsRef,
    setupGroupPeerConnection,
    groupRemoteDescriptionSetRef,
    groupRemoteIceCandidatesBufferRef,
    socketRef,
    setCallMinimized,
    stopCall,
    setGroupCallParticipants,
    removeGroupPeerConnection,
    setCallStats,
    groupRemoteAudioTracksRef,
  });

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

  const {
    p2pTransfers,
    setP2pTransfers,
    handleStartP2PTransfer,
    handleAcceptP2P,
    handleDeclineP2P,
    handleCancelP2P,
    handleOpenP2PFolder,
  } = useP2PTransfers({
    chatMode,
    selectedUserId,
    users,
    socketRef,
    currentUser,
  });

  const {
    mentionCandidates,
    insertMention,
    showMentionDropdown,
    setShowMentionDropdown,
    setMentionQuery,
    mentionSelectedIdx,
    setMentionSelectedIdx,
    setMentionStartIndex,
  } = useMentions({
    chatMode,
    activeGroup,
    currentUser,
    messageText,
    textareaRef,
    setMessageText,
  });

  const {
    handleTextChange,
    syncComposerHeight,
    handleSelectEmoji,
    sendTypingSignal,
  } = useComposerInput({
    setMessageText,
    textareaRef,
    setShowMentionDropdown,
    setMentionQuery,
    setMentionStartIndex,
    setMentionSelectedIdx,
    messageText,
    selectedUserId,
    socketRef,
  });

  const askInlineBot = (username: string) => {
    // What is being written must not be lost.
    if (messageText.trim() || editingMessage || !textareaRef.current) return;
    handleTextChange(`@${username} `);
    textareaRef.current.focus();
  };

  const {
    scheduledMessage,
    setScheduledMessage,
    showScheduleModal,
    setShowScheduleModal,
    handleStartSchedule,
    cancelScheduledMessage,
    executeScheduledSend,
  } = useScheduledMessage({
    chatMode,
    selectedUserId,
    selectedGroupId,
    messageType,
    messageText,
    selectedFile,
    pendingAttachments,
    groups,
    users,
    uploadFile,
    voiceBlob,
    locationLat,
    locationLng,
    voiceDurationSec,
    withSocketAck,
    locationAccuracy,
    setMessageText,
    setSelectedFile,
    clearPendingAttachments,
    setVoiceBlob,
    setVoiceDurationSec,
    setLocationLat,
    setLocationLng,
    setLocationAccuracy,
    setMessageType,
    sendTypingSignal,
  });

  const {
    attachChatHandlers,
  } = useChatSocketHandlers({
    usersRef,
    currentUserIdRef,
    fetchUsers,
    setUsers,
    setCurrentUser,
    setProfileViewUser,
    setTypingFromUserId,
    setScheduledMessage,
    setIncomingFriendRequests,
    setOutgoingFriendRequests,
    fetchFriends,
    updateChatActivity,
    noteLastMessage,
    editLastMessage,
    forgetDeletedMessages,
    currentUser,
    selectedUserIdRef,
    isUserActiveForReads,
    setMessages,
    pendingReadSenderIdsRef,
    setUnreadCounts,
    setMentionCounts,
    notifyIncoming,
    announceInvite,
    isAppActiveRef,
    isMobileChatOpenRef,
    setMessageReactions,
    onBotKeyboard,
    onBotCallbackAnswer,
    setP2pTransfers,
  });

  const {
    autoAnswerConfig,
    autoAnswerConfigRef,
    updateAutoAnswerConfig,
    isAutoAnswerModalOpen,
    setIsAutoAnswerModalOpen,
    autoAnswerAnchor,
    setAutoAnswerAnchor,
    toggleAutoAnswerFor,
  } = useAutoAnswer({
    setShowDeviceSettings,
  });

  const {
    setupPeerConnection,
  } = usePeerConnection({
    peerConnectionRef,
    socketRef,
    pushCallEvent,
    callPeerIdRef,
    callGroupIdRef,
    pendingIceCandidatesRef,
    remoteScreenStreamRef,
    remoteScreenAudioRef,
    attachControlChannel: remoteControl.attachControlChannel,
    remoteVideoRef,
    setIsRemoteScreenSharing,
    setScreenFullscreen,
    remoteAudioRef,
    speakerVolumeRef,
    selectedAudioOutputRef,
    setSelectedAudioOutput,
    callStatusRef,
    lastIceRestartTsRef,
    iceRestartNeededRef,
    triggerDirectIceRestartRef,
    callDisconnectDeadlineRef,
    peerReconnectingRef,
    callDisconnectedTimerRef,
    logSelectedIceRoute,
    stopCall,
  });

  const {
    getCallMicStream,
  } = useCallMicStream({
    noiseReductionRef,
    micFiltersRef,
    selectedAudioInput,
    setSelectedAudioInput,
  });

  const {
    acceptCall,
  } = useAcceptCall({
    autoAnswerTimerRef,
    incomingCall,
    socketRef,
    clearMobileCallNotification,
    callGroupIdRef,
    remoteAudioRef,
    micVolume,
    noiseReduction,
    setCallMicMuted,
    getCallMicStream,
    applyRNNoiseFilter,
    localCallStreamRef,
    setupGroupPeerConnection,
    groupRemoteDescriptionSetRef,
    groupRemoteIceCandidatesBufferRef,
    pushCallEvent,
    requestGroupCallStatus,
    setGroupCallParticipants,
    currentUserIdRef,
    startVAD,
    setCallPeerId,
    setCallStatus,
    setCallMinimized,
    setIncomingCall,
    remoteDescriptionSetRef,
    callPeerIdRef,
    setupPeerConnection,
    remoteIceCandidatesBufferRef,
    isAutoAnsweringRef,
    autoAnswerConfigRef,
    stopCall,
    token,
    peerConnectionRef,
    callStatusRef,
  });

  // Listen for accept/decline from the call notification (Wails event)
  const acceptCallRef = useRef(acceptCall);

  const {
    attachCallHandlers,
  } = useCallSocketHandlers({
    callStatusRef,
    callPeerIdRef,
    callGroupIdRef,
    setIncomingCall,
    remoteIceCandidatesBufferRef,
    stopCall,
    usersRef,
    setCallPeerId,
    acceptCallRef,
    pendingNativeAnswerRef,
    setCallStatus,
    notifyIncoming,
    autoAnswerConfigRef,
    autoAnswerTimerRef,
    isAutoAnsweringRef,
    socketRef,
    showMobileIncomingCallNotification,
    callAnswerTimeoutRef,
    peerConnectionRef,
    remoteDescriptionSetRef,
    setCallMinimized,
    pendingIceCandidatesRef,
    setIsRemoteScreenSharing,
    remoteScreenStreamRef,
    remoteVideoRef,
    setScreenFullscreen,
    peerReconnectingRef,
    callDisconnectDeadlineRef,
    triggerDirectIceRestartRef,
    currentUserIdRef,
    captionsMapRef,
    setActiveCaptions,
    peerWantsCaptionsRef,
    callMicMutedRef,
    captionsEnabledRef,
    startSpeechRecognition,
    stopSpeechRecognition,
    callDisconnectedTimerRef,
  });

  useEffect(() => {
    if (!token || (appLocked && appLockEnabled)) {
      return;
    }

    setIsSessionBootstrapping(true);
    setSessionBootstrapError(null);

    let cancelled = false;
    const run = async (attempt = 1): Promise<void> => {
      try {
        const upgraded = await upgradeToken(token);
        if (cancelled) return;
        if (upgraded) {
          persistToken(upgraded);
          void SaveMonitorAuth(upgraded, API_URL);
          // Starts this effect again with the new token.
          setToken(upgraded);
          return;
        }
        await Promise.all([fetchMe(), fetchUsers(), fetchGroups(), fetchFriends()]);
        if (cancelled) {
          return;
        }
        void syncZeroTierNetworks();
        setIsSessionBootstrapping(false);
        setSessionBootstrapError(null);
        const socket = createSocket(token, appVersionRef.current);
        socketRef.current = socket;
        setIsSocketConnected(socket.connected);
        socket.on("app:update", startRemoteUpdate);
        socket.on("connect", () => {
          // Members, roles and who may write can have changed while the connection was down.
          if (hasSocketConnectedOnceRef.current) {
            void fetchGroups();
            // Messages sent meanwhile, also from people who weren't in the list yet.
            fetchUsers().catch(() => undefined);
          }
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
        attachInviteHandlers(socket);
      } catch (error: any) {
        if (cancelled) return;
        const status = error?.response?.status;
        if (status === 401 || status === 403) {
          setIsSessionBootstrapping(false);
          toast.error("Seans muddati tugadi. Qaytadan kiring.");
          clearSession();
        } else if (attempt < 5) {
          await new Promise((r) => setTimeout(r, 2000));
          if (!cancelled) return run(attempt + 1);
        } else {
          setIsSessionBootstrapping(false);
          setSessionBootstrapError(
            "Serverga ulanib bo'lmadi. Hisobingiz saqlangan, qayta urinib ko'ring.",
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
    attachInviteHandlers,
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

  const {

  } = useNetworkWatch({
    setNetworkOnline,
    callDisconnectedTimerRef,
    callDisconnectDeadlineRef,
    peerReconnectingRef,
    socketRef,
    flushOutboxQueueRef,
    callStatusRef,
    stopCall,
  });

  const chatKey = `${chatMode}:${chatMode === "user" ? selectedUserId : selectedGroupId}`;
  const { isAway: isAwayFromEnd, newBelow, toEnd, leaveEnd } = useChatScroll({
    endRef: messagesEndRef,
    messages: chatMode === "user" ? messages : groupMessages,
    chatKey,
    currentUserId: currentUser?.id ?? "",
    hasOlder,
    loadOlder,
    isTyping: Boolean(typingFromUserId || groupTypingUserId),
  });

  // Finds the message in the open chat, going back through the history when it is an old one.
  showMessageRef.current = async (messageId) => {
    const isStillOpen = () => chatKeyRef.current === chatKey;
    let el = document.getElementById(`msg-${messageId}`);
    leaveEnd();
    const waiting = window.setTimeout(() => toast.loading("Xabar qidirilmoqda...", { id: "show-message" }), 400);
    while (!el && isStillOpen() && (await loadOlder(100))) {
      // The new rows are in the page after the next frame.
      await new Promise((resolve) => setTimeout(resolve, 30));
      el = document.getElementById(`msg-${messageId}`);
    }
    window.clearTimeout(waiting);
    toast.dismiss("show-message");
    if (!isStillOpen()) return;
    if (!el) {
      toast("Bu xabar topilmadi: u o'chirilgan bo'lishi mumkin.");
      return;
    }
    const isFar = Math.abs(el.getBoundingClientRect().top) > 3 * window.innerHeight;
    el.scrollIntoView({ behavior: isFar ? "auto" : "smooth", block: "center" });
    el.classList.add("msg-highlighted");
    window.setTimeout(() => el.classList.remove("msg-highlighted"), 2000);
  };
  const chatKeyRef = useRef(chatKey);
  // Invites of the chat on the screen are seen there, not in the banner.
  const visibleChatId =
    isMobileViewport && !isMobileChatOpen ? "" : chatMode === "user" ? selectedUserId : selectedGroupId;
  useEffect(() => setOpenInviteChat(visibleChatId), [visibleChatId]);
  const openInvitedGame = useCallback(async (steamAppId: number) => {
    if (!(await OpenSteamGame(steamAppId))) toast.error("Bu kompyuterda Steam topilmadi");
  }, []);
  chatKeyRef.current = chatKey;

  const { foundMessages, isSearchingMessages } = useMessageSearch(chatSearch);
  const openFoundMessage = (found: FoundMessage) => {
    const isUser = found.chatMode === "user";
    const key = `${found.chatMode}:${found.chatId}`;
    setIsSelectionMode(false);
    setSelectedMessageIds(new Set());
    if (isMobileViewport) setIsMobileChatOpen(true);
    if (key === chatKey) {
      scrollToMessage(found.id);
      return;
    }
    setMessageToShow({ chatKey: key, id: found.id });
    setChatMode(found.chatMode);
    setSelectedUserId(isUser ? found.chatId : "");
    setSelectedGroupId(isUser ? "" : found.chatId);
  };
  useEffect(() => {
    if (messageToShow?.chatKey !== chatKey) return;
    // Right after a switch the messages of the previous chat are still here.
    const isLoaded =
      chatMode === "user"
        ? !isLoadingMessages &&
          messages.some((m) => (m.senderId === currentUser?.id ? m.recipientId : m.senderId) === selectedUserId)
        : !isLoadingGroupMessages && groupMessages.some((m) => m.groupId === selectedGroupId);
    if (!isLoaded) return;
    setMessageToShow(null);
    // After the chat has gone to its end.
    window.setTimeout(() => scrollToMessage(messageToShow.id), 50);
  }, [messageToShow, messages, groupMessages, isLoadingMessages, isLoadingGroupMessages, chatMode, chatKey]);

  useEffect(() => {
    if (!selectedUserId || !token || chatMode !== "user") {
      return;
    }
    fetchMessages(selectedUserId).catch((error) => {
      console.error(error);
      toast.error("Xabarlarni yuklab bo'lmadi.");
    });
  }, [fetchMessages, selectedUserId, token, chatMode]);

  useEffect(() => {
    if (!selectedGroupId || !token || chatMode !== "group") {
      return;
    }
    requestGroupCallStatus(selectedGroupId);
    fetchGroupMessages(selectedGroupId).catch((error) => {
      console.error(error);
      toast.error("Guruh xabarlarini yuklab bo'lmadi.");
    });
  }, [
    fetchGroupMessages,
    selectedGroupId,
    token,
    chatMode,
    requestGroupCallStatus,
  ]);

  useEffect(() => {
    syncComposerHeight();
  }, [chatMode, selectedUserId, selectedGroupId, syncComposerHeight]);

  const {
    applyFormatting,
    applyLinkFormatting,
    showFormatBar,
    setShowFormatBar,
    showLinkPrompt,
    setShowLinkPrompt,
    linkInputUrl,
    setLinkInputUrl,
    showFormatDropdown,
    setShowFormatDropdown,
  } = useTextFormatting({
    textareaRef,
    messageText,
    setMessageText,
  });

  /** Open profile popup for a mentioned user */
  const markAvatarBroken = (userId: string) =>
    setBrokenAvatarIds((prev) => ({ ...prev, [userId]: true }));

  /** Opens a chat with someone who may not be in the chat list yet. */
  const openFoundUser = (u: PublicUser) => {
    setUsers((prev) => (u.isBot && !prev.some((p) => p.id === u.id) ? [u, ...prev] : prev));
    setChatMode("user");
    setSelectedUserId(u.id);
    setSelectedGroupId("");
    if (isMobileViewport) setIsMobileChatOpen(true);
    else setSidebarTab("all");
    void fetchUsers();
  };

  const handleMentionClick = useCallback(
    (userId: string) => {
      const user = users.find((u) => u.id === userId);
      if (user) {
        setProfileViewUser(user);
      }
    },
    [users],
  );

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

  const {
    sendVoiceBlob,
  } = useVoiceMessageSender({
    networkOnline,
    setIsSending,
    uploadFile,
    chatMode,
    selectedGroupId,
    withSocketAck,
    updateChatActivity,
    selectedUserId,
    setVoiceBlob,
    setVoiceDurationSec,
    setMessageType,
  });

  useEffect(() => {
    sendVoiceBlobRef.current = sendVoiceBlob;
  }, [sendVoiceBlob]);

  const {
    flushOutboxQueue,
    pendingOutboxQueueRef,
  } = useOutbox({
    socketRef,
    withSocketAck,
    setMessages,
    setGroupMessages,
  });
  flushOutboxQueueRef.current = flushOutboxQueue;

  const {
    sendMessage,
  } = useSendMessage({
    editingMessage,
    messageText,
    setIsSending,
    withSocketAck,
    setGroupMessages,
    setMessages,
    setEditingMessage,
    setMessageText,
    chatMode,
    selectedUserId,
    selectedGroupId,
    messageType,
    selectedFile,
    pendingAttachments,
    networkOnline,
    socketRef,
    isSending,
    replyingToMessage,
    locationAccuracy,
    locationLat,
    locationLng,
    uploadFile,
    uploadFiles,
    voiceBlob,
    voiceDurationSec,
    currentUserIdRef,
    currentUser,
    pendingOutboxQueueRef,
    setSelectedFile,
    clearPendingAttachments,
    setVoiceBlob,
    setVoiceDurationSec,
    setLocationLat,
    setLocationLng,
    setLocationAccuracy,
    setMessageType,
    setReplyingToMessage,
    sendTypingSignal,
    updateChatActivity,
  });

  useEffect(() => {
    const handleOutsideClick = () => {
      if (showSendMenu) setShowSendMenu(false);
    };
    if (showSendMenu) {
      window.addEventListener("click", handleOutsideClick);
      return () => window.removeEventListener("click", handleOutsideClick);
    }
  }, [showSendMenu]);

  const {
    createGroup,
    addMembersToGroup,
    saveGroupName,
    handleGroupAvatarChange,
    removeGroupAvatar,
    updateGroupMemberRole,
    kickGroupMember,
    unmuteGroupMember,
    showCreateGroup,
    setShowCreateGroup,
    newGroupName,
    setNewGroupName,
    newGroupMembers,
    setNewGroupMembers,
    showAddGroupMembers,
    setShowAddGroupMembers,
    addMemberIds,
    setAddMemberIds,
    showEditGroup,
    setShowEditGroup,
    editGroupName,
    setEditGroupName,
  } = useGroupAdmin({
    setGroups,
    setChatMode,
    setSelectedGroupId,
    setSelectedUserId,
    setSidebarTab,
    selectedGroupId,
    canManageGroupMembers,
    activeGroup,
    uploadFile,
  });

  const {
    runLoopbackCallTest,
  } = useLoopbackCallTest({
    getCallMicStream,
    applyRNNoiseFilter,
  });

  const {
    startCall,
  } = useStartCall({
    selectedUserId,
    currentUserIdRef,
    socketRef,
    remoteAudioRef,
    micVolume,
    noiseReduction,
    setCallMicMuted,
    getCallMicStream,
    applyRNNoiseFilter,
    localCallStreamRef,
    pendingIceCandidatesRef,
    remoteDescriptionSetRef,
    remoteIceCandidatesBufferRef,
    setCallPeerId,
    callPeerIdRef,
    setupPeerConnection,
    setCallStatus,
    callAnswerTimeoutRef,
    callStatusRef,
    callGroupIdRef,
    stopCall,
  });

  const callLinkOwner = async (ownerId: string) => {
    // The new friend has to be in the list for the chat and the call to show a name.
    await fetchUsers().catch(() => undefined);
    setChatMode("user");
    setSelectedUserId(ownerId);
    setSelectedGroupId("");
    if (isMobileViewport) setIsMobileChatOpen(true);
    if (callStatusRef.current !== "idle") return void toast.error("Avval hozirgi qo'ng'iroqni tugating.");
    await startCall(ownerId);
  };

  // Expose latest startCall via ref so non-component code (auto-resume effect) can call it
  startCallRef.current = startCall;

  const {
    forceReconnectCall,
  } = useForceReconnect({
    callStatusRef,
    callPeerIdRef,
    peerConnectionRef,
    callDisconnectDeadlineRef,
    peerReconnectingRef,
    startCall,
  });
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
    // A group call goes on without us; its chat has a button to join again.
    if (saved.type !== "direct") return;

    // Small delay so socket auth + handlers fully attached
    window.setTimeout(() => {
      if (callStatusRef.current !== "idle") return;
      toast("Qo'ng'iroq qayta ulanmoqda...");
      startCallRef.current?.(saved.peerId, true).catch((err) => {
        console.warn("[Call] auto-resume failed:", err);
      });
    }, 1500);
  }, [isSocketConnected]);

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
  const declineCallRef = useRef(declineCall);

  const { reminderCall, acceptReminder, declineReminder, finishReminderCall } = useReminderCall({
    socketRef,
    isSocketConnected,
    callStatus,
    callStatusRef,
    volume: toMediaElementVolume(speakerVolume),
    notifyIncoming,
    showMobileIncomingCallNotification,
    clearMobileCallNotification,
    pendingCallNotificationRef,
    pendingNativeAnswerRef,
  });
  const isReminderRinging = reminderCall?.stage === "ringing";
  const reminderRingingRef = useRef(isReminderRinging);
  reminderRingingRef.current = isReminderRinging;
  // Notifications answer whoever is calling; with an offer in hand it is a person.
  acceptCallRef.current = (offer) => (isReminderRinging && !offer ? acceptReminder() : acceptCall(offer));
  declineCallRef.current = isReminderRinging ? declineReminder : declineCall;

  const {
    pendingCallActionHandlerRef,
  } = useWailsCallNotifications({
    acceptCallRef,
    declineCallRef,
  });
  pendingCallActionHandlerRef.current = (action, userId) => {
    if (isReminderRinging && (!userId || userId === reminderCall.call.bot.id)) {
      if (action === "accept") void acceptReminder();
      else declineReminder();
      return;
    }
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

  const {

  } = useMobileCallActions({
    isAppActiveRef,
    clearMobileCallNotification,
    syncActiveChatSnapshot,
    callStatusRef,
    reminderRingingRef,
    pendingCallNotificationRef,
    showMobileIncomingCallNotification,
    openNotificationTarget,
    declineCallRef,
    acceptCallRef,
    pendingNativeAnswerRef,
  });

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

  const {

  } = useP2PTransferEvents({
    isWails,
    setP2pTransfers,
  });

  useActivityStatus({
    isWails,
    token,
    socketRef,
    callStatusRef,
    currentUser,
  });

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

  const {
    removeGroupChat,
  } = useChatRemoval({
    setPinnedChats,
    setArchivedChats,
    setChatOrder,
    currentUser,
    setGroups,
    selectedGroupId,
    setSelectedGroupId,
  });

  const [groupToRemoveId, setGroupToRemoveId] = useState<string | null>(null);
  const groupToRemove = groups.find((g) => g.id === groupToRemoveId);
  const closeGroupRemoval = useCallback(() => setGroupToRemoveId(null), []);
  const ownsGroup = (groupId?: string) =>
    groups
      .find((g) => g.id === groupId)
      ?.members?.some((m) => m.userId === currentUser?.id && m.role === "OWNER") ?? false;

  const {
    openChat,
  } = useOpenChat({
    setChatMode,
    setSelectedUserId,
    setSelectedGroupId,
    setIsSelectionMode,
    setSelectedMessageIds,
    setUnreadCounts,
    setMentionCounts,
    isMobileViewport,
    setIsMobileChatOpen,
  });

  useEffect(() => {
    // The bottom tabs are only on phones; the wide list starts with every chat.
    if (!isMobileViewport) {
      setSidebarTab("all");
      return;
    }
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
  }, [mobileBottomTab, isMobileViewport]);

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

  const {
    deleteModalState,
    setDeleteModalState,
    handleConfirmDelete,
  } = useMessageDeletion({
    selectedGroupId,
    setGroupMessages,
    setMessages,
    setSelectedMessageIds,
    setIsSelectionMode,
  });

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
              currentVersion: appVersion,
              onClose: closeUpdateDialog,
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

  const updateDialog = updateAvailable && !isSilentUpdatingRef.current && (
    <UpdateModal
      updateAvailable={updateAvailable}
      currentVersion={appVersion}
      onClose={closeUpdateDialog}
      onInstall={handleUpdateInstall}
      isUpdating={isUpdating}
      updateActionLabel={updateActionLabel}
      updateProgress={updateProgress}
      updateSpeedLabel={updateSpeedLabel}
    />
  );

  if (!token || !currentUser) {
    return (
      <>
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
        {updateDialog}
      </>
    );
  }

  const topInvite = waitingInvites.at(-1);
  const isChatOpen =
    chatMode === "user" ? Boolean(activeUser) || selectedUserId === currentUser.id : Boolean(activeGroup);
  const hasPanelTarget =
    chatMode === "user" ? Boolean(activeUser && activeUser.id !== currentUser.id) : Boolean(activeGroup);
  const panelOpen = rightOpen && hasPanelTarget;
  const panelDocked = panelOpen && canDockPanel;

  const openSettings = (start: typeof settingsStart) => {
    setSettingsStart(start);
    if (isMobileViewport) {
      setMobileBottomTab("settings");
      setIsMobileChatOpen(false);
    } else {
      setShowSettings(true);
    }
  };

  return (
    <div
      className={`layout dark${canDockPanel ? " right-docked" : ""}${isMobileChatOpen ? " mobile-chat-open" : ""}${isMobileViewport ? ` mobile-tab-${mobileBottomTab}` : ""}`}
      style={{ gridTemplateColumns: `${sidebarWidth}px 4px minmax(0, 1fr)${canDockPanel ? ` ${panelDocked ? 300 : 0}px` : ""}` }}
    >
      {/* ── GLOBAL MUSIC CONTROLLER BAR ── */}
      <GlobalMusicController />

      {/* ── INCOMING CALL: the only place to answer or decline ── */}
      {callStatus === "ringing" &&
        incomingCall &&
        (() => {
          const caller = users.find((u) => u.id === incomingCall.fromUserId);
          const callGroup = groups.find((g) => g.id === callGroupIdRef.current);
          return (
            <IncomingCallBanner
              callerName={caller?.displayName ?? "Noma'lum foydalanuvchi"}
              avatarUrl={normalizeFileUrl(caller?.avatarUrl)}
              subtitle={callGroup ? `Guruh qo'ng'irog'i: ${callGroup.name}` : undefined}
              onAccept={() => void acceptCall()}
              onDecline={declineCall}
            />
          );
        })()}

      {reminderCall?.stage === "ringing" && (
        <IncomingCallBanner
          callerName={reminderCall.call.bot.name}
          avatarUrl={normalizeFileUrl(reminderCall.call.bot.avatarUrl)}
          onAccept={() => void acceptReminder()}
          onDecline={declineReminder}
        />
      )}
      {reminderCall?.stage === "talking" && (
        <ReminderCallCard call={reminderCall.call} onFinish={(then) => void finishReminderCall(then)} />
      )}

      {callStatus !== "ringing" && !reminderCall && topInvite && (
        <GameInviteBanner
          key={topInvite.messageId}
          waiting={topInvite}
          onAnswer={(answer) => answerInvite(topInvite.invite.id, answer)}
          onOpen={() => openNotificationTarget(topInvite.target)}
          onDismiss={() => dismissInvite(topInvite.messageId)}
        />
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
        onOpenAddTelegram={openAddTelegram}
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
        onOpenReminders={() => setIsRemindersOpen(true)}
        onOpenCreateBot={() => openSettings("newBot")}
        onOpenSettings={() => openSettings("general")}
        onOpenSecurityPasscode={() => openSettings("passcode")}
        appLockEnabled={appLockEnabled}
        onLockApp={() => setAppLocked(true)}
        onLogout={logout}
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
            setSettingsStart("general");
          }
        }}
        onOpenBot={(bot) => {
          setShowSettings(false);
          setMobileBottomTab("chats");
          openFoundUser(bot);
        }}
        onOpenAutoAnswer={() => {
          setAutoAnswerAnchor(null);
          setIsAutoAnswerModalOpen(true);
        }}
        autoAnswerConfig={autoAnswerConfig}
        initialCategory={
          settingsStart === "passcode" ? "security" : settingsStart === "newBot" ? "bots" : "general"
        }
        initialShowSetPasscode={settingsStart === "passcode"}
        initialNewBot={settingsStart === "newBot"}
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
        uploadFile={uploadFile}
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
        onLogout={logout}
      />

      {/* ── USER PROFILE VIEW POPUP ── */}
      {profileViewUser && (
        <UserProfileModal
          user={{
            ...profileViewUser,
            isBlocked: users.find((u) => u.id === profileViewUser.id)?.isBlocked ?? profileViewUser.isBlocked,
          }}
          onClose={() => setProfileViewUser(null)}
          myZeroTierNetworks={myZeroTierNetworks}
          onSendMessage={(u) => {
            // A bot met in a group may not be in the chat list yet.
            if (u.isBot) return openFoundUser(u);
            setChatMode("user");
            setSelectedUserId(u.id);
            setSelectedGroupId("");
            if (isMobileViewport) setIsMobileChatOpen(true);
            else setSidebarTab("all");
          }}
          onCall={
            callStatus === "idle" &&
            profileViewUser.id !== currentUser.id &&
            !users.find((u) => u.id === profileViewUser.id)?.isBlocked
              ? (u) => {
                  setChatMode("user");
                  setSelectedUserId(u.id);
                  setSelectedGroupId("");
                  if (isMobileViewport) setIsMobileChatOpen(true);
                  void startCall(u.id);
                }
              : undefined
          }
          onToggleBlock={canBlock(profileViewUser) ? toggleBlock : undefined}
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

      {isRemindersOpen && <RemindersDialog socket={socketRef.current} onClose={() => setIsRemindersOpen(false)} />}
      {isAddTelegramOpen && <AddTelegramDialog onClose={closeAddTelegram} />}
      {callLink && isSocketConnected && <CallLinkDialog token={callLink} onClose={closeCallLink} onJoined={callLinkOwner} />}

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
        users={people.filter((u) => u.id !== currentUser?.id)}
        micDeviceId={selectedAudioInput}
      />

      {/* ── ADD FRIEND & REQUESTS MODAL ── */}
      <AddFriendModal
        isOpen={isAddFriendOpen}
        onClose={() => setIsAddFriendOpen(false)}
        onOpenChatWithUser={openFoundUser}
        incomingRequests={incomingFriendRequests}
        outgoingRequests={outgoingFriendRequests}
        onRefreshFriends={fetchFriends}
        brokenAvatarIds={brokenAvatarIds}
        setBrokenAvatarIds={setBrokenAvatarIds}
      />

      {/* ── LEFT CHAT LIST (always visible like Telegram) ── */}
      <ChatListPanel
        setLeftOpen={setLeftOpen}
        leftOpen={leftOpen}
        incomingFriendRequests={incomingFriendRequests}
        chatSearch={chatSearch}
        setChatSearch={setChatSearch}
        sidebarTab={sidebarTab}
        setSidebarTab={setSidebarTab}
        unreadCounts={unreadCounts}
        archivedChats={archivedChats}
        setShowArchived={setShowArchived}
        showArchived={showArchived}
        chatMode={chatMode}
        currentUser={currentUser}
        selectedUserId={selectedUserId}
        setChatMode={setChatMode}
        setSelectedUserId={setSelectedUserId}
        setSelectedGroupId={setSelectedGroupId}
        setIsSelectionMode={setIsSelectionMode}
        setSelectedMessageIds={setSelectedMessageIds}
        isMobileViewport={isMobileViewport}
        setIsMobileChatOpen={setIsMobileChatOpen}
        visibleChats={visibleChats}
        lastMessages={lastMessages}
        drafts={drafts}
        selectedGroupId={selectedGroupId}
        pinnedChats={pinnedChats}
        draggedChatId={draggedChatId}
        dragOverId={dragOverId}
        mentionCounts={mentionCounts}
        brokenAvatarIds={brokenAvatarIds}
        openChat={openChat}
        setContextMenu={setContextMenu}
        markAvatarBroken={markAvatarBroken}
        handleDragStart={handleDragStart}
        handleDragOver={handleDragOver}
        handleDragLeave={handleDragLeave}
        handleDrop={handleDrop}
        handleDragEnd={handleDragEnd}
        allUnifiedChats={allUnifiedChats}
        onAddTelegram={openAddTelegram}
        setIsAddFriendOpen={setIsAddFriendOpen}
        filteredGroups={filteredGroups}
        unreadUnifiedChats={unreadUnifiedChats}
        foundMessages={foundMessages}
        chatName={(chatId) =>
          users.find((u) => u.id === chatId)?.displayName ?? groups.find((g) => g.id === chatId)?.name
        }
        isSearchingMessages={isSearchingMessages}
        openFoundMessage={openFoundMessage}
      />

      {/* ── SIDEBAR RESIZE HANDLE ── */}
      <div
        className="sidebar-resize-handle"
        onMouseDown={handleSidebarMouseDown}
      />

      <FileDropPanel
        className={`chat-panel${isChatOpen ? "" : " no-chat"}`}
        canDrop={
          isChatOpen &&
          !botToStart &&
          !telegramUser &&
          mutedUntilLabel(myMutedUntil) === null &&
          !showForwardModal &&
          !isInviteDialogOpen
        }
        onFiles={queueComposerFiles}
      >
        {!isChatOpen && (
          <NoChatOpen
            hasChats={users.length + groups.length > 0}
            onAddFriend={() => setIsAddFriendOpen(true)}
          />
        )}
        <header className="chat-header">
          {isMobileViewport && isMobileChatOpen && (
            <button
              className="mobile-chat-back-btn"
              onClick={() => setIsMobileChatOpen(false)}
              aria-label="Suhbatlarga qaytish"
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
                title="Profilni ko'rish"
              >
                <img
                  src={normalizeFileUrl(activeUser.avatarUrl)}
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
                title="Profilni ko'rish"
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
                title="Profilni ko'rish"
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
                title="Profilni ko'rish"
              >
                {activeGroup.name.charAt(0).toUpperCase()}
              </div>
            ))}
          <ChatHeaderInfo
            selectedUserId={selectedUserId}
            currentUser={currentUser}
            setRightOpen={setRightOpen}
            rightOpen={rightOpen}
            chatMode={chatMode}
            activeUser={activeUser}
            autoAnswerConfig={autoAnswerConfig}
            activeGroup={activeGroup}
            isCalling={callStatus === "calling" && callPeerId === activeUser?.id}
          />

          <CallActions
            activeUser={activeUser}
            incomingCall={incomingCall}
            callStatus={callStatus}
            chatMode={chatMode}
            selectedUserId={selectedUserId}
            currentUser={currentUser}
            startCall={startCall}
            activeGroup={activeGroup}
            joinableActiveGroupUserIds={joinableActiveGroupUserIds}
            socketRef={socketRef}
            selectedGroupId={selectedGroupId}
            remoteAudioRef={remoteAudioRef}
            callGroupIdRef={callGroupIdRef}
            setCallMicMuted={setCallMicMuted}
            getCallMicStream={getCallMicStream}
            applyRNNoiseFilter={applyRNNoiseFilter}
            localCallStreamRef={localCallStreamRef}
            setGroupCallParticipants={setGroupCallParticipants}
            setGroupActiveCallUsers={setGroupActiveCallUsers}
            startVAD={startVAD}
            setCallPeerId={setCallPeerId}
            setCallStatus={setCallStatus}
            setCallMinimized={setCallMinimized}
            setupGroupPeerConnection={setupGroupPeerConnection}
            stopCall={stopCall}
            deviceSettingsBtnRef={deviceSettingsBtnRef}
            showDeviceSettings={showDeviceSettings}
            enumerateAudioDevices={enumerateAudioDevices}
            setIsAutoAnswerModalOpen={setIsAutoAnswerModalOpen}
            setShowDeviceSettings={setShowDeviceSettings}
            setAutoAnswerAnchor={setAutoAnswerAnchor}
            autoAnswerConfig={autoAnswerConfig}
            hasPanelTarget={hasPanelTarget}
            isMobileViewport={isMobileViewport}
            rightOpen={rightOpen}
            setRightOpen={setRightOpen}
            onInviteToGame={() => setIsInviteDialogOpen(true)}
          />
          {showDeviceSettings && (
            <AudioSettingsPanel
              deviceSettingsRef={deviceSettingsRef}
              setShowDeviceSettings={setShowDeviceSettings}
              micVolume={micVolume}
              selectedAudioInput={selectedAudioInput}
              setSelectedAudioInput={setSelectedAudioInput}
              audioInputDevices={audioInputDevices}
              micTestStreamRef={micTestStreamRef}
              localCallStreamRef={localCallStreamRef}
              setMicVolume={setMicVolume}
              micGainNodeRef={micGainNodeRef}
              speakerVolume={speakerVolume}
              selectedAudioOutput={selectedAudioOutput}
              setSelectedAudioOutput={setSelectedAudioOutput}
              audioOutputDevices={audioOutputDevices}
              setSpeakerVolume={setSpeakerVolume}
              remoteAudioRef={remoteAudioRef}
              noiseReduction={noiseReduction}
              setNoiseReduction={setNoiseReduction}
              micFilters={micFilters}
              setMicFilters={setMicFilters}
              isMicTesting={isMicTesting}
              micTestAudioCtxRef={micTestAudioCtxRef}
              setIsMicTesting={setIsMicTesting}
              noiseReductionRef={noiseReductionRef}
              micFiltersRef={micFiltersRef}
              applyRNNoiseFilter={applyRNNoiseFilter}
            />
          )}
        </header>

        <section
          className={`messages${isSelectionMode ? " selection-active" : ""}`}
        >
          <FloatingDate key={chatKey} />
          {isLoadingOlder && <p className="messages-loading older">Oldingi xabarlar...</p>}
          {chatMode === "user" && (
            <>
              {isLoadingMessages && <p className="messages-loading">Yuklanmoqda...</p>}
              {!isLoadingMessages && (
                <MessageList
                  messages={messages}
                  isGroup={false}
                  currentUserId={currentUser.id}
                  users={users}
                  reactions={messageReactions}
                  brokenAvatarIds={brokenAvatarIds}
                  isSelectionMode={isSelectionMode}
                  selectedIds={selectedMessageIds}
                  setSelectedIds={setSelectedMessageIds}
                  onOpenMenu={setMsgContextMenu}
                  onReact={telegramUser ? () => undefined : toggleReaction}
                  onPressBotButton={pressBotButton}
                  onAskBot={askInlineBot}
                  onJumpTo={scrollToMessage}
                  onOpenImage={setLightboxUrl}
                  onOpenMention={handleMentionClick}
                  onOpenProfile={setProfileViewUser}
                  onAvatarFailed={markAvatarBroken}
                  onAnswerInvite={answerInvite}
                  onOpenGame={openInvitedGame}
                />
              )}
              {isChatOpen &&
                !isLoadingMessages &&
                messages.length === 0 &&
                (botToStart ? (
                  <BotIntro bot={botToStart} />
                ) : (
                  <EmptyChat isSaved={selectedUserId === currentUser.id} />
                ))}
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
              {isLoadingGroupMessages && <p className="messages-loading">Yuklanmoqda...</p>}
              {!isLoadingGroupMessages && (
                <MessageList
                  messages={groupMessages}
                  isGroup
                  members={activeGroup?.members}
                  currentUserId={currentUser.id}
                  users={users}
                  reactions={messageReactions}
                  brokenAvatarIds={brokenAvatarIds}
                  isSelectionMode={isSelectionMode}
                  selectedIds={selectedMessageIds}
                  setSelectedIds={setSelectedMessageIds}
                  onOpenMenu={setMsgContextMenu}
                  onReact={toggleReaction}
                  onPressBotButton={pressBotButton}
                  onAskBot={askInlineBot}
                  onJumpTo={scrollToMessage}
                  onOpenImage={setLightboxUrl}
                  onOpenMention={handleMentionClick}
                  onOpenProfile={setProfileViewUser}
                  onAvatarFailed={markAvatarBroken}
                  onAnswerInvite={answerInvite}
                  onOpenGame={openInvitedGame}
                />
              )}
              {groupTypingUserId && (
                <div className="typing-indicator-row">
                  <span className="typing-name">
                    {users.find((u) => u.id === groupTypingUserId)?.displayName ??
                      activeGroup?.members?.find((m) => m.userId === groupTypingUserId)?.user
                        ?.displayName ??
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
          {isAwayFromEnd && (
            <div className="to-end-anchor">
              <button
                type="button"
                className="to-end-btn"
                onClick={() => toEnd(true)}
                title="Oxirgi xabarga o'tish"
                aria-label={newBelow ? `${newBelow} ta yangi xabar, oxiriga o'tish` : "Oxirgi xabarga o'tish"}
              >
                {newBelow > 0 && <span className="to-end-count">{newBelow}</span>}
                <ArrowDown2 size={20} variant="Linear" color="currentColor" />
              </button>
            </div>
          )}
          <div ref={messagesEndRef} />
        </section>

        {/* ── Selection action bar ── */}
        {isSelectionMode && (
          <SelectionBar
            setShowForwardModal={setShowForwardModal}
            selectedMessageIds={selectedMessageIds}
            currentUser={currentUser}
            setSelectedMessageIds={setSelectedMessageIds}
            setIsSelectionMode={setIsSelectionMode}
            messages={messages}
            chatMode={chatMode}
            users={users}
            selectedUserId={selectedUserId}
            canDelete={
              chatMode === "user" ||
              canManageGroupMembers ||
              groupMessages.every(
                (m) => !selectedMessageIds.has(m.id) || m.senderId === currentUser.id,
              )
            }
            setDeleteModalState={setDeleteModalState}
          />
        )}

        {isInviteDialogOpen && isChatOpen && (
          <GameInviteDialog
            memberCount={
              chatMode === "group"
                ? (activeGroup?.members?.filter((member) => !member.user?.isBot).length ?? activeGroup?._count?.members)
                : undefined
            }
            onSend={(game, slots) =>
              sendInvite(
                chatMode === "group" ? { groupId: selectedGroupId } : { recipientId: selectedUserId },
                game,
                slots,
              )
            }
            onClose={() => setIsInviteDialogOpen(false)}
          />
        )}

        {/* ── Forward modal ── */}
        <ForwardModal
          isOpen={showForwardModal}
          onClose={() => {
            setShowForwardModal(false);
            // Chosen from the menu of one message, not by ticking.
            if (!isSelectionMode) setSelectedMessageIds(new Set());
          }}
          currentUser={currentUser}
          chats={forwardChats}
          selectedMessageIds={selectedMessageIds}
          onForwardComplete={() => {
            setSelectedMessageIds(new Set());
            setIsSelectionMode(false);
          }}
        />

        {botToStart ? (
          <BotStartBar
            bot={botToStart}
            restart={messages.length > 0}
            onStarted={() => setBotActive(botToStart.id, true)}
          />
        ) : blockedUser ? (
          <section className="composer blocked-bar">
            <button type="button" onClick={() => toggleBlock(blockedUser)}>
              Blokdan chiqarish
            </button>
          </section>
        ) : telegramUser && !telegramUser.telegramActive ? (
          <section className="composer muted-bar">Bu suhbat Telegram'dan uzilgan. Sozlamalar → Xavfsizlik bo'limida qayta ulang.</section>
        ) : (
        <MutedBar mutedUntil={myMutedUntil}>
        <section className="composer">
          {/* Attachment preview area */}
          {messageType === "FILE" && (
            <FileAttachments
              pendingAttachments={pendingAttachments}
              setLightboxUrl={setLightboxUrl}
              removePendingAttachment={removePendingAttachment}
              selectedFile={selectedFile}
              setMessageType={setMessageType}
              setSelectedFile={setSelectedFile}
              clearPendingAttachments={clearPendingAttachments}
            />
          )}

          {messageType === "LOCATION" && (
            <div className="composer-attach-area">
              <span>
                📍{" "}
                {locationLat && locationLng
                  ? `Joylashuv: ${Number(locationLat).toFixed(5)}, ${Number(locationLng).toFixed(5)}`
                  : "Joylashuv aniqlanmoqda..."}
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
              <span>Ovozli xabar ({voiceDurationSec}s)</span>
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
            <ScheduledBanner
              scheduledMessage={scheduledMessage}
              executeScheduledSend={executeScheduledSend}
              cancelScheduledMessage={cancelScheduledMessage}
            />
          )}

          {/* ── ACTIVE P2P TRANSFERS BANNER FOR THIS CHAT ── */}
          {chatMode === "user" &&
            selectedUserId &&
            Object.values(p2pTransfers)
              .filter((t) => t.peerUserId === selectedUserId)
              .map((t) => (
                <P2PTransferCard
                  t={t}
                  handleAcceptP2P={handleAcceptP2P}
                  handleDeclineP2P={handleDeclineP2P}
                  handleCancelP2P={handleCancelP2P}
                  handleOpenP2PFolder={handleOpenP2PFolder}
                  setP2pTransfers={setP2pTransfers}
                />
              ))}

          {/* ── REPLY / EDIT ACTION BAR ── */}
          {replyingToMessage && (
            <ReplyBar
              replyingToMessage={replyingToMessage}
              setReplyingToMessage={setReplyingToMessage}
            />
          )}

          {editingMessage && (
            <EditBar
              editingMessage={editingMessage}
              handleCancelEdit={handleCancelEdit}
            />
          )}

          {/* Main input row */}
          <div className="composer-row">
            {isRecordingVoice ? (
              <VoiceRecorderBar
                cancelVoiceRecording={cancelVoiceRecording}
                formatDuration={formatDuration}
                recordingDurationSec={recordingDurationSec}
                recordingWaveform={recordingWaveform}
                stopVoiceRecording={stopVoiceRecording}
                isSending={isSending}
              />
            ) : (
              <>
                {!telegramUser && <AttachMenu
                  composerFileInputRef={composerFileInputRef}
                  queueComposerFiles={queueComposerFiles}
                  chatMode={chatMode}
                  isWails={isWails}
                  peerIsBot={Boolean(activeUser?.isBot)}
                  handleStartP2PTransfer={handleStartP2PTransfer}
                  handleGetLocation={handleGetLocation}
                />}

                <ComposerInput
                  showMentionDropdown={showMentionDropdown}
                  mentionCandidates={mentionCandidates}
                  mentionSelectedIdx={mentionSelectedIdx}
                  insertMention={insertMention}
                  setMentionSelectedIdx={setMentionSelectedIdx}
                  showFormatBar={showFormatBar}
                  showLinkPrompt={showLinkPrompt}
                  linkInputUrl={linkInputUrl}
                  setLinkInputUrl={setLinkInputUrl}
                  applyLinkFormatting={applyLinkFormatting}
                  setShowLinkPrompt={setShowLinkPrompt}
                  setShowFormatDropdown={setShowFormatDropdown}
                  applyFormatting={applyFormatting}
                  showFormatDropdown={showFormatDropdown}
                  textareaRef={textareaRef}
                  smoothCaret={smoothCaret}
                  cursorBlink={cursorBlink}
                  messageText={messageText}
                  setShowFormatBar={setShowFormatBar}
                  handleTextChange={handleTextChange}
                  editingMessage={editingMessage}
                  handleCancelEdit={handleCancelEdit}
                  replyingToMessage={replyingToMessage}
                  setReplyingToMessage={setReplyingToMessage}
                  showEmojiPicker={showEmojiPicker}
                  setShowEmojiPicker={setShowEmojiPicker}
                  setShowMentionDropdown={setShowMentionDropdown}
                  messageType={messageType}
                  selectedFile={selectedFile}
                  pendingAttachments={pendingAttachments}
                  sendMessage={sendMessage}
                  queueComposerFiles={queueComposerFiles}
                  handleSelectEmoji={handleSelectEmoji}
                  commands={botCommands}
                  sendCommand={(text) => void sendToBot(text)}
                  sendInlineResult={async (item) => {
                    const sent = await sendInlineResult(item, replyingToMessage?.id);
                    if (sent) setReplyingToMessage(null);
                    return sent;
                  }}
                  placeholder={(keyboardOpen && keyboard?.input_field_placeholder) || undefined}
                />

                {botCommands.length > 0 && !messageText && (
                  <button
                    type="button"
                    className="composer-bot-btn"
                    title="Bot buyruqlari"
                    aria-label="Bot buyruqlari"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      handleTextChange("/");
                      textareaRef.current?.focus();
                    }}
                  >
                    <HambergerMenu size="20" variant="Linear" />
                  </button>
                )}
                {keyboard && (
                  <button
                    type="button"
                    className={`composer-bot-btn${keyboardOpen ? " active" : ""}`}
                    title="Bot klaviaturasi"
                    aria-label="Bot klaviaturasi"
                    aria-pressed={keyboardOpen}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setKeyboardOpen(!keyboardOpen)}
                  >
                    <Keyboard size="20" variant="Linear" />
                  </button>
                )}

                {messageText.trim() || messageType !== "TEXT" || telegramUser ? (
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
                    title="Xabar yuborish (o'ng tugma: vaqtini belgilash yoki ovozsiz)"
                  >
                    {isSending ? (
                      <Clock size="18" variant="Linear" />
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
                    title="Ovozli xabar: bosing yoki ushlab turing"
                  >
                    <Microphone2 size="19" variant="Bold" />
                  </button>
                )}
              </>
            )}
          </div>

          {keyboard && keyboardOpen && !isRecordingVoice && (
            <ReplyKeyboard keyboard={keyboard} onPress={(text) => void pressKeyboardButton(text)} />
          )}

          {/* ── SEND CONTEXT MENU (Right Click on Send Button) ── */}
          {showSendMenu && (
            <SendMenu
              sendMenuPos={sendMenuPos}
              setShowSendMenu={setShowSendMenu}
              setShowScheduleModal={setShowScheduleModal}
              sendMessage={sendMessage}
            />
          )}
          {token && (!networkOnline || (!isSocketConnected && hasSocketConnectedOnceRef.current)) && (
            <ConnectionWarning
              networkOnline={networkOnline}
            />
          )}
        </section>
        </MutedBar>
        )}
      </FileDropPanel>
      <MobileBottomNav
        leftOpen={leftOpen}
        isMobileChatOpen={isMobileChatOpen}
        mobileBottomTab={mobileBottomTab}
        unreadDirect={users.reduce((sum, u) => sum + (unreadCounts[u.id] ?? 0), 0)}
        unreadInGroups={groups.reduce((sum, g) => sum + (unreadCounts[g.id] ?? 0), 0)}
        setMobileBottomTab={(tab) => {
          setSettingsStart("general");
          setMobileBottomTab(tab);
        }}
      />

      {botAlert && <BotAlert {...botAlert} onClose={closeBotAlert} />}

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
            toast.success("Suhbat tarixi tozalandi");
          } catch {
            toast.error("O'chirishda xatolik yuz berdi");
          }
        }}
        onRemoveChat={async (chatId, type) => {
          if (type === "group") {
            setGroupToRemoveId(chatId);
            return;
          }
          removeChat(chatId);
        }}
        isGroupOwner={ownsGroup(contextMenu?.chatId)}
        isBlocked={users.find((u) => u.id === contextMenu?.chatId)?.isBlocked}
        onToggleBlock={
          contextMenu?.type === "user" && canBlock(users.find((u) => u.id === contextMenu.chatId))
            ? (userId) => {
                const user = users.find((u) => u.id === userId);
                if (user) toggleBlock(user);
              }
            : undefined
        }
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

      {userToBlock && (
        <ConfirmDialog
          title={`${userToBlock.displayName} bloklansinmi?`}
          description="U sizga yoza olmaydi, qo'ng'iroq qila olmaydi va onlayn ekaningizni ko'rmaydi. Yozishmalar saqlanadi."
          confirmLabel="Bloklash"
          onConfirm={() => changeBlock(userToBlock, true)}
          onClose={closeBlocking}
        />
      )}
      {groupToRemove && (
        <ConfirmDialog
          title={
            ownsGroup(groupToRemove.id)
              ? `"${groupToRemove.name}" guruhi o'chirilsinmi?`
              : `"${groupToRemove.name}" guruhidan chiqasizmi?`
          }
          description={
            ownsGroup(groupToRemove.id)
              ? "Guruh va undagi barcha xabarlar hamma a'zolar uchun o'chadi. Buni qaytarib bo'lmaydi."
              : "Guruh ro'yxatingizdan o'chadi. Qaytish uchun sizni yana qo'shishlari kerak bo'ladi."
          }
          confirmLabel={ownsGroup(groupToRemove.id) ? "O'chirish" : "Chiqish"}
          onConfirm={() => removeGroupChat(groupToRemove.id, ownsGroup(groupToRemove.id))}
          onClose={closeGroupRemoval}
        />
      )}

      {/* ── MESSAGE CONTEXT MENU ── */}
      <MessageContextMenu
        msgContextMenu={msgContextMenu}
        onClose={() => setMsgContextMenu(null)}
        onToggleReaction={telegramUser ? undefined : toggleReaction}
        onReply={handleStartReply}
        onEdit={telegramUser ? undefined : handleStartEdit}
        currentUserId={currentUser?.id}
        albumIds={menuAlbumIds}
        onForward={(messageIds) => {
          setSelectedMessageIds(new Set(messageIds));
          setShowForwardModal(true);
        }}
        onSelect={(messageIds) => {
          setSelectedMessageIds(new Set(messageIds));
          setIsSelectionMode(true);
        }}
        onDelete={(message, isGroup, messageIds) => {
          const isMine = message.senderId === currentUser?.id;
          const activePartnerName =
            users.find((u) => u.id === selectedUserId)?.displayName ||
            "suhbatdosh";
          setDeleteModalState({
            isOpen: true,
            messageIds,
            canDeleteForEveryone: isMine && !isGroup && (!telegramUser || Boolean(telegramUser.telegramActive)),
            recipientName: activePartnerName,
            isGroup,
          });
        }}
        canDeleteAnyGroupMessage={canManageGroupMembers}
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
        unmuteGroupMember={unmuteGroupMember}
        onCall={() => startCall()}
        onStopBot={(bot) =>
          void api.post(`/bots/${bot.id}/stop`).then(
            () => setBotActive(bot.id, false),
            () => toast.error("Botni to'xtatib bo'lmadi"),
          )
        }
        onBotChanged={(bot) => {
          setUsers((prev) =>
            prev.map((u) =>
              u.id === bot.id
                ? { ...u, displayName: bot.displayName, avatarUrl: bot.avatarUrl, botDescription: bot.description }
                : u,
            ),
          );
          setBrokenAvatarIds(({ [bot.id]: _, ...rest }) => rest);
        }}
        autoAnswerConfig={autoAnswerConfig}
        onToggleAutoAnswer={toggleAutoAnswerFor}
        callStatus={callStatus}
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
        rightPanelDocked={panelDocked}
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
        remoteControl={remoteControl}
        callPeerName={getCallPeerName()}
        screenRate={screenRate}
        onScreenRateChange={changeScreenRate}
        readScreenFps={readScreenFps}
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
      <audio ref={remoteScreenAudioRef} autoPlay />


      <MediaViewerHost />

      {lightboxUrl && (
        <ImageLightbox
          setLightboxUrl={setLightboxUrl}
          lightboxUrl={lightboxUrl}
          gallery={chatImages}
        />
      )}

      {/* ── CREATE GROUP DIALOG ── */}
      <CreateGroupModal
        isOpen={showCreateGroup}
        onClose={() => {
          setShowCreateGroup(false);
          setNewGroupName("");
          setNewGroupMembers([]);
        }}
        newGroupName={newGroupName}
        setNewGroupName={setNewGroupName}
        users={groupCandidates.filter((u) => u.id !== currentUser.id)}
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
        users={groupCandidates}
        addMemberIds={addMemberIds}
        setAddMemberIds={setAddMemberIds}
        onAddMembers={addMembersToGroup}
      />

      {updateDialog}

      {/* ── TELEGRAM STYLE DELETE CONFIRM MODAL ── */}
      <DeleteConfirmModal
        isOpen={Boolean(deleteModalState?.isOpen)}
        onClose={() => setDeleteModalState(null)}
        onConfirm={handleConfirmDelete}
        canDeleteForEveryone={Boolean(deleteModalState?.canDeleteForEveryone)}
        recipientName={deleteModalState?.recipientName}
        messageCount={deleteModalState?.messageIds.length || 1}
        isGroup={deleteModalState?.isGroup}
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

