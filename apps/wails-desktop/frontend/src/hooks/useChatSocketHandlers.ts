import { MutableRefObject, Dispatch, SetStateAction, useCallback } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { PresencePayload } from "../lib/callEvents";
import { messageMentionsUser } from "../lib/mentions";
import { TELEGRAM_CHANGED } from "../lib/telegram";
import { P2PTransferItem } from "../lib/p2p";
import { isNativeMobileRuntime, StartP2PSender, CancelP2PTransfer } from "../platform/bridge";
import { PublicUser, ChatMode, MessageType, FriendRequestItem, Message, ZeroTierNetwork, LastMessage, BotCallbackAnswer, BotKeyboard } from "../types";
import { buildMessagePreview } from "../utils/messageUtils";
import { NotificationTarget } from "../lib/notificationTarget";
import { withReaction } from "./useReactions";

type ChatSocketHandlersOptions = {
  usersRef: MutableRefObject<PublicUser[]>;
  currentUserIdRef: MutableRefObject<string>;
  fetchUsers: () => Promise<void>;
  setUsers: Dispatch<SetStateAction<PublicUser[]>>;
  setCurrentUser: Dispatch<SetStateAction<PublicUser | null>>;
  setProfileViewUser: Dispatch<SetStateAction<PublicUser | null>>;
  setTypingFromUserId: Dispatch<SetStateAction<string | null>>;
  setScheduledMessage: Dispatch<SetStateAction<{ id: string; chatMode: ChatMode; targetId: string; targetName: string; messageText: string; messageType: MessageType; selectedFile: File | null; pendingAttachments: { id: string; file: File; previewUrl: string | null; }[]; voiceBlob: Blob | null; voiceDurationSec: number | null; locationLat: string; locationLng: string; locationAccuracy: number | null; totalSec: number; remainingSec: number; silent?: boolean | undefined; } | null>>;
  setIncomingFriendRequests: Dispatch<SetStateAction<FriendRequestItem[]>>;
  setOutgoingFriendRequests: Dispatch<SetStateAction<FriendRequestItem[]>>;
  fetchFriends: () => Promise<void>;
  updateChatActivity: (chatId: string, timestamp?: string | number | undefined) => void;
  noteLastMessage: (chatId: string, message?: LastMessage | null) => void;
  editLastMessage: (chatId: string, messageId: string, change: Partial<LastMessage>) => void;
  forgetDeletedMessages: (messageIds: string[]) => boolean;
  currentUser: PublicUser | null;
  selectedUserIdRef: MutableRefObject<string>;
  isUserActiveForReads: () => Promise<boolean>;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  pendingReadSenderIdsRef: MutableRefObject<Set<string>>;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setMentionCounts: Dispatch<SetStateAction<Record<string, number>>>;
  notifyIncoming: (title: string, body: string, target?: NotificationTarget | undefined, sender?: string) => Promise<void>;
  announceInvite: (message: Message) => Promise<void>;
  isAppActiveRef: MutableRefObject<boolean>;
  isMobileChatOpenRef: MutableRefObject<boolean>;
  setMessageReactions: Dispatch<SetStateAction<Record<string, Record<string, string[]>>>>;
  setP2pTransfers: Dispatch<SetStateAction<Record<string, P2PTransferItem>>>;
  onBotKeyboard: (payload: { botId: string; keyboard: BotKeyboard | null }) => void;
  onBotCallbackAnswer: (answer: BotCallbackAnswer) => void;
};

/** Socket events of users, friends and direct messages. */
export function useChatSocketHandlers({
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
  setP2pTransfers,
  onBotKeyboard,
  onBotCallbackAnswer,
}: ChatSocketHandlersOptions) {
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

      socket.on("block:changed", ({ userId, isBlocked }: { userId: string; isBlocked: boolean }) => {
        setUsers((prev) => prev.map((user) => (user.id === userId ? { ...user, isBlocked } : user)));
        setProfileViewUser((prev) => (prev?.id === userId ? { ...prev, isBlocked } : prev));
      });

      socket.on("telegram:changed", () => {
        fetchUsers().catch(() => undefined);
        window.dispatchEvent(new Event(TELEGRAM_CHANGED));
      });

      socket.on("session:revoked", () => {
        window.dispatchEvent(
          new CustomEvent("chat:auth:expired", {
            detail: { message: "Bu qurilma hisobdan chiqarildi. Qaytadan kiring." },
          }),
        );
      });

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

      socket.on("friend:request_accepted", (payload: { friendshipId: string; user: PublicUser; viaLink?: boolean }) => {
        setIncomingFriendRequests((prev) => prev.filter((r) => r.id !== payload.friendshipId));
        setOutgoingFriendRequests((prev) => prev.filter((r) => r.id !== payload.friendshipId));
        const news = payload.viaLink ? "do'stlaringizga qo'shildi" : "do'stlik so'rovingizni qabul qildi!";
        toast.success(`${payload.user.displayName} ${news}`, {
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
        noteLastMessage(partnerId, message);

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
          if (message.gameInvite) {
            await announceInvite(message);
            return;
          }
          const senderName =
            usersRef.current.find((item) => item.id === message.senderId)
              ?.displayName ?? "Yangi xabar";
          const body = buildMessagePreview(message);
          await notifyIncoming(senderName, body, {
            chatMode: "user",
            userId: message.senderId,
            messageId: message.id,
          });
        }
      });

      socket.on("messages:deleted", (payload: { messageIds: string[] }) => {
        const deletedSet = new Set(payload.messageIds);
        setMessages((prev) => prev.filter((m) => !deletedSet.has(m.id)));
        if (forgetDeletedMessages(payload.messageIds)) {
          fetchUsers().catch(() => undefined);
        }
      });

      socket.on("bot:keyboard", onBotKeyboard);
      socket.on("bot:callback-answer", onBotCallbackAnswer);

      socket.on("message:edited", (updated: Message) => {
        editLastMessage(
          updated.senderId === currentUserIdRef.current ? updated.recipientId : updated.senderId,
          updated.id,
          { text: updated.text },
        );
        setMessages((prev) =>
          prev.map((m) =>
            m.id === updated.id
              ? { ...m, text: updated.text, editedAt: updated.editedAt, replyMarkup: updated.replyMarkup }
              : m,
          ),
        );
      });

      // A file from Telegram has come: until then a text stood for it.
      socket.on("message:file", ({ id, chatId, ...file }: Partial<Message> & { id: string; chatId: string }) => {
        editLastMessage(chatId, id, file);
        setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...file } : m)));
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

          // Read here or on another device: the badge goes everywhere.
          const readFrom = payload.fromSenderId;
          if (readFrom) {
            setUnreadCounts((prev) => {
              if (!prev[readFrom]) return prev;
              const { [readFrom]: _, ...others } = prev;
              return others;
            });
          }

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

      // Servers before 2.3.79 did not tell when a reaction was taken back.
      const applyReaction = (payload: {
        messageId: string;
        userId: string;
        emoji: string;
        active?: boolean;
      }) => {
        if (!payload?.messageId || !payload?.emoji) return;
        const { messageId, userId, emoji, active = true } = payload;
        setMessageReactions((prev) => withReaction(prev, messageId, userId, emoji, active));
      };
      socket.on("message:react", applyReaction);
      socket.on("group:message:react", applyReaction);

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
          toast("ZeroTier P2P uzatish bekor qilindi.");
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

  return {
    attachChatHandlers,
  };
}
