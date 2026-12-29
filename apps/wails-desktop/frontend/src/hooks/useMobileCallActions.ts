import { App as CapacitorApp } from "@capacitor/app";
import { PluginListenerHandle } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { MutableRefObject, useEffect } from "react";
import { startLoop } from "../lib/sounds";
import { MOBILE_CALL_DECLINE_ACTION_ID } from "../lib/mobileNotificationIds";
import { NotificationTarget, readNotificationTarget } from "../lib/notificationTarget";
import { isNativeMobileRuntime } from "../platform/bridge";
import { ChatNotification } from "../platform/chatNotification";
import { hasNativeIncomingCall, IncomingCall } from "../platform/incomingCall";
import { CallStatus } from "../types";

type MobileCallActionsOptions = {
  isAppActiveRef: MutableRefObject<boolean>;
  clearMobileCallNotification: () => Promise<void>;
  syncActiveChatSnapshot: () => void;
  callStatusRef: MutableRefObject<CallStatus>;
  /** The reminder bot is calling; that isn't a call for callStatus. */
  reminderRingingRef: MutableRefObject<boolean>;
  pendingCallNotificationRef: MutableRefObject<{ title: string; body: string; callerName: string; } | null>;
  showMobileIncomingCallNotification: (title: string, body: string, callerName: string) => Promise<void>;
  openNotificationTarget: (target?: NotificationTarget | undefined) => void;
  declineCallRef: MutableRefObject<() => void>;
  acceptCallRef: MutableRefObject<(directCallPayload?: any) => Promise<void>>;
  pendingNativeAnswerRef: MutableRefObject<{ callerId?: string | undefined; at: number; } | null>;
};

/** Keeps Android call notifications in step with the app being open. */
export function useMobileCallActions({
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
}: MobileCallActionsOptions) {
  useEffect(() => {
    if (!isNativeMobileRuntime) {
      return;
    }

    const isRinging = () => callStatusRef.current === "ringing" || reminderRingingRef.current;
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
        if (isRinging()) {
          startLoop("incoming");
        }
      } else if (
        isRinging() &&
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

    let chatOpenHandle: PluginListenerHandle | undefined;
    ChatNotification.addListener("open", (target) => {
      openNotificationTarget(readNotificationTarget(target));
    })
      .then((handle) => {
        chatOpenHandle = handle;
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
        if (!isRinging()) {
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
      void chatOpenHandle?.remove();
    };
  }, [
    clearMobileCallNotification,
    openNotificationTarget,
    showMobileIncomingCallNotification,
    syncActiveChatSnapshot,
  ]);

  return {

  };
}
