import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { createPortal } from "react-dom";
import { Camera, Crown1, Edit2, Gallery, MessageEdit, More, Trash, UserAdd, UserMinus } from "iconsax-react";
import type { Group, GroupMember, GroupRole, PublicUser } from "../../types";
import {
  avatarTint,
  formatLastSeen,
  getInitialLetter,
  hasUsableAvatar,
  mutedUntilLabel,
  normalizeFileUrl,
} from "../../utils/formatters";
import { BotBadge } from "./BotParts";
import type { RightPanelProps } from "./RightPanel";

const ROLE_ORDER: Record<GroupRole, number> = { OWNER: 0, ADMIN: 1, MEMBER: 2 };
const MENU_WIDTH = 210;
const MENU_ROW = 36;

type MenuItem = { label: string; icon: JSX.Element; danger?: boolean; onSelect: () => void };
type Menu = { x: number; y: number; items: MenuItem[] };

/** Mirrors the server's readsEverything: members should know who reads them. */
const botReads = ({ role, joinedAt, user }: GroupMember) =>
  role === "ADMIN" || (user?.bot?.readAllSince && joinedAt >= user.bot.readAllSince)
    ? "barcha xabarlarni o'qiydi"
    : "faqat o'ziga yozilganini o'qiydi";

/** Group half of the right panel: photo, name and members. */
export function GroupPanel({
  group,
  currentUser,
  users,
  brokenAvatarIds,
  setBrokenAvatarIds,
  setLightboxUrl,
  setProfileViewUser,
  canManageGroupMembers,
  canAssignGroupAdmins,
  myGroupRole,
  setShowEditGroup,
  setShowAddGroupMembers,
  setAddMemberIds,
  removeGroupAvatar,
  handleGroupAvatarChange,
  updateGroupMemberRole,
  kickGroupMember,
  unmuteGroupMember,
}: { group: Group } & Pick<
  RightPanelProps,
  | "currentUser"
  | "users"
  | "brokenAvatarIds"
  | "setBrokenAvatarIds"
  | "setLightboxUrl"
  | "setProfileViewUser"
  | "canManageGroupMembers"
  | "canAssignGroupAdmins"
  | "myGroupRole"
  | "setShowEditGroup"
  | "setShowAddGroupMembers"
  | "setAddMemberIds"
  | "removeGroupAvatar"
  | "handleGroupAvatarChange"
  | "updateGroupMemberRole"
  | "kickGroupMember"
  | "unmuteGroupMember"
>) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<Menu | null>(null);

  useEffect(() => setMenu(null), [group.id]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  const openMenu = (e: MouseEvent<HTMLElement>, items: MenuItem[]) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const height = items.length * MENU_ROW + 2;
    const below = r.bottom + 4;
    setMenu({
      items,
      x: Math.max(8, Math.min(r.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8)),
      y: below + height > window.innerHeight - 8 ? Math.max(8, r.top - height - 4) : below,
    });
  };

  const isOnline = (user?: PublicUser) => user?.id === currentUser?.id || Boolean(user?.isOnline);
  const members = (group.members ?? [])
    // The live list knows who is online; the group only stores a snapshot.
    .map((m) => ({ ...m, reads: m.user?.isBot ? botReads(m) : null, user: users.find((u) => u.id === m.userId) ?? m.user }))
    .sort(
      (a, b) =>
        ROLE_ORDER[a.role] - ROLE_ORDER[b.role] ||
        Number(isOnline(b.user)) - Number(isOnline(a.user)) ||
        (a.user?.displayName ?? "").localeCompare(b.user?.displayName ?? ""),
    );
  const count = group._count?.members ?? members.length;
  const online = members.filter((m) => isOnline(m.user)).length;

  const photo = group.avatarUrl ? normalizeFileUrl(group.avatarUrl) : undefined;
  const pickPhoto = () => photoInputRef.current?.click();

  const memberActions = (userId: string, role: GroupRole, name: string, isBot: boolean, muted: boolean): MenuItem[] => {
    if (userId === currentUser?.id || role === "OWNER") return [];
    const items: MenuItem[] = [];
    if (muted && canManageGroupMembers) {
      items.push({
        label: "Yozishga ruxsat berish",
        icon: <MessageEdit size={18} variant="Linear" color="currentColor" />,
        onSelect: () => void unmuteGroupMember(userId),
      });
    }
    if (canAssignGroupAdmins) {
      items.push({
        label: role === "ADMIN" ? "Adminlikdan olish" : "Admin qilish",
        icon: <Crown1 size={18} variant="Linear" color="currentColor" />,
        onSelect: () => {
          const promote = role !== "ADMIN";
          if (
            promote &&
            isBot &&
            !window.confirm(
              `${name} admin qilinsinmi? U barcha xabarlarni o'qiydi, ularni o'chira oladi va a'zolarning yozishini cheklay oladi va ularni guruhdan chiqara oladi.`,
            )
          ) {
            return;
          }
          void updateGroupMemberRole(userId, promote ? "ADMIN" : "MEMBER");
        },
      });
    }
    if (myGroupRole === "OWNER" || (myGroupRole === "ADMIN" && role === "MEMBER")) {
      items.push({
        label: "Guruhdan chiqarish",
        icon: <UserMinus size={18} variant="Linear" color="currentColor" />,
        danger: true,
        onSelect: () => {
          if (window.confirm(`${name} guruhdan chiqarilsinmi?`)) void kickGroupMember(userId);
        },
      });
    }
    return items;
  };

  return (
    <>
      <div className="right-profile">
        <div className="pf-photo gp-photo">
          {photo ? (
            <button
              type="button"
              className="pf-avatar"
              onClick={() => setLightboxUrl(photo)}
              aria-label="Guruh rasmini ochish"
            >
              <img src={photo} alt="" />
            </button>
          ) : (
            <div className="pf-avatar group-avatar">{getInitialLetter(group.name)}</div>
          )}
          {canManageGroupMembers && (
            <button
              type="button"
              className="pf-photo-edit"
              title="Guruh rasmini almashtirish"
              aria-label="Guruh rasmini almashtirish"
              onClick={(e) =>
                photo
                  ? openMenu(e, [
                      {
                        label: "Rasmni almashtirish",
                        icon: <Gallery size={18} variant="Linear" color="currentColor" />,
                        onSelect: pickPhoto,
                      },
                      {
                        label: "Rasmni olib tashlash",
                        icon: <Trash size={18} variant="Linear" color="currentColor" />,
                        danger: true,
                        onSelect: () => void removeGroupAvatar(),
                      },
                    ])
                  : pickPhoto()
              }
            >
              <Camera size={16} variant="Linear" color="currentColor" />
            </button>
          )}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleGroupAvatarChange(file);
              e.target.value = "";
            }}
          />
        </div>
        <div className="gp-name">
          <h3>{group.name}</h3>
          {canManageGroupMembers && (
            <button
              type="button"
              className="hdr-ic"
              onClick={() => setShowEditGroup(true)}
              title="Guruh nomini o'zgartirish"
              aria-label="Guruh nomini o'zgartirish"
            >
              <Edit2 size={16} variant="Linear" color="currentColor" />
            </button>
          )}
        </div>
        <small>
          {count} a'zo, {online} onlayn
        </small>
      </div>

      {canManageGroupMembers && (
        <button
          type="button"
          className="right-call-btn"
          onClick={() => {
            setAddMemberIds([]);
            setShowAddGroupMembers(true);
          }}
        >
          <UserAdd size={18} variant="Linear" color="currentColor" />
          A'zo qo'shish
        </button>
      )}

      <div className="right-section">
        <h4>A'zolar</h4>
        <ul className="gp-members">
          {members.map(({ id, userId, role, reads, mutedUntil, user }) => {
            const name = user?.displayName ?? userId;
            const muted = mutedUntilLabel(mutedUntil);
            const actions = memberActions(userId, role, name, reads !== null, muted !== null);
            return (
              <li key={id}>
                <button
                  type="button"
                  className="gp-member"
                  disabled={!user}
                  onClick={() => user && setProfileViewUser(user)}
                >
                  <span className={`gp-avatar${isOnline(user) ? " online" : ""}`}>
                    {hasUsableAvatar(user?.avatarUrl) && !brokenAvatarIds[userId] ? (
                      <img
                        src={normalizeFileUrl(user?.avatarUrl)}
                        alt=""
                        onError={() => setBrokenAvatarIds((prev) => ({ ...prev, [userId]: true }))}
                      />
                    ) : (
                      <i style={{ background: avatarTint(userId) }}>{getInitialLetter(name)}</i>
                    )}
                  </span>
                  <span className="gp-text">
                    <span>
                      {name}
                      {reads && <BotBadge />}
                    </span>
                    <small>
                      {reads ??
                        (muted !== null && canManageGroupMembers
                          ? `yozishi cheklangan${muted && `: ${muted}`}`
                          : null) ??
                        (isOnline(user) ? "onlayn" : formatLastSeen(user?.lastSeenAt))}
                    </small>
                  </span>
                  {role !== "MEMBER" && (
                    <span className="gp-role">{role === "OWNER" ? "egasi" : "admin"}</span>
                  )}
                </button>
                {actions.length > 0 && (
                  <button
                    type="button"
                    className="hdr-ic gp-more"
                    aria-haspopup="menu"
                    aria-label={`${name}: amallar`}
                    onClick={(e) => openMenu(e, actions)}
                  >
                    <More size={18} variant="Linear" color="currentColor" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Outside the panel: it scrolls and slides, which would clip or shift the menu. */}
      {menu &&
        createPortal(
          <>
            <div className="context-menu-backdrop" onClick={() => setMenu(null)} />
            <div
              className="context-menu"
              role="menu"
              style={{ left: menu.x, top: menu.y, width: MENU_WIDTH }}
            >
              {menu.items.map((item, idx) => (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  autoFocus={idx === 0}
                  className={item.danger ? "context-menu-danger" : undefined}
                  onClick={() => {
                    setMenu(null);
                    item.onSelect();
                  }}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>
          </>,
          document.querySelector(".layout") ?? document.body,
        )}
    </>
  );
}
