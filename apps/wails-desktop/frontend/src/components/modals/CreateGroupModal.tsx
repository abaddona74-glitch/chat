import { useEffect, useState } from "react";
import { PublicUser } from "../../types";
import { Dialog } from "../window/Dialog";
import { asSearch, isNamed, PeoplePicker } from "./PeoplePicker";

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  newGroupName: string;
  setNewGroupName: (name: string) => void;
  users: PublicUser[];
  newGroupMembers: string[];
  setNewGroupMembers: (members: string[]) => void;
  onCreateGroup: () => Promise<void>;
}

export function CreateGroupModal({
  isOpen,
  onClose,
  newGroupName,
  setNewGroupName,
  users,
  newGroupMembers,
  setNewGroupMembers,
  onCreateGroup,
}: CreateGroupModalProps) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) setQuery("");
  }, [isOpen]);

  if (!isOpen) return null;

  const search = asSearch(query);
  const count = newGroupMembers.length;

  return (
    <Dialog label="Yangi guruh" className="create-group-dialog" onClose={onClose}>
      <h3>Yangi guruh</h3>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await onCreateGroup();
          setBusy(false);
        }}
      >
        <input
          type="text"
          placeholder="Guruh nomi"
          aria-label="Guruh nomi"
          value={newGroupName}
          onChange={(e) => setNewGroupName(e.target.value)}
          maxLength={100}
          autoFocus
        />
        <input
          type="text"
          placeholder="Kimni qo'shamiz?"
          aria-label="A'zo qidirish"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <PeoplePicker
          users={users.filter((u) => isNamed(u, search))}
          chosen={newGroupMembers}
          onChange={setNewGroupMembers}
          empty={search ? "Hech kim topilmadi" : "Avval do'st qo'shing: guruhga suhbatdoshlaringizni qo'shasiz."}
        />
        <div className="confirm-actions">
          <button type="button" onClick={onClose}>
            Bekor qilish
          </button>
          <button type="submit" className="primary" disabled={busy || !newGroupName.trim() || count === 0}>
            {count > 0 ? `Yaratish (${count} a'zo)` : "Yaratish"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
