import { MutableRefObject, Dispatch, SetStateAction, useRef, useCallback } from "react";
import { NotificationTarget, NotificationLook, DesktopInlineNotification } from "../lib/notificationTarget";
import { ShowCustomToast, ShowOSNotification, isNativeMobileRuntime } from "../platform/bridge";
import { ChatMode, Group, MobileBottomTab, PublicUser } from "../types";
import { avatarTint, hasUsableAvatar, normalizeFileUrl } from "../utils/formatters";
import { playSound } from "../lib/sounds";
import { closeMediaViewer } from "../components/media/mediaViewerStore";

/** A message to scroll to when its chat ("user:id" or "group:id") is on the screen. */
export type MessageToShow = { chatKey: string; id: string };

type IncomingNotificationsOptions = {
  isWails: boolean;
  users: PublicUser[];
  groups: Group[];
  showMobileMessageNotification: (title: string, body: string, target?: NotificationTarget | undefined, avatarUrl?: string) => Promise<void>;
  setChatMode: Dispatch<SetStateAction<ChatMode>>;
  setSelectedUserId: Dispatch<SetStateAction<string>>;
  setSelectedGroupId: Dispatch<SetStateAction<string>>;
  setMobileBottomTab: Dispatch<SetStateAction<MobileBottomTab>>;
  isMobileViewport: boolean;
  setIsMobileChatOpen: Dispatch<SetStateAction<boolean>>;
  token: string | null;
  appLocked: boolean;
  chatMode: ChatMode;
  selectedUserIdRef: MutableRefObject<string>;
  fetchMessages: (otherUserId: string) => Promise<void>;
  selectedGroupIdRef: MutableRefObject<string>;
  fetchGroupMessages: (groupId: string) => Promise<void>;
  setLightboxUrl: Dispatch<SetStateAction<string | null>>;
  setMessageToShow: Dispatch<SetStateAction<MessageToShow | null>>;
};

/** Shows message notifications and opens the chat they point to. */
export function useIncomingNotifications({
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
}: IncomingNotificationsOptions) {
  const lastDesktopNotifSoundAtRef = useRef(0);
  const chatsRef = useRef({ users, groups });
  chatsRef.current = { users, groups };

  const openNotificationTarget = useCallback(
    (target?: NotificationTarget) => {
      if (!target) return;
      // A video or photo on the whole window would hide the chat.
      closeMediaViewer();
      setLightboxUrl(null);

      const isUser = target.chatMode === "user";
      const chatId = isUser ? target.userId : target.groupId;
      const wasOpen = (isUser ? selectedUserIdRef : selectedGroupIdRef).current === chatId;
      setChatMode(target.chatMode);
      setSelectedUserId(isUser ? chatId : "");
      setSelectedGroupId(isUser ? "" : chatId);
      setMobileBottomTab("chats");
      if (isMobileViewport) setIsMobileChatOpen(true);

      const { messageId } = target;
      if (!messageId) return;
      const show = () => setMessageToShow({ chatKey: `${target.chatMode}:${chatId}`, id: messageId });
      if (wasOpen && !document.getElementById(`msg-${messageId}`)) {
        // It came while the phone kept the app asleep, so the open chat doesn't have it yet.
        void (isUser ? fetchMessages : fetchGroupMessages)(chatId).catch(() => undefined).then(show);
      } else {
        show();
      }
    },
    [isMobileViewport, fetchMessages, fetchGroupMessages],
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

  const notifyIncoming = useCallback(
    async (
      title: string,
      body: string,
      target?: DesktopInlineNotification["target"],
      sender?: string,
    ) => {
      // Named after the chat it comes from: the group, with who wrote, or the person.
      const group =
        target?.chatMode === "group"
          ? chatsRef.current.groups.find((item) => item.id === target.groupId)
          : undefined;
      const person =
        target?.chatMode === "user"
          ? chatsRef.current.users.find((item) => item.id === target.userId)
          : undefined;
      const heading = group?.name ?? title;
      const chat = group ?? person;
      const look: NotificationLook | undefined = chat && {
        chatName: group?.name ?? person!.displayName,
        avatarUrl: hasUsableAvatar(chat.avatarUrl) ? normalizeFileUrl(chat.avatarUrl) : undefined,
        tint: avatarTint(chat.id),
        sender: group && sender,
      };
      if (isWails) {
        // Messages that arrive together sound once.
        const now = Date.now();
        if (now - lastDesktopNotifSoundAtRef.current > 900) {
          lastDesktopNotifSoundAtRef.current = now;
          playSound(target?.kind === "game-invite" ? "invite" : "receive");
        }
        const plainBody = look?.sender ? `${look.sender}: ${body}` : body;
        ShowCustomToast(heading, body, target && { ...target, look }).catch(() => {
          ShowOSNotification(heading, plainBody).catch(() => { });
        });
        return;
      }

      if (isNativeMobileRuntime) {
        await showMobileMessageNotification(heading, look?.sender ? `${look.sender}: ${body}` : body, target, look?.avatarUrl);
      }
    },
    [isWails, showMobileMessageNotification],
  );

  return {
    notifyIncoming,
    openNotificationTarget,
    syncActiveChatSnapshot,
  };
}
