import { MutableRefObject, Dispatch, SetStateAction, useRef, useCallback } from "react";
import { NotificationTarget, DesktopInlineNotification } from "../lib/notificationTarget";
import { ShowCustomToast, ShowOSNotification, isNativeMobileRuntime } from "../platform/bridge";
import { ChatMode, MobileBottomTab } from "../types";

type IncomingNotificationsOptions = {
  isWails: boolean;
  notificationAudioCtxRef: MutableRefObject<AudioContext | null>;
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
  notificationAudioCtxRef,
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
    [isWails, showMobileMessageNotification],
  );

  return {
    notifyIncoming,
    openNotificationTarget,
    syncActiveChatSnapshot,
  };
}
