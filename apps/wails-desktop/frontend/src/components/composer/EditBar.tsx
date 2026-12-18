import { Edit2, CloseCircle } from "iconsax-react";

type EditBarProps = {
  editingMessage: { id: string; text: string; isGroup: boolean; };
  handleCancelEdit: () => void;
};

export function EditBar({
  editingMessage,
  handleCancelEdit,
}: EditBarProps) {
  return (
    <div className="composer-action-bar edit-bar">
      <div className="composer-action-icon">
        <Edit2 size={18} variant="Linear" />
      </div>
      <div className="composer-action-details">
        <span className="composer-action-title">Xabarni tahrirlash</span>
        <span className="composer-action-preview">
          {editingMessage.text}
        </span>
      </div>
      <button
        type="button"
        className="composer-action-close"
        onClick={handleCancelEdit}
        title="Bekor qilish (Esc)"
      >
        <CloseCircle size={18} variant="Linear" />
      </button>
    </div>
  );
}
