import { Back, CloseCircle } from "iconsax-react";
import { Dispatch, SetStateAction } from "react";

type ReplyBarProps = {
  replyingToMessage: { id: string; senderName: string; text: string; isGroup: boolean; };
  setReplyingToMessage: Dispatch<SetStateAction<{ id: string; senderName: string; text: string; isGroup: boolean; } | null>>;
};

export function ReplyBar({
  replyingToMessage,
  setReplyingToMessage,
}: ReplyBarProps) {
  return (
    <div className="composer-action-bar reply-bar">
      <div className="composer-action-icon">
        <Back size={18} variant="Linear" />
      </div>
      <div className="composer-action-details">
        <span className="composer-action-title">
          {replyingToMessage.senderName}ga javob
        </span>
        <span className="composer-action-preview">
          {replyingToMessage.text}
        </span>
      </div>
      <button
        type="button"
        className="composer-action-close"
        onClick={() => setReplyingToMessage(null)}
        title="Bekor qilish (Esc)"
      >
        <CloseCircle size={18} variant="Linear" />
      </button>
    </div>
  );
}
