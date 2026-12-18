import { useEffect, useState } from "react";
import type { ChangeEvent, Dispatch, FormEvent, MutableRefObject, SetStateAction } from "react";
import toast from "react-hot-toast";
import { Camera, CloseCircle, LogoutCurve } from "iconsax-react";
import { Socket } from "socket.io-client";
import { api, API_URL } from "../../lib/api";
import { PublicUser } from "../../types";
import { getInitialLetter, hasUsableAvatar } from "../../utils/formatters";
import { Group } from "../settings/SettingsParts";

interface MyProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: PublicUser | null;
  setCurrentUser: (user: PublicUser) => void;
  socketRef: MutableRefObject<Socket | null>;
  setLightboxUrl: (url: string | null) => void;
  brokenAvatarIds: Record<string, true>;
  setBrokenAvatarIds: Dispatch<SetStateAction<Record<string, true>>>;
  isInline?: boolean;
  onLogout?: () => void;
}

const STATUS_PRESETS = [
  { emoji: "🎮", text: "Dota 2 o'ynamoqda" },
  { emoji: "🎮", text: "CS2 o'ynamoqda" },
  { emoji: "💻", text: "VS Code da ishlamoqda" },
  { emoji: "🎧", text: "Musiqa tinglamoqda" },
  { emoji: "😴", text: "Uxlamoqda" },
];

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
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [statusText, setStatusText] = useState("");
  const [statusEmoji, setStatusEmoji] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Filled when the window opens, not on every user update: a new photo
  // must not wipe text that hasn't been saved yet.
  useEffect(() => {
    if (!currentUser || !isOpen) return;
    setName(currentUser.displayName ?? "");
    setUsername(currentUser.username ?? "");
    setStatusText(currentUser.statusText ?? "");
    setStatusEmoji(currentUser.statusEmoji ?? "");
  }, [currentUser?.id, isOpen]);

  useEffect(() => {
    if (!isOpen || isInline) return;
    const onKey = (e: KeyboardEvent) => {
      // A photo opened from here closes on its own.
      if (e.key === "Escape" && !document.querySelector(".lightbox-image")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, isInline, onClose]);

  if (!isOpen || !currentUser) return null;

  const newStatusText = statusText.trim() || null;
  const newStatusEmoji = statusEmoji.trim() || null;
  const statusChanged =
    newStatusText !== (currentUser.statusText || null) ||
    newStatusEmoji !== (currentUser.statusEmoji || null);
  const nameChanged = name.trim() !== currentUser.displayName;
  const usernameChanged = username !== (currentUser.username ?? "");
  const canSave =
    !saving && Boolean(name.trim()) && (statusChanged || nameChanged || usernameChanged);

  const avatarUrl =
    hasUsableAvatar(currentUser.avatarUrl) && !brokenAvatarIds[currentUser.id]
      ? `${API_URL}${currentUser.avatarUrl}`
      : null;

  const changePhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    setUploading(true);
    try {
      const uploaded = await api.post<{ url: string }>("/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const res = await api.put<{ user: PublicUser }>("/auth/profile", {
        avatarUrl: uploaded.data.url,
      });
      setBrokenAvatarIds(({ [currentUser.id]: _fixed, ...rest }) => rest);
      setCurrentUser({ ...currentUser, ...res.data.user });
      toast.success("Profile photo updated!");
    } catch {
      toast.error("Failed to upload photo");
    } finally {
      setUploading(false);
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    if (statusChanged && !socketRef.current?.connected) {
      toast.error("Serverga ulanish yo'q, birozdan keyin urinib ko'ring");
      return;
    }
    setSaving(true);
    try {
      let next = currentUser;
      if (nameChanged || usernameChanged) {
        const res = await api.put<{ user: PublicUser }>("/auth/profile", {
          ...(nameChanged && { displayName: name.trim() }),
          ...(usernameChanged && { username: username || null }),
        });
        next = { ...next, ...res.data.user };
      }
      if (statusChanged) {
        // Goes over the socket so friends see it straight away.
        const status = { statusText: newStatusText, statusEmoji: newStatusEmoji };
        socketRef.current?.emit("status:update", status);
        next = { ...next, ...status };
      }
      setCurrentUser(next);
      toast.success("Profile updated!");
      if (!isInline) onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? "An error occurred");
    } finally {
      setSaving(false);
    }
  };

  const logout = () => {
    if (!window.confirm("Haqiqatan ham hisobdan chiqmoqchimisiz?")) return;
    onClose();
    onLogout?.();
  };

  const form = (
    <form className="pf-form" onSubmit={save}>
      <div className="pf-body">
        <div className="pf-hero">
          <div className="pf-photo">
            {avatarUrl ? (
              <button
                type="button"
                className="pf-avatar"
                onClick={() => setLightboxUrl(avatarUrl)}
                aria-label="Open photo"
              >
                <img
                  src={avatarUrl}
                  alt=""
                  onError={() =>
                    setBrokenAvatarIds((prev) => ({ ...prev, [currentUser.id]: true }))
                  }
                />
              </button>
            ) : (
              <div className="pf-avatar">{getInitialLetter(currentUser.displayName)}</div>
            )}
            <label className={`pf-photo-edit${uploading ? " busy" : ""}`} title="Change photo">
              <Camera size={17} variant="Linear" color="currentColor" />
              <input
                type="file"
                accept="image/*"
                aria-label="Change photo"
                disabled={uploading}
                onChange={changePhoto}
              />
            </label>
          </div>
          <strong>{name.trim() || currentUser.displayName}</strong>
          <span>{uploading ? "Rasm yuklanmoqda..." : currentUser.email}</span>
        </div>

        <Group
          title="Account"
          note="Username orqali sizni topishadi: lotin harflari, raqam va _"
        >
          <label className="st-row">
            <span className="st-row-text">Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Display name"
              maxLength={40}
            />
          </label>
          <label className="st-row">
            <span className="st-row-text">Username</span>
            <span className="pf-username">
              <i>@</i>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ""))}
                placeholder="username"
                maxLength={30}
                autoCapitalize="none"
                spellCheck={false}
              />
            </span>
          </label>
        </Group>

        <Group title="Status">
          <div className="pf-status">
            <input
              type="text"
              className="pf-emoji"
              value={statusEmoji}
              onChange={(e) => setStatusEmoji(e.target.value)}
              placeholder="🎯"
              aria-label="Status emoji"
              maxLength={4}
            />
            <input
              type="text"
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="What are you up to?"
              aria-label="Status text"
              maxLength={100}
            />
            {(statusText || statusEmoji) && (
              <button
                type="button"
                className="st-btn quiet"
                onClick={() => {
                  setStatusEmoji("");
                  setStatusText("");
                }}
              >
                Tozalash
              </button>
            )}
          </div>
          <div className="pf-presets">
            {STATUS_PRESETS.map((preset) => (
              <button
                key={preset.text}
                type="button"
                className={preset.text === statusText ? "active" : undefined}
                onClick={() => {
                  setStatusEmoji(preset.emoji);
                  setStatusText(preset.text);
                }}
              >
                {preset.emoji} {preset.text}
              </button>
            ))}
          </div>
        </Group>
      </div>

      <footer className="pf-footer">
        {onLogout && (
          <button type="button" className="st-btn danger" onClick={logout}>
            <LogoutCurve size={17} variant="Linear" color="currentColor" />
            Log out
          </button>
        )}
        <button type="submit" className="st-btn primary" disabled={!canSave}>
          {saving ? "Saving..." : "Save"}
        </button>
      </footer>
    </form>
  );

  if (isInline) {
    return (
      <div className="mobile-standalone-tab-view">
        <div className="mobile-tab-header">
          <h3>Profile</h3>
        </div>
        {form}
      </div>
    );
  }

  return (
    <div className="lightbox-overlay st-overlay" onClick={onClose}>
      <div
        className="pf-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Profile"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="st-close" onClick={onClose} aria-label="Close">
          <CloseCircle size={21} variant="Linear" color="currentColor" />
        </button>
        {form}
      </div>
    </div>
  );
}
