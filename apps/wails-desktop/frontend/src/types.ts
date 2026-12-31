export type MessageType = "TEXT" | "FILE" | "LOCATION" | "VOICE";

export type ZeroTierNetwork = {
  id: string;
  name: string;
  ip: string;
  status?: string;
  type?: string;
  assignedAddresses?: string[];
};

/** The part of a message the chat list shows. */
export type LastMessage = {
  id: string;
  senderId: string;
  type: MessageType;
  text?: string | null;
  fileName?: string | null;
  fileMime?: string | null;
  isService?: boolean;
  createdAt: string;
};

export type MessageReaction = { emoji: string; userId: string };

/** A message found by its words, in any chat. */
export type FoundMessage = {
  id: string;
  chatMode: "user" | "group";
  chatId: string;
  senderId: string;
  /** Only for groups. */
  senderName: string | null;
  text: string;
  createdAt: string;
};

export type PublicUser = {
  id: string;
  email: string;
  displayName: string;
  username?: string | null;
  avatarUrl?: string | null;
  isTwoFAEnabled?: boolean;
  isEmailVerified?: boolean;
  statusText?: string | null;
  statusEmoji?: string | null;
  lastSeenAt?: string | null;
  isOnline?: boolean;
  /** The current user has blocked this person. */
  isBlocked?: boolean;
  clientType?: string | null;
  clientVersion?: string | null;
  lastMessageAt?: string | null;
  lastMessage?: LastMessage | null;
  /** Messages from this person not read yet, as counted by the server. */
  unreadCount?: number;
  zerotierNetworks?: ZeroTierNetwork[] | null;
  isBot?: boolean;
  /** Not an account here but a person in Telegram; only text goes there. */
  isTelegram?: boolean;
  /** For people from Telegram: they can still be written to. */
  telegramActive?: boolean;
  /** For bots: this user has started it and has not stopped it since. */
  botActive?: boolean;
  botDescription?: string | null;
  botCommands?: BotCommand[];
  botKeyboard?: BotKeyboard | null;
  /** For bots among a group's members. */
  bot?: { commands: BotCommand[] | null; readAllSince: string | null } | null;
  friendshipId?: string | null;
  friendshipStatus?: "NONE" | "FRIENDS" | "PENDING_SENT" | "PENDING_RECEIVED";
};

export type FriendshipStatus = "NONE" | "FRIENDS" | "PENDING_SENT" | "PENDING_RECEIVED";

export type FriendRequestItem = {
  id: string;
  createdAt: string;
  user: PublicUser;
};

export type BotCommand = { command: string; description: string };

/** Put by a bot under the composer: a button sends its text. */
export type BotKeyboard = {
  keyboard: string[][];
  one_time_keyboard: boolean;
  input_field_placeholder?: string;
};

/** Exactly one of the last three is set. */
export type BotInlineButton = {
  text: string;
  url?: string;
  callback_data?: string;
  copy_text?: { text: string };
};

/** One thing an inline bot offers to send. */
export type InlineResult = {
  id: string;
  kind: string;
  title: string | null;
  description: string | null;
  imageUrl: string | null;
};

export type BotCallbackAnswer = { queryId: string; text: string | null; showAlert: boolean };

export type GameAnswer = "YES" | "SOON" | "NO";

/** "Shall we play?" sent as a message. */
export type GameInvite = {
  id: string;
  game: string;
  /** Set when Steam can start the game. */
  steamAppId?: number | null;
  /** How many players are wanted, the sender included. Groups only. */
  slots?: number | null;
  expiresAt: string;
  answers: { userId: string; answer: GameAnswer }[];
};

export type Message = {
  id: string;
  senderId: string;
  recipientId: string;
  type: MessageType;
  text?: string | null;
  fileUrl?: string | null;
  thumbUrl?: string | null;
  fileName?: string | null;
  fileMime?: string | null;
  fileSize?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  durationSec?: number | null;
  replyToId?: string | null;
  replyTo?: Partial<Message> | null;
  /** Buttons under a bot's message. */
  replyMarkup?: { inline_keyboard: BotInlineButton[][] } | null;
  /** Username of the inline bot this came from. */
  viaBot?: string | null;
  editedAt?: string | null;
  readAt?: string | null;
  seenAt?: string | null;
  deletedForSender?: boolean;
  deletedForRecipient?: boolean;
  createdAt: string;
  isPending?: boolean;
  reactions?: MessageReaction[];
  gameInvite?: GameInvite | null;
};

export type GroupRole = "OWNER" | "ADMIN" | "MEMBER";

export type Group = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  members?: GroupMember[];
  _count?: { members: number };
  lastMessage?: LastMessage | null;
  unreadCount?: number;
};

export type GroupMember = {
  id: string;
  groupId: string;
  userId: string;
  role: GroupRole;
  joinedAt: string;
  /** Until then the member only reads; year 9999 means until someone lifts it. */
  mutedUntil?: string | null;
  user?: PublicUser;
};

export type GroupMessage = {
  id: string;
  groupId: string;
  senderId: string;
  type: MessageType;
  text?: string | null;
  fileUrl?: string | null;
  thumbUrl?: string | null;
  fileName?: string | null;
  fileMime?: string | null;
  fileSize?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  durationSec?: number | null;
  replyToId?: string | null;
  replyTo?: Partial<GroupMessage> | null;
  /** "Someone joined" and the like. */
  isService?: boolean;
  reactions?: MessageReaction[];
  gameInvite?: GameInvite | null;
  replyMarkup?: Message["replyMarkup"];
  viaBot?: string | null;
  editedAt?: string | null;
  createdAt: string;
  sender?: PublicUser;
  seenBy?: GroupMessageSeen[];
  isPending?: boolean;
};

export type GroupMessageSeen = {
  id: string;
  messageId: string;
  userId: string;
  seenAt: string;
  user?: PublicUser;
};

export type CallStatus = "idle" | "calling" | "ringing" | "in-call";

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

export type UpdateHistoryEntry = {
  version: string;
  notes: string;
  releasedAt: string;
  isLatest: boolean;
};

export type AutoAnswerVoice =
  | "en-US-BrianMultilingualNeural"
  | "en-US-AvaMultilingualNeural"
  | "uz-UZ-SardorNeural"
  | "uz-UZ-MadinaNeural"
  | "en-US-AndrewMultilingualNeural"
  | "en-US-EmmaMultilingualNeural"
  | (string & {});

export type AutoAnswerConfig = {
  enabled: boolean;
  mode: "all" | "selected";
  selectedUserIds: string[];
  delaySeconds: number;
  /** A computer voice that reads greetingText, or the user's own recording on repeat. */
  source: "tts" | "recording";
  voice: AutoAnswerVoice;
  greetingText: string;
  sendChatMessage: boolean;
  hangupAfterGreeting: boolean;
};

export type ChatMode = "user" | "group" | "saved";

export type SidebarTab = "all" | "contacts" | "groups" | "telegram" | "unread";

export type MobileBottomTab = "chats" | "groups" | "settings" | "profile";

export type UploadResponse = {
  url: string;
  fileName: string;
  fileMime: string;
  fileSize: number;
};

export type PendingAttachment = {
  id: string;
  file: File;
  previewUrl: string | null;
};
