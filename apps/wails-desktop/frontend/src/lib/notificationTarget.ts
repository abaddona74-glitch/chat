export type NotificationTarget =
  | ({ chatMode: "user"; userId: string } & NotificationKind)
  | ({ chatMode: "group"; groupId: string } & NotificationKind);

/** What can be answered in the popup itself. */
type NotificationKind = { kind?: "incoming-call"; inviteId?: undefined } | { kind: "game-invite"; inviteId: string };

/** What the desktop popup shows besides its text. */
export type NotificationLook = { chatName: string; avatarUrl?: string; tint: string; sender?: string };

export type DesktopInlineNotification = {
  id: string;
  title: string;
  body: string;
  target?: NotificationTarget;
};

export function readNotificationTarget(
  extra: unknown,
): NotificationTarget | undefined {
  if (!extra || typeof extra !== "object") {
    return undefined;
  }

  const data = extra as Record<string, unknown>;
  if (
    data.chatMode === "user" &&
    typeof data.userId === "string" &&
    data.userId.trim()
  ) {
    return { chatMode: "user", userId: data.userId };
  }
  if (
    data.chatMode === "group" &&
    typeof data.groupId === "string" &&
    data.groupId.trim()
  ) {
    return { chatMode: "group", groupId: data.groupId };
  }

  return undefined;
}
