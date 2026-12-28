import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";

interface ChatNotificationPlugin {
  show(options: {
    title: string;
    body: string;
    chatMode?: "user" | "group";
    chatId?: string;
    messageId?: string;
    avatarUrl?: string;
  }): Promise<void>;
  addListener(eventName: "open", listener: (target: unknown) => void): Promise<PluginListenerHandle>;
}

/** Android message notification with the chat's photo (ChatNotificationPlugin.java). */
export const ChatNotification = registerPlugin<ChatNotificationPlugin>("ChatNotification");
