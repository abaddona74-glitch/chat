import React, { useState, useEffect, useCallback, useRef } from "react";
import toast from "react-hot-toast";
import {
  UserAdd,
  SearchNormal1, CloseCircle,
  TickCircle,
  Clock,
  Messages2,
  DirectInbox
} from "iconsax-react";
import { api } from "../../lib/api";
import { PublicUser, FriendRequestItem, FriendshipStatus } from "../../types";
import { getInitialLetter, hasUsableAvatar, normalizeFileUrl } from "../../utils/formatters";
import { BotBadge } from "../chat/BotParts";
import { FadeOut } from "../window/FadeOut";

interface SearchUserItem extends PublicUser {
  friendshipStatus?: FriendshipStatus;
  friendshipId?: string | null;
  hasChatted?: boolean;
}

interface AddFriendModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenChatWithUser: (user: PublicUser) => void;
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
  onRefreshFriends: () => Promise<void>;
  brokenAvatarIds: Record<string, true>;
  setBrokenAvatarIds: React.Dispatch<React.SetStateAction<Record<string, true>>>;
}

export function AddFriendModal({
  isOpen,
  onClose,
  onOpenChatWithUser,
  incomingRequests,
  outgoingRequests,
  onRefreshFriends,
  brokenAvatarIds,
  setBrokenAvatarIds,
}: AddFriendModalProps) {
  const [activeTab, setActiveTab] = useState<"search" | "requests">("search");
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchUserItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [loadingActionId, setLoadingActionId] = useState<string | null>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (incomingRequests.length > 0) {
        setActiveTab("requests");
      } else {
        setActiveTab("search");
      }
      setQuery("");
      setSearchResults([]);
    }
  }, [isOpen, incomingRequests.length]);

  const handleSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    try {
      setSearching(true);
      const res = await api.get<{ users: SearchUserItem[] }>(`/friends/search?q=${encodeURIComponent(trimmed)}`);
      setSearchResults(res.data.users ?? []);
    } catch (err) {
      console.error("Search failed:", err);
    } finally {
      setSearching(false);
    }
  }, []);

  const onQueryChange = (val: string) => {
    setQuery(val);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      void handleSearch(val);
    }, 350);
  };

  const handleSendRequest = async (user: SearchUserItem) => {
    try {
      setLoadingActionId(user.id);
      const res = await api.post<{ ok: boolean; status: FriendshipStatus; message: string; friendshipId: string }>(
        "/friends/request",
        { targetUserId: user.id }
      );

      toast.success(res.data.message || "Do'stlik so'rovi yuborildi!");
      setSearchResults((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? { ...u, friendshipStatus: res.data.status, friendshipId: res.data.friendshipId }
            : u
        )
      );
      void onRefreshFriends();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "So'rov yuborishda xatolik yuz berdi.");
    } finally {
      setLoadingActionId(null);
    }
  };

  const handleAcceptRequest = async (friendshipId: string, user: PublicUser) => {
    try {
      setLoadingActionId(friendshipId);
      await api.post(`/friends/accept/${friendshipId}`);
      toast.success(`${user.displayName} do'stlaringiz safiga qo'shildi!`);
      await onRefreshFriends();
      onOpenChatWithUser(user);
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Qabul qilishda xatolik yuz berdi.");
    } finally {
      setLoadingActionId(null);
    }
  };

  const handleDeclineRequest = async (friendshipId: string) => {
    try {
      setLoadingActionId(friendshipId);
      await api.post(`/friends/decline/${friendshipId}`);
      toast.success("So'rov rad etildi.");
      await onRefreshFriends();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Rad etishda xatolik yuz berdi.");
    } finally {
      setLoadingActionId(null);
    }
  };

  const handleCancelRequest = async (friendshipId: string, userId?: string) => {
    try {
      setLoadingActionId(friendshipId);
      await api.post(`/friends/cancel/${friendshipId}`);
      toast.success("So'rov bekor qilindi.");
      if (userId) {
        setSearchResults((prev) =>
          prev.map((u) =>
            u.id === userId ? { ...u, friendshipStatus: "NONE", friendshipId: null } : u
          )
        );
      }
      await onRefreshFriends();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Bekor qilishda xatolik yuz berdi.");
    } finally {
      setLoadingActionId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <FadeOut className="lightbox-overlay" onClick={onClose}>
      <div
        className="add-friend-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--panel)",
          borderRadius: "16px",
          width: "92%",
          maxWidth: "460px",
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 12px 36px rgba(0,0,0,0.45)",
          border: "1px solid color-mix(in srgb, var(--text) 8%, transparent)",
          overflow: "hidden",
          color: "var(--text)",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "16px 20px 12px",
            borderBottom: "1px solid color-mix(in srgb, var(--text) 7%, transparent)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <UserAdd size="22" variant="Linear" color="var(--accent-text)" />
            <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 600 }}>Do'stlar va So'rovlar</h3>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              color: "color-mix(in srgb, var(--text) 80%, transparent)",
              display: "flex",
              alignItems: "center",
              padding: "4px",
              borderRadius: "8px",
            }}
          >
            <CloseCircle size="20" variant="Linear" />
          </button>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: "flex",
            padding: "10px 16px 4px",
            gap: "8px",
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("search")}
            style={{
              flex: 1,
              padding: "8px 12px",
              borderRadius: "10px",
              border: "none",
              cursor: "pointer",
              fontSize: "13.5px",
              fontWeight: 500,
              background: activeTab === "search" ? "var(--accent)" : "color-mix(in srgb, var(--text) 6%, transparent)",
              color: activeTab === "search" ? "var(--on-accent)" : "var(--text)",
              transition: "all 0.15s ease",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
            }}
          >
            <SearchNormal1 size="16" variant="Linear" />
            <span>Qidirish</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("requests")}
            style={{
              flex: 1,
              padding: "8px 12px",
              borderRadius: "10px",
              border: "none",
              cursor: "pointer",
              fontSize: "13.5px",
              fontWeight: 500,
              background: activeTab === "requests" ? "var(--accent)" : "color-mix(in srgb, var(--text) 6%, transparent)",
              color: activeTab === "requests" ? "var(--on-accent)" : "var(--text)",
              transition: "all 0.15s ease",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
            }}
          >
            <DirectInbox size="16" variant="Linear" />
            <span>So'rovlar</span>
            {incomingRequests.length > 0 && (
              <span
                style={{
                  background: activeTab === "requests" ? "rgba(0,0,0,0.35)" : "#e11d48",
                  color: "#ffffff",
                  fontSize: "11px",
                  fontWeight: 700,
                  padding: "1px 6px",
                  borderRadius: "10px",
                  marginLeft: "4px",
                }}
              >
                {incomingRequests.length}
              </span>
            )}
          </button>
        </div>

        {/* Tab 1: Search & Add */}
        {activeTab === "search" && (
          <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden", padding: "12px 16px" }}>
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                marginBottom: "12px",
              }}
            >
              <input
                type="text"
                placeholder="Foydalanuvchi nomi yoki @username..."
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                autoFocus
                style={{
                  width: "100%",
                  padding: "10px 14px 10px 38px",
                  borderRadius: "10px",
                  border: "1px solid color-mix(in srgb, var(--text) 12%, transparent)",
                  background: "var(--input-bg)",
                  color: "inherit",
                  fontSize: "14px",
                  outline: "none",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: "12px",
                  display: "flex",
                  alignItems: "center",
                  pointerEvents: "none",
                  opacity: 0.8,
                }}
              >
                <SearchNormal1 size="16" variant="Linear" />
              </div>
            </div>

            <div style={{ flex: 1, overflowY: "auto", minHeight: "220px", maxHeight: "360px" }}>
              {searching ? (
                <div style={{ textAlign: "center", padding: "30px 0", opacity: 0.8, fontSize: "13.5px" }}>
                  Qidirilmoqda...
                </div>
              ) : query.trim().length >= 2 && searchResults.length === 0 ? (
                <div style={{ textAlign: "center", padding: "30px 0", opacity: 0.8, fontSize: "13.5px" }}>
                  Foydalanuvchi topilmadi
                </div>
              ) : query.trim().length < 2 ? (
                <div style={{ textAlign: "center", padding: "40px 16px", opacity: 0.5, fontSize: "13px" }}>
                  Ism, @username yoki email orqali qidiring va do'stlik so'rovi yuboring
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {searchResults.map((user) => (
                    <div
                      key={user.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        borderRadius: "12px",
                        background: "color-mix(in srgb, var(--text) 3%, transparent)",
                        border: "1px solid color-mix(in srgb, var(--text) 5%, transparent)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            width: "40px",
                            height: "40px",
                            borderRadius: "50%",
                            position: "relative",
                            flexShrink: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "var(--accent)",
                            color: "var(--on-accent)",
                            fontWeight: 600,
                            fontSize: "15px",
                            overflow: "hidden",
                          }}
                        >
                          {hasUsableAvatar(user.avatarUrl) && !brokenAvatarIds[user.id] ? (
                            <img
                              src={normalizeFileUrl(user.avatarUrl)}
                              alt=""
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                              onError={() => setBrokenAvatarIds((prev) => ({ ...prev, [user.id]: true }))}
                            />
                          ) : (
                            getInitialLetter(user.displayName)
                          )}
                          {user.isOnline && (
                            <span
                              style={{
                                position: "absolute",
                                bottom: "2px",
                                right: "2px",
                                width: "9px",
                                height: "9px",
                                borderRadius: "50%",
                                background: "#22c55e",
                                border: "2px solid var(--panel)",
                              }}
                            />
                          )}
                        </div>

                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: "14px",
                              fontWeight: 600,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {user.displayName} {user.isBot && <BotBadge />}
                          </div>
                          <div
                            style={{
                              fontSize: "12px",
                              opacity: 0.65,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {user.username ? `@${user.username}` : user.email}
                          </div>
                        </div>
                      </div>

                      {/* Action buttons based on status */}
                      <div>
                        {user.friendshipStatus === "FRIENDS" || user.hasChatted || user.isBot ? (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenChatWithUser(user);
                              onClose();
                            }}
                            style={{
                              padding: "6px 12px",
                              borderRadius: "8px",
                              border: "none",
                              background: "rgba(34, 197, 94, 0.15)",
                              color: "color-mix(in srgb, #22c55e 55%, var(--text))",
                              fontSize: "12.5px",
                              fontWeight: 500,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <Messages2 size="15" variant="Linear" />
                            <span>Suhbat</span>
                          </button>
                        ) : user.friendshipStatus === "PENDING_SENT" ? (
                          <button
                            type="button"
                            disabled={loadingActionId === (user.friendshipId ?? user.id)}
                            onClick={() => {
                              if (user.friendshipId) void handleCancelRequest(user.friendshipId, user.id);
                            }}
                            style={{
                              padding: "6px 12px",
                              borderRadius: "8px",
                              border: "none",
                              background: "color-mix(in srgb, var(--text) 8%, transparent)",
                              color: "color-mix(in srgb, var(--text) 80%, transparent)",
                              fontSize: "12px",
                              fontWeight: 500,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <Clock size="14" variant="Linear" />
                            <span>Yuborilgan</span>
                          </button>
                        ) : user.friendshipStatus === "PENDING_RECEIVED" && user.friendshipId ? (
                          <button
                            type="button"
                            disabled={loadingActionId === user.friendshipId}
                            onClick={() => void handleAcceptRequest(user.friendshipId!, user)}
                            style={{
                              padding: "6px 12px",
                              borderRadius: "8px",
                              border: "none",
                              background: "var(--accent)",
                              color: "var(--on-accent)",
                              fontSize: "12.5px",
                              fontWeight: 600,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <TickCircle size="15" variant="Linear" />
                            <span>Qabul qilish</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={loadingActionId === user.id}
                            onClick={() => void handleSendRequest(user)}
                            style={{
                              padding: "6px 12px",
                              borderRadius: "8px",
                              border: "none",
                              background: "var(--accent)",
                              color: "var(--on-accent)",
                              fontSize: "12.5px",
                              fontWeight: 600,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <UserAdd size="15" variant="Linear" />
                            <span>Qo'shish</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Requests */}
        {activeTab === "requests" && (
          <div style={{ display: "flex", flexDirection: "column", flex: 1, overflowY: "auto", padding: "12px 16px", maxHeight: "380px" }}>
            {/* Incoming Requests */}
            <div style={{ marginBottom: "16px" }}>
              <div
                style={{
                  fontSize: "12.5px",
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  opacity: 0.8,
                  marginBottom: "8px",
                }}
              >
                Kiruvchi so'rovlar ({incomingRequests.length})
              </div>

              {incomingRequests.length === 0 ? (
                <div style={{ padding: "16px 0", textAlign: "center", opacity: 0.5, fontSize: "13px" }}>
                  Yangi do'stlik so'rovlari yo'q
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {incomingRequests.map((req) => (
                    <div
                      key={req.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        borderRadius: "12px",
                        background: "color-mix(in srgb, var(--text) 3%, transparent)",
                        border: "1px solid color-mix(in srgb, var(--text) 5%, transparent)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            width: "40px",
                            height: "40px",
                            borderRadius: "50%",
                            flexShrink: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "var(--accent)",
                            color: "var(--on-accent)",
                            fontWeight: 600,
                            fontSize: "15px",
                            overflow: "hidden",
                          }}
                        >
                          {hasUsableAvatar(req.user.avatarUrl) && !brokenAvatarIds[req.user.id] ? (
                            <img
                              src={normalizeFileUrl(req.user.avatarUrl)}
                              alt=""
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                              onError={() => setBrokenAvatarIds((prev) => ({ ...prev, [req.user.id]: true }))}
                            />
                          ) : (
                            getInitialLetter(req.user.displayName)
                          )}
                        </div>

                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: "14px",
                              fontWeight: 600,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {req.user.displayName}
                          </div>
                          <div
                            style={{
                              fontSize: "12px",
                              opacity: 0.65,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {req.user.username ? `@${req.user.username}` : req.user.email}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: "6px" }}>
                        <button
                          type="button"
                          disabled={loadingActionId === req.id}
                          onClick={() => void handleAcceptRequest(req.id, req.user)}
                          style={{
                            padding: "6px 12px",
                            borderRadius: "8px",
                            border: "none",
                            background: "var(--accent)",
                            color: "var(--on-accent)",
                            fontSize: "12.5px",
                            fontWeight: 600,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "4px",
                          }}
                        >
                          <TickCircle size="15" variant="Linear" />
                          <span>Qabul</span>
                        </button>

                        <button
                          type="button"
                          disabled={loadingActionId === req.id}
                          onClick={() => void handleDeclineRequest(req.id)}
                          style={{
                            padding: "6px 10px",
                            borderRadius: "8px",
                            border: "none",
                            background: "rgba(244, 63, 94, 0.15)",
                            color: "color-mix(in srgb, #f43f5e 55%, var(--text))",
                            fontSize: "12px",
                            fontWeight: 500,
                            cursor: "pointer",
                          }}
                        >
                          Rad
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Outgoing Requests */}
            {outgoingRequests.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: "12.5px",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                    opacity: 0.8,
                    marginBottom: "8px",
                  }}
                >
                  Yuborilgan so'rovlar ({outgoingRequests.length})
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {outgoingRequests.map((req) => (
                    <div
                      key={req.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        borderRadius: "12px",
                        background: "color-mix(in srgb, var(--text) 2%, transparent)",
                        border: "1px solid color-mix(in srgb, var(--text) 4%, transparent)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            width: "36px",
                            height: "36px",
                            borderRadius: "50%",
                            flexShrink: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "color-mix(in srgb, var(--text) 10%, transparent)",
                            color: "#fff",
                            fontWeight: 600,
                            fontSize: "14px",
                            overflow: "hidden",
                          }}
                        >
                          {hasUsableAvatar(req.user.avatarUrl) && !brokenAvatarIds[req.user.id] ? (
                            <img
                              src={normalizeFileUrl(req.user.avatarUrl)}
                              alt=""
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                              onError={() => setBrokenAvatarIds((prev) => ({ ...prev, [req.user.id]: true }))}
                            />
                          ) : (
                            getInitialLetter(req.user.displayName)
                          )}
                        </div>

                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: "13.5px",
                              fontWeight: 600,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {req.user.displayName}
                          </div>
                          <div
                            style={{
                              fontSize: "11.5px",
                              opacity: 0.8,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            Kutilmoqda...
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={loadingActionId === req.id}
                        onClick={() => void handleCancelRequest(req.id)}
                        style={{
                          padding: "5px 10px",
                          borderRadius: "8px",
                          border: "none",
                          background: "color-mix(in srgb, var(--text) 6%, transparent)",
                          color: "color-mix(in srgb, var(--text) 80%, transparent)",
                          fontSize: "11.5px",
                          cursor: "pointer",
                        }}
                      >
                        Bekor qilish
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </FadeOut>
  );
}

