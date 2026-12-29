import { CallRemove } from "iconsax-react";
import type { ReminderCall } from "../../lib/reminders";
import { ChatAvatar } from "../chat/ChatAvatar";

type ReminderCallCardProps = {
  call: ReminderCall;
  onFinish: (then?: "done" | "later") => void;
};

/** An answered call of the reminder bot: what it says, and what to do about it. */
export function ReminderCallCard({ call, onFinish }: ReminderCallCardProps) {
  return (
    <div className="reminder-call" role="dialog" aria-label={`${call.bot.name}: ${call.text}`}>
      <div className="reminder-call-top">
        <ChatAvatar id={call.bot.id} name={call.bot.name} url={call.bot.avatarUrl} />
        <span className="pick-name">
          <span>{call.bot.name}</span>
          <small>Shuni qilishing kerak edi</small>
        </span>
        <button type="button" className="reminder-call-end" aria-label="Go'shakni qo'yish" title="Go'shakni qo'yish" onClick={() => onFinish()}>
          <CallRemove size={20} variant="Bold" color="currentColor" />
        </button>
      </div>
      <p>{call.text}</p>
      <div className="confirm-actions">
        <button type="button" onClick={() => onFinish("later")}>
          10 daqiqadan keyin
        </button>
        <button type="button" className="primary" onClick={() => onFinish("done")}>
          Bajardim
        </button>
      </div>
    </div>
  );
}
