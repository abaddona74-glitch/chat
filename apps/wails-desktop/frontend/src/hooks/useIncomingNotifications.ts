import { MutableRefObject, Dispatch, SetStateAction, useRef, useCallback } from "react";
import { NotificationTarget, DesktopInlineNotification } from "../lib/notificationTarget";
import { ShowCustomToast, ShowOSNotification, isNativeMobileRuntime } from "../platform/bridge";
import { ChatMode, MobileBottomTab } from "../types";
import { playSound } from "../lib/sounds";

type IncomingNotificationsOptions = {
  isWails: boolean;
  showMobileMessageNotification: (title: string, body: string, target?: NotificationTarget | undefined) => Promise<void>;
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
    ) => {
      if (isWails) {
        // Messages that arrive together sound once.
        const now = Date.now();
        if (now - lastDesktopNotifSoundAtRef.current > 900) {
          lastDesktopNotifSoundAtRef.current = now;
          playSound("receive");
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
    [isWails, showMobileMessageNotification],
  );

  return {
    notifyIncoming,
    openNotificationTarget,
    syncActiveChatSnapshot,
  };
}
