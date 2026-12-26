import { CloseCircle } from "iconsax-react";
import type { WaitingInvite } from "../../hooks/useGameInvites";
import type { GameAnswer } from "../../types";
import { readyCount } from "../../lib/gameInvites";
import { ChatAvatar } from "./ChatAvatar";
import { InviteAnswers } from "./GameInviteCard";

type GameInviteBannerProps = {
  waiting: WaitingInvite;
  onAnswer: (answer: GameAnswer) => Promise<void>;
  onOpen: () => void;
  onDismiss: () => void;
};

/** An invite from a chat that isn't on the screen. It stays until it is answered, hidden or over. */
export function GameInviteBanner({ waiting, onAnswer, onOpen, onDismiss }: GameInviteBannerProps) {
  const { invite, senderId, senderName, avatarUrl, groupName } = waiting;
  const ready = readyCount(invite);
  return (
    <div className="invite-banner" role="alertdialog" aria-label={`${senderName}: ${invite.game} o'ynaymizmi?`}>
      <div className="invite-banner-top">
        <button type="button" className="invite-banner-chat" title="Suhbatni ochish" onClick={onOpen}>
          <ChatAvatar id={senderId} name={senderName} url={avatarUrl} />
          <span className="pick-name">
            <span>{invite.game} o'ynaymizmi?</span>
            <small>{groupName ? `${senderName}, ${groupName}` : senderName}</small>
          </span>
        </button>
        <button type="button" className="invite-banner-close" aria-label="Yashirish" title="Yashirish" onClick={onDismiss}>
          <CloseCircle size={20} variant="Linear" color="currentColor" />
        </button>
      </div>
      <InviteAnswers isFull={Boolean(invite.slots) && ready >= invite.slots!} onAnswer={onAnswer} />
    </div>
  );
}
