import { BotBadge, TelegramBadge } from "./BotParts";
import type { DragEvent } from "react";
import { DirectNormal } from "iconsax-react";
import type { Group, LastMessage, PublicUser } from "../../types";
import {
  avatarTint,
  formatLastSeen,
  getInitialLetter,
  hasUsableAvatar,
  normalizeFileUrl,
} from "../../utils/formatters";
import { chatListTime, chatPreview, plainText } from "../../utils/chatPreview";

export type UnifiedChatItem =
  | { kind: "user"; id: string; user: PublicUser }
  | { kind: "group"; id: string; group: Group };

type ChatListItemProps = {
  item: UnifiedChatItem;
  lastMessage?: LastMessage;
  /** Text typed in this chat but not sent. */
  draft?: string;
  currentUserId: string;
  active: boolean;
  pinned: boolean;
  dragging: boolean;
  dragOver: boolean;
  unread: number;
  mentioned: boolean;
  avatarBroken: boolean;
  onOpen: () => void;
  onMenu: (x: number, y: number) => void;
  onAvatarFailed: () => void;
  onDragStart: () => void;
  onDragOver: (e: DragEvent) => void;
  onDragLeave: (e: DragEvent) => void;
  onDrop: () => void;
  onDragEnd: () => void;
};

function UserAvatar({ user, avatarBroken, onAvatarFailed }: { user: PublicUser; avatarBroken: boolean; onAvatarFailed: () => void }) {
  const hasPhoto = hasUsableAvatar(user.avatarUrl) && !avatarBroken;
  return (
    <div className="user-avatar" style={hasPhoto ? undefined : { background: avatarTint(user.id) }}>
      {hasPhoto ? (
        <img
          src={normalizeFileUrl(user.avatarUrl)}
          alt=""
          className="user-avatar-img"
          onError={onAvatarFailed}
        />
      ) : (
        getInitialLetter(user.displayName)
      )}
      {user.isOnline && <span className="online-dot" />}
    </div>
  );
}

function GroupAvatar({ group }: { group: Group }) {
  return (
    <div className="user-avatar group-avatar">
      {group.avatarUrl ? (
        <img src={normalizeFileUrl(group.avatarUrl) ?? ""} alt="" className="user-avatar-img" />
      ) : (
        group.name.charAt(0).toUpperCase()
      )}
    </div>
  );
}

/** Second line of the row: the last message, or the status when there is none. */
function subtitleOf(
  item: UnifiedChatItem,
  lastMessage: LastMessage | undefined,
  currentUserId: string,
): string {
  if (item.kind === "group") {
    const { group } = item;
    if (!lastMessage) return `${group._count?.members ?? group.members?.length ?? 0} a'zo`;
    const sender = group.members?.find((m) => m.userId === lastMessage.senderId)?.user;
    return chatPreview(lastMessage, currentUserId, sender?.displayName.split(" ")[0]);
  }
  const { user } = item;
  if (lastMessage) return chatPreview(lastMessage, currentUserId);
  if (user.isBot) return user.username ? `@${user.username}` : "";
  if (user.isTelegram) return "Telegram orqali";
  if (!user.isOnline) return formatLastSeen(user.lastSeenAt);
  return user.statusText ? `onlayn • ${user.statusText}` : "onlayn";
}

/** "Qoralama: …" when there is unsent text, otherwise the usual line. */
export function DraftPreview({ text, fallback }: { text?: string; fallback: string }) {
  const draft = plainText(text ?? "");
  if (!draft) return <>{fallback}</>;
  return (
    <>
      <span className="draft-label">Qoralama: </span>
      {draft}
    </>
  );
}

/** One row of the sidebar: a direct chat or a group. */
export function ChatListItem({
  item,
  lastMessage,
  draft,
  currentUserId,
  active,
  pinned,
  dragging,
  dragOver,
  unread,
  mentioned,
  avatarBroken,
  onOpen,
  onMenu,
  onAvatarFailed,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: ChatListItemProps) {
  return (
    <button
      className={`user-item${active ? " active" : ""}${pinned ? " pinned" : ""}${dragging ? " dragging" : ""}${dragOver ? " drag-over" : ""}`}
      onClick={onOpen}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(e.clientX, e.clientY);
      }}
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
      onDragEnd={onDragEnd}
    >
      {item.kind === "user" ? (
        <UserAvatar user={item.user} avatarBroken={avatarBroken} onAvatarFailed={onAvatarFailed} />
      ) : (
        <GroupAvatar group={item.group} />
      )}
      <div className="user-meta">
        <div className="user-name-row">
          <span className="user-display-name">
            {item.kind === "user" ? item.user.displayName : item.group.name}
            {item.kind === "user" && item.user.isBot && <BotBadge />}
            {item.kind === "user" && item.user.isTelegram && <TelegramBadge />}
          </span>
          <span className="user-item-side">
            {pinned && <DirectNormal size={13} variant="Linear" color="currentColor" />}
            {lastMessage && (
              <time dateTime={lastMessage.createdAt}>{chatListTime(lastMessage.createdAt)}</time>
            )}
          </span>
        </div>
        <div className="user-preview-row">
          <small>
            <DraftPreview
              text={active ? undefined : draft}
              fallback={subtitleOf(item, lastMessage, currentUserId)}
            />
          </small>
          {mentioned && <span className="mention-notify-badge">@</span>}
          {unread > 0 && <span className="unread-badge">{unread}</span>}
        </div>
      </div>
    </button>
  );
}
