import React, { useEffect } from "react";
import {
  Profile2User,
  Bookmark2,
  MessageProgramming,
  Setting2,
  Lock1,
  LogoutCurve,
  UserAdd,
  ArrowRight2,
  NotificationBing,
  Send2,
} from "iconsax-react";
import { PublicUser } from "../../types";
import { getInitialLetter, hasUsableAvatar, normalizeFileUrl } from "../../utils/formatters";
import { FadeOut } from "../window/FadeOut";

export interface BurgerMenuProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: PublicUser | null;
  brokenAvatarIds: Record<string, true>;
  setBrokenAvatarIds: React.Dispatch<
    React.SetStateAction<Record<string, true>>
  >;
  onOpenMyProfile: () => void;
  onOpenAddFriend: () => void;
  onOpenAddTelegram: () => void;
  incomingFriendRequestsCount?: number;
  onOpenCreateGroup: () => void;
  onOpenCreateBot: () => void;
  onOpenSavedMessages: () => void;
  onOpenReminders: () => void;
  onOpenSettings: () => void;
  onOpenSecurityPasscode?: () => void;
  appLockEnabled: boolean;
  onLockApp: () => void;
  onLogout: () => void;
  appVersion: string;
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
  danger,
  children,
}: {
  icon: typeof UserAdd;
  label: string;
  onClick: () => void;
  danger?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <button type="button" className={`menu-row${danger ? " danger" : ""}`} onClick={onClick}>
      <Icon size={21} variant="Linear" color="currentColor" />
      <span className="menu-row-label">{label}</span>
      {children}
    </button>
  );
}

export function BurgerMenu(props: BurgerMenuProps) {
  const {
    isOpen,
    onClose,
    currentUser,
    brokenAvatarIds,
    setBrokenAvatarIds,
    onOpenMyProfile,
    onOpenAddFriend,
    onOpenAddTelegram,
    incomingFriendRequestsCount,
    onOpenCreateGroup,
    onOpenCreateBot,
    onOpenSavedMessages,
    onOpenReminders,
    onOpenSettings,
    onOpenSecurityPasscode,
    appLockEnabled,
    onLockApp,
    onLogout,
    appVersion,
  } = props;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!currentUser) return null;

  const run = (action?: () => void) => () => {
    onClose();
    action?.();
  };
  const requests = incomingFriendRequestsCount || 0;
  const status = `${currentUser.statusEmoji ?? ""} ${currentUser.statusText ?? ""}`.trim();

  return (
    <>
      {isOpen && (
        <FadeOut className="sidebar-overlay" onClick={onClose} />
      )}
      <aside className={`left-panel${isOpen ? " open" : ""}`}>
        <button type="button" className="menu-profile" onClick={run(onOpenMyProfile)}>
          {hasUsableAvatar(currentUser.avatarUrl) &&
          !brokenAvatarIds[currentUser.id] ? (
            <img
              src={normalizeFileUrl(currentUser.avatarUrl)}
              alt=""
              className="menu-avatar"
              onError={() =>
                setBrokenAvatarIds((prev) => ({
                  ...prev,
                  [currentUser.id]: true,
                }))
              }
            />
          ) : (
            <div className="menu-avatar">
              {getInitialLetter(currentUser.displayName)}
            </div>
          )}
          <span className="menu-profile-text">
            <strong>{currentUser.displayName}</strong>
            <small>
              {status ||
                (currentUser.username ? `@${currentUser.username}` : currentUser.email)}
            </small>
          </span>
          <ArrowRight2 size={16} variant="Linear" color="currentColor" />
        </button>

        <nav className="menu-rows">
          <MenuItem
            icon={Bookmark2}
            label="Saqlangan xabarlar"
            onClick={run(onOpenSavedMessages)}
          />
          <MenuItem icon={NotificationBing} label="Eslatmalar" onClick={run(onOpenReminders)} />
          <MenuItem icon={UserAdd} label="Do'st qo'shish" onClick={run(onOpenAddFriend)}>
            {requests > 0 && <span className="menu-badge">{requests}</span>}
          </MenuItem>
          <MenuItem icon={Send2} label="Telegram'dan qo'shish" onClick={run(onOpenAddTelegram)} />
          <MenuItem icon={Profile2User} label="Guruh yaratish" onClick={run(onOpenCreateGroup)} />
          <MenuItem icon={MessageProgramming} label="Bot yaratish" onClick={run(onOpenCreateBot)} />
          <hr />
          <MenuItem icon={Setting2} label="Sozlamalar" onClick={run(onOpenSettings)} />
          <MenuItem
            icon={Lock1}
            label={appLockEnabled ? "Qulflash" : "Kod o'rnatish"}
            onClick={run(appLockEnabled ? onLockApp : onOpenSecurityPasscode)}
          />
        </nav>

        <div className="menu-footer">
          <MenuItem icon={LogoutCurve} label="Chiqish" onClick={onLogout} danger />
          <small>v{appVersion}</small>
        </div>
      </aside>
    </>
  );
}
