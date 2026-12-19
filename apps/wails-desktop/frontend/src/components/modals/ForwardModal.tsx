import toast from "react-hot-toast";
import { Bookmark2 } from "iconsax-react";
import { api } from "../../lib/api";
import { PublicUser } from "../../types";
import { readAxiosMessage } from "../../utils/formatters";
import { FadeOut } from "../window/FadeOut";

interface ForwardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: PublicUser | null;
  users: PublicUser[];
  selectedMessageIds: Set<string>;
  onForwardComplete: () => void;
}

export function ForwardModal({
  isOpen,
  onClose,
  currentUser,
  users,
  selectedMessageIds,
  onForwardComplete,
}: ForwardModalProps) {
  if (!isOpen || !currentUser) return null;

  const handleForwardToUser = async (targetUserId: string, targetName: string, isSaved: boolean = false) => {
    try {
      await api.post("/messages/forward", {
        messageIds: [...selectedMessageIds],
        recipientId: targetUserId,
      });
      if (isSaved) {
        toast.success(`${selectedMessageIds.size} ta xabar saqlandi`);
      } else {
        toast.success(`${targetName}: ${selectedMessageIds.size} ta xabar yuborildi`);
      }
    } catch (err) {
      toast.error(readAxiosMessage(err, isSaved ? "Saqlab bo'lmadi" : "Yuborib bo'lmadi"));
    }
    onForwardComplete();
    onClose();
  };

  return (
    <FadeOut className="forward-modal-overlay" onClick={onClose}>
      <div className="forward-modal" onClick={(e) => e.stopPropagation()}>
        <h3>Kimga yuborilsin</h3>
        <div className="forward-user-list">
          {/* Saved Messages (self) */}
          <button
            className="forward-user-item"
            onClick={() => void handleForwardToUser(currentUser.id, "Saqlangan xabarlar", true)}
          >
            <span className="forward-user-avatar saved-avatar" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Bookmark2 size={16} variant="Linear" color="#ffffff" />
            </span>
            <span className="forward-user-name">Saqlangan xabarlar</span>
          </button>
          {users
            .filter((u) => u.id !== currentUser.id)
            .map((u) => (
              <button
                key={u.id}
                className="forward-user-item"
                onClick={() => void handleForwardToUser(u.id, u.displayName, false)}
              >
                <span className="forward-user-avatar">
                  {u.displayName.charAt(0).toUpperCase()}
                </span>
                <span className="forward-user-name">{u.displayName}</span>
              </button>
            ))}
        </div>
        <button className="forward-close-btn" onClick={onClose}>
          Bekor qilish
        </button>
      </div>
    </FadeOut>
  );
}
