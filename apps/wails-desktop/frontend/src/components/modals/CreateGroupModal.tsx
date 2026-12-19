import { BotBadge } from "../chat/BotParts";
import { PublicUser } from "../../types";
import { FadeOut } from "../window/FadeOut";

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  newGroupName: string;
  setNewGroupName: (name: string) => void;
  users: PublicUser[];
  newGroupMembers: string[];
  setNewGroupMembers: (members: string[]) => void;
  onCreateGroup: () => void;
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
  if (!isOpen) return null;

  return (
    <FadeOut className="lightbox-overlay" onClick={onClose}>
      <div className="create-group-dialog" onClick={(e) => e.stopPropagation()}>
        <h3>Yangi guruh</h3>
        <input
          type="text"
          placeholder="Guruh nomi"
          value={newGroupName}
          onChange={(e) => setNewGroupName(e.target.value)}
          autoFocus
        />
        <div className="group-member-select">
          <h4>A'zolarni tanlang:</h4>
          {users.map((user) => (
            <label key={user.id} className="group-member-checkbox">
              <input
                type="checkbox"
                checked={newGroupMembers.includes(user.id)}
                onChange={(e) => {
                  if (e.target.checked) {
                    setNewGroupMembers([...newGroupMembers, user.id]);
                  } else {
                    setNewGroupMembers(
                      newGroupMembers.filter((id) => id !== user.id),
                    );
                  }
                }}
              />
              <span>{user.displayName}</span>
              {user.isBot && <BotBadge />}
            </label>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn-primary"
            style={{ flex: 1, padding: 10, borderRadius: 10 }}
            onClick={onCreateGroup}
          >
            Yaratish ({newGroupMembers.length} a'zo)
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
