import { PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { Dispatch, SetStateAction, useEffect } from "react";
import { api } from "../lib/api";
import { MOBILE_PUSH_TOKEN_KEY } from "../lib/mobileNotificationIds";
import { isNativeMobileRuntime, CheckForUpdate } from "../platform/bridge";
import { PublicUser } from "../types";

type MobilePushOptions = {
  token: string | null;
  currentUser: PublicUser | null;
  setUpdateAvailable: Dispatch<SetStateAction<{ newVersion: string; notes: string; } | null>>;
  showMobileUpdateNotification: (title: string, body: string) => Promise<void>;
};

/** Registers this Android device for push notifications. */
export function useMobilePush({
  token,
  currentUser,
  setUpdateAvailable,
  showMobileUpdateNotification,
}: MobilePushOptions) {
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

            const title = notification.title || "Yangi versiya chiqdi";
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

  return {

  };
}
