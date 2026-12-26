import { MessageText, People, Setting2, User } from "iconsax-react";
import { Dispatch, SetStateAction } from "react";
import { MobileBottomTab } from "../../types";

type MobileBottomNavProps = {
  leftOpen: boolean;
  isMobileChatOpen: boolean;
  mobileBottomTab: MobileBottomTab;
  setMobileBottomTab: Dispatch<SetStateAction<MobileBottomTab>>;
  unreadDirect: number;
  unreadInGroups: number;
};

const Unread = ({ count }: { count: number }) =>
  count > 0 ? <i className="mobile-nav-badge">{count > 99 ? "99+" : count}</i> : null;

export function MobileBottomNav({
  leftOpen,
  isMobileChatOpen,
  mobileBottomTab,
  setMobileBottomTab,
  unreadDirect,
  unreadInGroups,
}: MobileBottomNavProps) {
  return (
    <nav
      className={`mobile-bottom-nav${leftOpen || isMobileChatOpen ? " hidden" : ""}`}
      aria-label="Asosiy menyu"
    >
      <button
        className={`mobile-bottom-nav-btn${mobileBottomTab === "chats" ? " active" : ""}`}
        onClick={() => setMobileBottomTab("chats")}
      >
        <MessageText size="22" variant={mobileBottomTab === "chats" ? "Bold" : "Linear"} color="currentColor" />
        <Unread count={unreadDirect} />
        <span>Suhbatlar</span>
      </button>
      <button
        className={`mobile-bottom-nav-btn${mobileBottomTab === "groups" ? " active" : ""}`}
        onClick={() => setMobileBottomTab("groups")}
      >
        <People size="22" variant={mobileBottomTab === "groups" ? "Bold" : "Linear"} color="currentColor" />
        <Unread count={unreadInGroups} />
        <span>Guruhlar</span>
      </button>
      <button
        className={`mobile-bottom-nav-btn${mobileBottomTab === "settings" ? " active" : ""}`}
        onClick={() => setMobileBottomTab("settings")}
      >
        <Setting2 size="22" variant={mobileBottomTab === "settings" ? "Bold" : "Linear"} color="currentColor" />
        <span>Sozlamalar</span>
      </button>
      <button
        className={`mobile-bottom-nav-btn${mobileBottomTab === "profile" ? " active" : ""}`}
        onClick={() => setMobileBottomTab("profile")}
      >
        <User size="22" variant={mobileBottomTab === "profile" ? "Bold" : "Linear"} color="currentColor" />
        <span>Profil</span>
      </button>
    </nav>
  );
}
