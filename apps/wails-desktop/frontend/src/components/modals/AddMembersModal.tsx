import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { Group, PublicUser } from "../../types";
import { Dialog } from "../window/Dialog";
import { asSearch, isNamed, PeoplePicker } from "./PeoplePicker";

interface AddMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeGroup: Group | null;
  users: PublicUser[];
  addMemberIds: string[];
  setAddMemberIds: (ids: string[]) => void;
  onAddMembers: () => void;
}

export function AddMembersModal({
  isOpen,
  onClose,
  activeGroup,
  users,
  addMemberIds,
  setAddMemberIds,
  onAddMembers,
}: AddMembersModalProps) {
  const [query, setQuery] = useState("");
  /** Bots found by name; people are added only from one's own chats. */
  const [foundBots, setFoundBots] = useState<PublicUser[]>([]);
  const search = asSearch(query);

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

  const availableUsers = [...users, ...foundBots.filter((b) => !users.some((u) => u.id === b.id))]
    .filter((u) => !activeGroup.members?.some((m) => m.userId === u.id))
    .filter((u) => addMemberIds.includes(u.id) || (isNamed(u, search) && (search || users.includes(u))));

  return (
    <Dialog label="A'zo qo'shish" className="create-group-dialog" onClose={onClose}>
      <h3>{activeGroup.name}: a'zo qo'shish</h3>
      <input
        type="text"
        placeholder="Qidirish yoki bot username"
        aria-label="A'zo yoki bot qidirish"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />
      <PeoplePicker
        users={availableUsers}
        chosen={addMemberIds}
        onChange={setAddMemberIds}
        empty={search ? "Hech kim topilmadi" : "Qo'shish mumkin bo'lgan foydalanuvchi yo'q"}
      />
      <div className="confirm-actions">
        <button type="button" onClick={onClose}>
          Bekor qilish
        </button>
        <button type="button" className="primary" disabled={addMemberIds.length === 0} onClick={onAddMembers}>
          {addMemberIds.length > 0 ? `Qo'shish (${addMemberIds.length})` : "Qo'shish"}
        </button>
      </div>
    </Dialog>
  );
}
