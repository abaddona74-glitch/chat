import type { DragEvent as ReactDragEvent } from "react";
import { HambergerMenu, SearchNormal1, Archive, Bookmark2 } from "iconsax-react";
import { Dispatch, SetStateAction } from "react";
import { OpenInstagramWindow } from "../../platform/bridge";
import { LastMessage, FriendRequestItem, SidebarTab, ChatMode, PublicUser, Group, FoundMessage } from "../../types";
import { FoundMessages } from "./FoundMessages";
import { UnifiedChatItem, ChatListItem, DraftPreview } from "../chat/ChatListItem";

type ChatListPanelProps = {
  setLeftOpen: Dispatch<SetStateAction<boolean>>;
  leftOpen: boolean;
  incomingFriendRequests: FriendRequestItem[];
  chatSearch: string;
  setChatSearch: Dispatch<SetStateAction<string>>;
  sidebarTab: SidebarTab;
  setSidebarTab: Dispatch<SetStateAction<SidebarTab>>;
  unreadCounts: Record<string, number>;
  archivedChats: Set<string>;
  setShowArchived: Dispatch<SetStateAction<boolean>>;
  showArchived: boolean;
  chatMode: ChatMode;
  currentUser: PublicUser;
  selectedUserId: string;
  setChatMode: Dispatch<SetStateAction<ChatMode>>;
  setSelectedUserId: Dispatch<SetStateAction<string>>;
  setSelectedGroupId: Dispatch<SetStateAction<string>>;
  setIsSelectionMode: Dispatch<SetStateAction<boolean>>;
  setSelectedMessageIds: Dispatch<SetStateAction<Set<string>>>;
  isMobileViewport: boolean;
  setIsMobileChatOpen: Dispatch<SetStateAction<boolean>>;
  visibleChats: UnifiedChatItem[];
  lastMessages: Record<string, LastMessage>;
  drafts: Record<string, string>;
  selectedGroupId: string;
  pinnedChats: Set<string>;
  draggedChatId: string | null;
  dragOverId: string | null;
  mentionCounts: Record<string, number>;
  brokenAvatarIds: Record<string, true>;
  openChat: (item: UnifiedChatItem) => void;
  setContextMenu: Dispatch<SetStateAction<{ x: number; y: number; chatId: string; type: "user" | "group"; } | null>>;
  markAvatarBroken: (userId: string) => void;
  handleDragStart: (chatId: string) => void;
  handleDragOver: (e: ReactDragEvent, chatId: string) => void;
  handleDragLeave: (e: ReactDragEvent) => void;
  handleDrop: (targetChatId: string, items: { id: string; }[]) => void;
  handleDragEnd: () => void;
  allUnifiedChats: UnifiedChatItem[];
  onAddTelegram: () => void;
  setIsAddFriendOpen: Dispatch<SetStateAction<boolean>>;
  filteredGroups: Group[];
  unreadUnifiedChats: UnifiedChatItem[];
  foundMessages: FoundMessage[];
  chatName: (chatId: string) => string | undefined;
  isSearchingMessages: boolean;
  openFoundMessage: (found: FoundMessage) => void;
};

