import { LocalNotifications } from "@capacitor/local-notifications";
import { MutableRefObject, useRef, useCallback, useEffect } from "react";
import { stopRingtone } from "../lib/callSounds";
import { MOBILE_CALL_ACTION_TYPE_ID, MOBILE_CALL_ACCEPT_ACTION_ID, MOBILE_CALL_DECLINE_ACTION_ID, MOBILE_CALL_CHANNEL_ID, MOBILE_MESSAGE_CHANNEL_ID, MOBILE_UPDATE_CHANNEL_ID, MOBILE_CALL_NOTIFICATION_ID } from "../lib/mobileNotificationIds";
import { NotificationTarget } from "../lib/notificationTarget";
import { isNativeMobileRuntime } from "../platform/bridge";
import { hasNativeIncomingCall, IncomingCall } from "../platform/incomingCall";
import { CallStatus } from "../types";

type MobileNotificationsOptions = {
  pendingCallNotificationRef: MutableRefObject<{ title: string; body: string; callerName: string; } | null>;
  isAppActiveRef: MutableRefObject<boolean>;
  callStatusRef: MutableRefObject<CallStatus>;
};

/** Android notifications for calls, messages and updates. */
export function useMobileNotifications({
  pendingCallNotificationRef,
  isAppActiveRef,
  callStatusRef,
}: MobileNotificationsOptions) {
  const mobileCallNotificationsReadyRef = useRef(false);
  const mobileMessageNotificationIdRef = useRef(300000);
  const mobileUpdateNotificationIdRef = useRef(910000);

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
              { id: MOBILE_CALL_ACCEPT_ACTION_ID, title: "Javob berish" },
              { id: MOBILE_CALL_DECLINE_ACTION_ID, title: "Rad etish" },
            ],
          },
        ],
      });

      await LocalNotifications.createChannel({
        id: MOBILE_CALL_CHANNEL_ID,
        name: "Kiruvchi qo'ng'iroqlar",
        description: "Kiruvchi qo'ng'iroq bildirishnomalari",
        importance: 5,
        visibility: 1,
        vibration: true,
        sound: "incoming_call.wav",
      });

      await LocalNotifications.createChannel({
        id: MOBILE_MESSAGE_CHANNEL_ID,
        name: "Xabarlar",
        description: "Yangi xabar bildirishnomalari",
        importance: 4,
        visibility: 1,
        vibration: true,
      });

      await LocalNotifications.createChannel({
        id: MOBILE_UPDATE_CHANNEL_ID,
        name: "Yangilanishlar",
        description: "Ilova yangilanishi bildirishnomalari",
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

  return {
    clearMobileCallNotification,
    showMobileIncomingCallNotification,
    showMobileMessageNotification,
    showMobileUpdateNotification,
  };
}
