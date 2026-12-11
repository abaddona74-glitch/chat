import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export type IncomingCallAction = "answer" | "decline" | "open";

interface IncomingCallPlugin {
  show(options: { callerName: string; isGroup?: boolean }): Promise<{ shown: boolean }>;
  hide(): Promise<void>;
  addListener(
    eventName: "callAction",
    listener: (event: { action: IncomingCallAction; callerId?: string }) => void,
  ): Promise<PluginListenerHandle>;
}

/** Native Android CallStyle notification (IncomingCallPlugin.java). */
export const IncomingCall = registerPlugin<IncomingCallPlugin>("IncomingCall");

/**
 * True only inside an APK that ships IncomingCallPlugin. Older APKs (or iOS) fall back
 * to the generic LocalNotifications call notification.
 */
export const hasNativeIncomingCall =
  Capacitor.isNativePlatform() &&
  Capacitor.getPlatform() === "android" &&
  Capacitor.isPluginAvailable("IncomingCall");
