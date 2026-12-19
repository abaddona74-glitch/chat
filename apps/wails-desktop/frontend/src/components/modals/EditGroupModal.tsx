import { FadeOut } from "../window/FadeOut";

interface EditGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  editGroupName: string;
  setEditGroupName: (name: string) => void;
  onSaveGroupName: () => void | Promise<void>;
}

export function EditGroupModal({
  isOpen,
  onClose,
  editGroupName,
  setEditGroupName,
  onSaveGroupName,
}: EditGroupModalProps) {
  if (!isOpen) return null;

  return (
    <FadeOut className="lightbox-overlay" onClick={onClose}>
      <div className="create-group-dialog" onClick={(e) => e.stopPropagation()}>
        <h3>Guruhni tahrirlash</h3>
        <input
          type="text"
          placeholder="Guruh nomi"
          value={editGroupName}
          onChange={(e) => setEditGroupName(e.target.value)}
          autoFocus
          maxLength={100}
        />
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn-primary"
            style={{ flex: 1, padding: 10, borderRadius: 10 }}
            onClick={() => void onSaveGroupName()}
          >
            Saqlash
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
