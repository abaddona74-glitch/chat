import type { DragEvent } from "react";
import { DirectNormal } from "iconsax-react";
import type { Group, PublicUser } from "../../types";
import {
  avatarTint,
  formatLastSeen,
  getInitialLetter,
  hasUsableAvatar,
  normalizeFileUrl,
} from "../../utils/formatters";

export type UnifiedChatItem =
  | { kind: "user"; id: string; user: PublicUser }
  | { kind: "group"; id: string; group: Group };

type ChatListItemProps = {
  item: UnifiedChatItem;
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

function UserSummary({ user, avatarBroken, onAvatarFailed }: { user: PublicUser; avatarBroken: boolean; onAvatarFailed: () => void }) {
  const hasPhoto = hasUsableAvatar(user.avatarUrl) && !avatarBroken;
  return (
    <>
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
      <div className="user-meta">
        <div className="user-name-row">
          <span className="user-display-name">{user.displayName}</span>
        </div>
        <small>
          {!user.isOnline
            ? formatLastSeen(user.lastSeenAt)
            : user.statusText
              ? `online • ${user.statusText}`
              : "online"}
        </small>
      </div>
    </>
  );
}

function GroupSummary({ group }: { group: Group }) {
  return (
    <>
      <div className="user-avatar group-avatar">
        {group.avatarUrl ? (
          <img src={normalizeFileUrl(group.avatarUrl) ?? ""} alt="" className="user-avatar-img" />
        ) : (
          group.name.charAt(0).toUpperCase()
        )}
      </div>
      <div className="user-meta">
        <span>{group.name}</span>
        <small>{group._count?.members ?? group.members?.length ?? 0} members</small>
      </div>
    </>
  );
}

/** One row of the sidebar: a direct chat or a group. */
export function ChatListItem({
  item,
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
      {pinned && (
        <span className="pin-badge">
          <DirectNormal size={11} variant="Linear" />
        </span>
      )}
      {item.kind === "user" ? (
        <UserSummary user={item.user} avatarBroken={avatarBroken} onAvatarFailed={onAvatarFailed} />
      ) : (
        <GroupSummary group={item.group} />
      )}
      {unread > 0 && <span className="unread-badge">{unread}</span>}
      {mentioned && <span className="mention-notify-badge">@</span>}
    </button>
  );
}
