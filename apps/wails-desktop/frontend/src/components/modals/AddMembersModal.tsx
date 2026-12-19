import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { Group, PublicUser } from "../../types";
import { BotBadge } from "../chat/BotParts";
import {
  hasUsableAvatar,
  normalizeFileUrl,
  getInitialLetter,
} from "../../utils/formatters";
import { FadeOut } from "../window/FadeOut";

interface AddMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeGroup: Group | null;
  users: PublicUser[];
  addMemberIds: string[];
  setAddMemberIds: (ids: string[]) => void;
  brokenAvatarIds: Record<string, true>;
  setBrokenAvatarIds: React.Dispatch<
    React.SetStateAction<Record<string, true>>
  >;
  onAddMembers: () => void;
}

export function AddMembersModal({
  isOpen,
  onClose,
  activeGroup,
  users,
  addMemberIds,
  setAddMemberIds,
  brokenAvatarIds,
  setBrokenAvatarIds,
  onAddMembers,
}: AddMembersModalProps) {
  const [query, setQuery] = useState("");
  /** Bots found by name; people are added only from one's own chats. */
  const [foundBots, setFoundBots] = useState<PublicUser[]>([]);
  const search = query.trim().replace(/^@/, "").toLowerCase();

  useEffect(() => {
    if (!isOpen) setQuery("");
  }, [isOpen]);

  useEffect(() => {
    if (search.length < 3) return;
    let stale = false;
    const timer = window.setTimeout(() => {
      api
        .get<{ users: PublicUser[] }>("/friends/search", { params: { q: search } })
        .then(({ data }) => {
          if (stale) return;
          const bots = data.users.filter((u) => u.isBot);
          // Those found before stay, so a chosen one does not vanish from the list.
          setFoundBots((prev) => [...prev.filter((p) => !bots.some((b) => b.id === p.id)), ...bots]);
        })
        .catch(() => undefined);
    }, 300);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [search]);

  if (!isOpen || !activeGroup) return null;

  const matches = (u: PublicUser) =>
    u.displayName.toLowerCase().includes(search) || Boolean(u.username?.toLowerCase().includes(search));
  const availableUsers = [...users, ...foundBots.filter((b) => !users.some((u) => u.id === b.id))]
    .filter((u) => !activeGroup.members?.some((m) => m.userId === u.id))
    .filter((u) => addMemberIds.includes(u.id) || (matches(u) && (search || users.includes(u))));

  return (
    <FadeOut className="lightbox-overlay" onClick={onClose}>
      <div className="create-group-dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{activeGroup.name}: a'zo qo'shish</h3>
        <input
          type="text"
          placeholder="Qidirish yoki bot username"
          aria-label="A'zo yoki bot qidirish"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="group-member-select">
          {availableUsers.map((user) => (
            <label key={user.id} className="group-member-checkbox">
              <input
                type="checkbox"
                checked={addMemberIds.includes(user.id)}
                onChange={(e) => {
                  if (e.target.checked) {
                    setAddMemberIds([...addMemberIds, user.id]);
                  } else {
                    setAddMemberIds(
                      addMemberIds.filter((id) => id !== user.id),
                    );
                  }
                }}
              />
              {hasUsableAvatar(user.avatarUrl) && !brokenAvatarIds[user.id] ? (
                <img
                  src={normalizeFileUrl(user.avatarUrl)}
                  alt=""
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    objectFit: "cover",
                  }}
                  onError={() =>
                    setBrokenAvatarIds((prev) => ({
                      ...prev,
                      [user.id]: true,
                    }))
                  }
                />
              ) : (
                <div
                  className="user-avatar"
                  style={{
                    width: 24,
                    height: 24,
                    fontSize: 10,
                    flexShrink: 0,
                  }}
                >
                  {getInitialLetter(user.displayName)}
                </div>
              )}
              <span>{user.displayName}</span>
              {user.isBot && <BotBadge />}
            </label>
          ))}
          {availableUsers.length === 0 && (
            <p style={{ color: "var(--text-muted)", textAlign: "center" }}>
              {search ? "Hech kim topilmadi" : "Qo'shish mumkin bo'lgan foydalanuvchi yo'q"}
            </p>
          )}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn-primary"
            style={{ flex: 1, padding: 10, borderRadius: 10 }}
            onClick={onAddMembers}
          >
            Qo'shish ({addMemberIds.length})
          </button>
          <button
            style={{
              flex: 1,
              padding: 10,
              borderRadius: 10,
              border: "1px solid var(--line)",
            }}
            onClick={onClose}
          >
            Bekor qilish
          </button>
        </div>
      </div>
    </FadeOut>
  );
}