export function ChatListPanel({
  setLeftOpen,
  leftOpen,
  incomingFriendRequests,
  chatSearch,
  setChatSearch,
  sidebarTab,
  setSidebarTab,
  unreadCounts,
  archivedChats,
  setShowArchived,
  showArchived,
  chatMode,
  currentUser,
  selectedUserId,
  setChatMode,
  setSelectedUserId,
  setSelectedGroupId,
  setIsSelectionMode,
  setSelectedMessageIds,
  isMobileViewport,
  setIsMobileChatOpen,
  visibleChats,
  lastMessages,
  drafts,
  selectedGroupId,
  pinnedChats,
  draggedChatId,
  dragOverId,
  mentionCounts,
  brokenAvatarIds,
  openChat,
  setContextMenu,
  markAvatarBroken,
  handleDragStart,
  handleDragOver,
  handleDragLeave,
  handleDrop,
  handleDragEnd,
  allUnifiedChats,
  onAddTelegram,
  setIsAddFriendOpen,
  filteredGroups,
  unreadUnifiedChats,
  foundMessages,
  chatName,
  isSearchingMessages,
  openFoundMessage,
}: ChatListPanelProps) {
  const nothingFound = foundMessages.length === 0 && !isSearchingMessages;
  return (
    <aside className="chat-list-panel">
      <div className="chat-list-header">
        <button
          className="burger-btn"
          onClick={() => setLeftOpen(!leftOpen)}
          aria-label="Menyu"
          style={{ position: "relative" }}
        >
          <HambergerMenu size="20" color="currentColor" />
          {incomingFriendRequests.length > 0 && (
            <span
              style={{
                position: "absolute",
                top: "2px",
                right: "2px",
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                background: "#f43f5e",
                border: "2px solid var(--panel)",
              }}
            />
          )}
        </button>
        <div className="chat-search-wrapper">
          <SearchNormal1 size="16" variant="Linear" color="currentColor" className="chat-search-icon" />
          <input
            type="text"
            className="chat-search-input"
            placeholder="Qidirish"
            aria-label="Suhbat va xabarlarni qidirish"
            value={chatSearch}
            onChange={(e) => setChatSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setChatSearch("");
            }}
          />
          {chatSearch && (
            <button
              className="chat-search-clear"
              aria-label="Qidiruvni tozalash"
              onClick={() => setChatSearch("")}
            >
              ✕
            </button>
          )}
        </div>
        <button
          type="button"
          className="header-instagram-btn"
          onClick={() => void OpenInstagramWindow()}
          title="Instagram (Reels / Phone View)"
          aria-label="Instagram"
        >
          <svg
            viewBox="0 0 24 24"
            width="19"
            height="19"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ display: "block" }}
          >
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
            <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
          </svg>
        </button>
      </div>

      <div className="sidebar-tabs">
        <button
          className={`sidebar-tab${sidebarTab === "all" ? " active" : ""}`}
          onClick={() => setSidebarTab("all")}
        >
          Hammasi
        </button>
        <button
          className={`sidebar-tab${sidebarTab === "contacts" ? " active" : ""}`}
          onClick={() => setSidebarTab("contacts")}
        >
          Shaxsiy
        </button>
        <button
          className={`sidebar-tab${sidebarTab === "groups" ? " active" : ""}`}
          onClick={() => setSidebarTab("groups")}
        >
          Guruhlar
        </button>
        <button
          className={`sidebar-tab${sidebarTab === "telegram" ? " active" : ""}`}
          onClick={() => setSidebarTab("telegram")}
        >
          Telegram
        </button>
        <button
          className={`sidebar-tab${sidebarTab === "unread" ? " active" : ""}`}
          onClick={() => setSidebarTab("unread")}
        >
          Yangi
          {Object.values(unreadCounts).reduce((a, b) => a + (b || 0), 0) > 0 && (
            <span className="unread-tab-badge">
              {Object.values(unreadCounts).reduce((a, b) => a + (b || 0), 0)}
            </span>
          )}
        </button>
      </div>

      {/* Archive toggle */}
      {archivedChats.size > 0 && (
        <button
          className="archived-toggle"
          onClick={() => setShowArchived(!showArchived)}
        >
          <Archive size="18" variant="Linear" color="currentColor" />
          <span>{showArchived ? "Arxivni yopish" : "Arxiv"}</span>
          {!showArchived && <span className="archived-count">{archivedChats.size}</span>}
        </button>
      )}

      <div className="user-list">
        {/* ── Saved Messages (self-chat) ── */}
        {sidebarTab !== "unread" &&
          sidebarTab !== "telegram" &&
          (!chatSearch.trim() ||
            "saved messages".includes(chatSearch.toLowerCase()) ||
            "saqlangan xabarlar".includes(chatSearch.toLowerCase())) && (
            <button
              className={`user-item saved-messages-entry${chatMode === "user" && currentUser.id === selectedUserId ? " active" : ""}`}
              onClick={() => {
                setChatMode("user");
                setSelectedUserId(currentUser.id);
                setSelectedGroupId("");
                setIsSelectionMode(false);
                setSelectedMessageIds(new Set());
                if (isMobileViewport) setIsMobileChatOpen(true);
              }}
            >
              <div className="user-avatar saved-avatar" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Bookmark2 size={18} variant="Linear" color="#ffffff" />
              </div>
              <div className="user-meta">
                <span>Saqlangan xabarlar</span>
                <small>
                  {chatMode === "user" && currentUser.id === selectedUserId ? (
                    "shaxsiy bulut xotirangiz"
                  ) : (
                    <DraftPreview text={drafts[currentUser.id]} fallback="shaxsiy bulut xotirangiz" />
                  )}
                </small>
              </div>
            </button>
          )}

        {visibleChats.map((item) => (
          <ChatListItem
            key={item.id}
            item={item}
            lastMessage={lastMessages[item.id]}
            draft={drafts[item.id]}
            currentUserId={currentUser.id}
            active={item.id === (chatMode === "user" ? selectedUserId : selectedGroupId) && chatMode === item.kind}
            pinned={pinnedChats.has(item.id)}
            dragging={draggedChatId === item.id}
            dragOver={dragOverId === item.id}
            unread={unreadCounts[item.id] || 0}
            mentioned={(mentionCounts[item.id] || 0) > 0}
            avatarBroken={Boolean(brokenAvatarIds[item.id])}
            onOpen={() => openChat(item)}
            onMenu={(x, y) => setContextMenu({ x, y, chatId: item.id, type: item.kind })}
            onAvatarFailed={() => markAvatarBroken(item.id)}
            onDragStart={() => handleDragStart(item.id)}
            onDragOver={(e) => handleDragOver(e, item.id)}
            onDragLeave={handleDragLeave}
            onDrop={() => handleDrop(item.id, visibleChats)}
            onDragEnd={handleDragEnd}
          />
        ))}

        {(foundMessages.length > 0 || isSearchingMessages) && (
          <FoundMessages
            results={foundMessages}
            query={chatSearch}
            isSearching={isSearchingMessages}
            nameOf={chatName}
            currentUserId={currentUser.id}
            onOpen={openFoundMessage}
          />
        )}

        {/* ── Empty state messages ── */}
        {sidebarTab === "all" && allUnifiedChats.length === 0 && nothingFound && (
          <p
            style={{
              padding: "16px",
              color: "var(--muted)",
              fontSize: 13,
              textAlign: "center",
            }}
          >
            {chatSearch ? "Hech narsa topilmadi" : "Hali suhbat yo'q"}
          </p>
        )}

        {(sidebarTab === "contacts" || sidebarTab === "telegram") && visibleChats.length === 0 && nothingFound && (
          <div
            style={{
              padding: "24px 16px",
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "10px",
            }}
          >
            <p
              style={{
                margin: 0,
                color: "var(--muted)",
                fontSize: 13,
              }}
            >
              {chatSearch ? "Foydalanuvchi topilmadi" : "Suhbatlar ro'yxati bo'sh"}
            </p>
            {!chatSearch && (
              <button
                type="button"
                onClick={() => (sidebarTab === "telegram" ? onAddTelegram() : setIsAddFriendOpen(true))}
                style={{
                  background: "var(--accent-tint)",
                  color: "var(--accent-text)",
                  border: "1px solid var(--accent)",
                  borderRadius: "8px",
                  padding: "6px 12px",
                  fontSize: "12.5px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                {sidebarTab === "telegram" ? "+ Telegram'dan qo'shish" : "+ Do'st qo'shish"}
              </button>
            )}
          </div>
        )}

        {sidebarTab === "groups" && filteredGroups.length === 0 && nothingFound && (
          <p
            style={{
              padding: "16px",
              color: "var(--muted)",
              fontSize: 13,
              textAlign: "center",
            }}
          >
            {chatSearch ? "Hech narsa topilmadi" : "Hali guruh yo'q"}
          </p>
        )}

        {sidebarTab === "unread" && unreadUnifiedChats.length === 0 && nothingFound && (
          <p
            style={{
              padding: "16px",
              color: "var(--muted)",
              fontSize: 13,
              textAlign: "center",
            }}
          >
            O'qilmagan xabar yo'q
          </p>
        )}
      </div>
    </aside>
  );
}
