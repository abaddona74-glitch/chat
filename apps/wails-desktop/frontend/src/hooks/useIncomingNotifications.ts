import { MutableRefObject, Dispatch, SetStateAction, useRef, useCallback } from "react";
import { NotificationTarget, NotificationLook, DesktopInlineNotification } from "../lib/notificationTarget";
import { ShowCustomToast, ShowOSNotification, isNativeMobileRuntime } from "../platform/bridge";
import { ChatMode, Group, MobileBottomTab, PublicUser } from "../types";
import { avatarTint, hasUsableAvatar, normalizeFileUrl } from "../utils/formatters";
import { playSound } from "../lib/sounds";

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
}: IncomingNotificationsOptions) {
  const lastDesktopNotifSoundAtRef = useRef(0);
  const chatsRef = useRef({ users, groups });
  chatsRef.current = { users, groups };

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
