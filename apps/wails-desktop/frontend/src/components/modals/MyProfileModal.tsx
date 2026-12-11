import { MutableRefObject, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { User, Camera, Trash, LogoutCurve, CloseCircle } from "iconsax-react";
import { Socket } from "socket.io-client";
import { api, API_URL } from "../../lib/api";
import { PublicUser } from "../../types";
import { getInitialLetter, hasUsableAvatar } from "../../utils/formatters";

interface MyProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: PublicUser | null;
  setCurrentUser: (user: PublicUser) => void;
  socketRef: MutableRefObject<Socket | null>;
  setLightboxUrl: (url: string | null) => void;
  brokenAvatarIds: Record<string, true>;
  setBrokenAvatarIds: React.Dispatch<React.SetStateAction<Record<string, true>>>;
  isInline?: boolean;
  onLogout?: () => void;
}

export function MyProfileModal({
  isOpen,
  onClose,
  currentUser,
  setCurrentUser,
  socketRef,
  setLightboxUrl,
  brokenAvatarIds,
  setBrokenAvatarIds,
  isInline = false,
  onLogout,
}: MyProfileModalProps) {
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editStatusText, setEditStatusText] = useState("");
  const [editStatusEmoji, setEditStatusEmoji] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);

  useEffect(() => {
    if (currentUser && isOpen) {
      setEditDisplayName(currentUser.displayName ?? "");
      setEditUsername(currentUser.username ?? "");
      setEditStatusText(currentUser.statusText ?? "");
      setEditStatusEmoji(currentUser.statusEmoji ?? "");
    }
  }, [currentUser, isOpen]);

  if (!isOpen || !currentUser) return null;

  const content = (
    <>
      <div className={isInline ? "mobile-tab-header" : "settings-header"}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <User size="22" variant="Bold" color="currentColor" />
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Profile</h3>
        </div>
        {isInline && onLogout ? (
          <button
            type="button"
            className="mobile-header-logout-btn"
            title="Hisobdan chiqish"
            onClick={() => {
              if (window.confirm("Haqiqatan ham hisobdan chiqmoqchimisiz?")) {
                onClose();
                onLogout();
              }
            }}
            style={{
              background: "none",
              border: "none",
              color: "#f87171",
              cursor: "pointer",
              padding: "4px 8px",
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <LogoutCurve size="18" variant="Linear" color="#f87171" />
            <span>Chiqish</span>
          </button>
        ) : !isInline ? (
          <button
            className="settings-close"
            onClick={onClose}
            aria-label="Close"
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}
          >
            <CloseCircle size="20" variant="Linear" color="currentColor" />
          </button>
        ) : null}
      </div>

      <div className={isInline ? "mobile-tab-body" : "my-profile-body"}>
        <div className="my-profile-avatar-section">
          <div className="my-profile-avatar-wrapper">
            {hasUsableAvatar(currentUser.avatarUrl) && !brokenAvatarIds[currentUser.id] ? (
              <img
                src={`${API_URL}${currentUser.avatarUrl}`}
                alt="Avatar"
                className="my-profile-avatar-img clickable"
                onClick={() => setLightboxUrl(`${API_URL}${currentUser.avatarUrl}`)}
                onError={() =>
                  setBrokenAvatarIds((prev) => ({
                    ...prev,
                    [currentUser.id]: true,
                  }))
                }
              />
            ) : (
              <div className="my-profile-avatar-placeholder">
                {getInitialLetter(currentUser.displayName)}
              </div>
            )}
            <label className="my-profile-avatar-edit" title="Change photo" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              <Camera size="16" variant="Linear" color="#ffffff" />
              <input
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const formData = new FormData();
                  formData.append("file", file);
                  try {
                    const uploadRes = await api.post<{ url: string }>(
                      "/upload",
                      formData,
                      {
                        headers: { "Content-Type": "multipart/form-data" },
                      },
                    );
                    const avatarUrl = uploadRes.data.url;
                    const profileRes = await api.put<{ user: PublicUser }>(
                      "/auth/profile",
                      { avatarUrl },
                    );
                    setCurrentUser(profileRes.data.user);
                    toast.success("Profile photo updated!");
                  } catch {
                    toast.error("Failed to upload photo");
                  }
                }}
              />
            </label>
          </div>
        </div>

        <div className="my-profile-form">
          <div className="my-profile-field">
            <label>Name</label>
            <input
              type="text"
              value={editDisplayName}
              onChange={(e) => setEditDisplayName(e.target.value)}
              placeholder="Display name"
              maxLength={40}
            />
          </div>
          <div className="my-profile-field">
            <label>Status</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="text"
                value={editStatusEmoji}
                onChange={(e) => setEditStatusEmoji(e.target.value)}
                placeholder="🎯"
                maxLength={4}
                style={{ width: 50, textAlign: "center", fontSize: 20 }}
              />
              <input
                type="text"
                value={editStatusText}
                onChange={(e) => setEditStatusText(e.target.value)}
                placeholder="What are you up to?"
                maxLength={100}
                style={{ flex: 1 }}
              />
            </div>
            {(currentUser.statusEmoji || currentUser.statusText) && (
              <small style={{ color: "var(--text-muted)", marginTop: 4 }}>
                Current: {currentUser.statusEmoji} {currentUser.statusText}
              </small>
            )}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
              {[
                { emoji: "🎮", text: "Dota 2 o'ynamoqda" },
                { emoji: "🎮", text: "CS2 o'ynamoqda" },
                { emoji: "💻", text: "VS Code da ishlamoqda" },
                { emoji: "🎧", text: "Musiqa tinglamoqda" },
                { emoji: "😴", text: "Uxlamoqda" },
              ].map((preset) => (
                <button
                  key={preset.text}
                  type="button"
                  onClick={() => {
                    setEditStatusEmoji(preset.emoji);
                    setEditStatusText(preset.text);
                  }}
                  style={{
                    fontSize: 11,
                    padding: "3px 8px",
                    borderRadius: 12,
                    background: "rgba(255, 255, 255, 0.08)",
                    border: "1px solid rgba(255, 255, 255, 0.12)",
                    color: "var(--text)",
                    cursor: "pointer",
                  }}
                >
                  {preset.emoji} {preset.text}
                </button>
              ))}
              {(editStatusText || editStatusEmoji) && (
                <button
                  type="button"
                  onClick={() => {
                    setEditStatusEmoji("");
                    setEditStatusText("");
                  }}
                  style={{
                    fontSize: 11,
                    padding: "3px 8px",
                    borderRadius: 12,
                    background: "rgba(239, 68, 68, 0.15)",
                    border: "1px solid rgba(239, 68, 68, 0.3)",
                    color: "#f87171",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <Trash size="12" variant="Linear" /> Tozalash
                </button>
              )}
            </div>
          </div>
          <div className="my-profile-field">
            <label>Username</label>
            <div className="username-input-wrapper">
              <span className="username-at">@</span>
              <input
                type="text"
                value={editUsername}
                onChange={(e) =>
                  setEditUsername(
                    e.target.value.replace(/[^a-zA-Z0-9_]/g, ""),
                  )
                }
                placeholder="username"
                maxLength={30}
              />
            </div>
            {currentUser.username && (
              <small className="username-preview">
                @{currentUser.username}
              </small>
            )}
          </div>
          <div className="my-profile-field">
            <label>Email</label>
            <input
              type="text"
              value={currentUser.email}
              disabled
              className="profile-disabled-input"
            />
          </div>
          <button
            className="settings-btn primary"
            disabled={profileSaving}
            onClick={async () => {
              setProfileSaving(true);
              try {
                const data: Record<string, string | null> = {};
                if (
                  editDisplayName.trim() &&
                  editDisplayName !== currentUser.displayName
                )
                  data.displayName = editDisplayName.trim();
                if (editUsername !== (currentUser.username ?? ""))
                  data.username = editUsername || null;

                // Update status via socket (real-time broadcast)
                const newStatusText = editStatusText.trim() || null;
                const newStatusEmoji = editStatusEmoji.trim() || null;
                const statusChanged =
                  newStatusText !== (currentUser.statusText ?? null) ||
                  newStatusEmoji !== (currentUser.statusEmoji ?? null);
                if (statusChanged && socketRef.current) {
                  socketRef.current.emit("status:update", {
                    statusText: newStatusText,
                    statusEmoji: newStatusEmoji,
                  });
                }

                if (Object.keys(data).length === 0 && !statusChanged) {
                  toast("No changes");
                  setProfileSaving(false);
                  return;
                }
                if (Object.keys(data).length > 0) {
                  const res = await api.put<{ user: PublicUser }>(
                    "/auth/profile",
                    data,
                  );
                  setCurrentUser(res.data.user);
                }
                toast.success("Profile updated!");
                if (!isInline) {
                  onClose();
                }
              } catch (err: any) {
                toast.error(
                  err?.response?.data?.message ?? "An error occurred",
                );
              } finally {
                setProfileSaving(false);
              }
            }}
          >
            {profileSaving ? "Saving..." : "Save Changes"}
          </button>

          {onLogout && (
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--line, rgba(255, 255, 255, 0.08))" }}>
              <button
                type="button"
                className="settings-btn danger profile-logout-btn"
                onClick={() => {
                  if (window.confirm("Haqiqatan ham hisobdan chiqmoqchimisiz?")) {
                    onClose();
                    onLogout();
                  }
                }}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  padding: "11px 16px",
                  borderRadius: 10,
                  fontSize: 14,
                  fontWeight: 600,
                  background: "rgba(239, 68, 68, 0.12)",
                  border: "1px solid rgba(239, 68, 68, 0.3)",
                  color: "#f87171",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  boxSizing: "border-box",
                }}
              >
                <LogoutCurve size="18" variant="Linear" color="#f87171" />
                <span>Hisobdan chiqish (Logout)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );

  if (isInline) {
    return (
      <div className="mobile-standalone-tab-view mobile-profile-view">
        {content}
      </div>
    );
  }

  return (
    <div className="lightbox-overlay" onClick={onClose}>
      <div className="my-profile-dialog" onClick={(e) => e.stopPropagation()}>
        {content}
      </div>
    </div>
  );
}
