import { Dialog } from "../window/Dialog";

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
    <Dialog label="Guruhni tahrirlash" className="create-group-dialog" onClose={onClose}>
      <h3>Guruhni tahrirlash</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onSaveGroupName();
        }}
      >
        <input
          type="text"
          placeholder="Guruh nomi"
          aria-label="Guruh nomi"
          value={editGroupName}
          onChange={(e) => setEditGroupName(e.target.value)}
          autoFocus
          maxLength={100}
        />
        <div className="confirm-actions">
          <button type="button" onClick={onClose}>
            Bekor qilish
          </button>
          <button type="submit" className="primary" disabled={!editGroupName.trim()}>
            Saqlash
          </button>
        </div>
      </form>
    </Dialog>
  );
}
