import { Game } from "iconsax-react";
import { useState } from "react";
import { useMinutesLeft } from "../../hooks/useMinutesLeft";
import { ANSWERS, ANSWER_ABOUT, answerOf, readyCount } from "../../lib/gameInvites";
import { isWailsRuntime } from "../../platform/bridge";
import type { GameAnswer, GameInvite } from "../../types";

type GameInviteCardProps = {
  invite: GameInvite;
  senderId: string;
  currentUserId: string;
  isGroup: boolean;
  nameOf: (userId?: string) => string | undefined;
  onAnswer: (inviteId: string, answer: GameAnswer) => Promise<void>;
  onOpenGame: (steamAppId: number) => void;
};

const timeText = (minutes: number) => (minutes > 1 ? `${minutes} daqiqa qoldi` : "1 daqiqadan kam qoldi");

/** The answers as buttons; the one given stays pressed and can be changed while there is time. */
export function InviteAnswers({
  chosen,
  isFull = false,
  onAnswer,
}: {
  chosen?: GameAnswer;
  /** Nobody else fits in the team. */
  isFull?: boolean;
  onAnswer: (answer: GameAnswer) => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="invite-answers">
      {ANSWERS.map(({ answer, label }) => (
        <button
          key={answer}
          type="button"
          className={`invite-answer ${answer.toLowerCase()}`}
          aria-pressed={chosen === answer}
          disabled={busy || (answer === "YES" && isFull && chosen !== "YES")}
          onClick={async () => {
            if (chosen === answer) return;
            setBusy(true);
            await onAnswer(answer);
            setBusy(false);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** "Shall we play?" in the chat: who comes, how long it stands, and the buttons to answer. */
export function GameInviteCard({
  invite,
  senderId,
  currentUserId,
  isGroup,
  nameOf,
  onAnswer,
  onOpenGame,
}: GameInviteCardProps) {
  const minutes = useMinutesLeft(invite.expiresAt);
  const isMine = senderId === currentUserId;
  const myAnswer = answerOf(invite, currentUserId);
  const ready = readyCount(invite);
  const isFull = Boolean(invite.slots) && ready >= invite.slots!;
  const nameFor = (userId: string) => (userId === currentUserId ? "Siz" : (nameOf(userId) ?? "Guruh a'zosi"));
  const namesWith = (answer: GameAnswer) =>
    invite.answers.filter((a) => a.answer === answer).map((a) => nameFor(a.userId)).join(", ");
  const friend = isGroup ? undefined : invite.answers[0];
  const canOpen = isWailsRuntime && invite.steamAppId && minutes > 0 && (isMine || myAnswer === "YES");

  return (
    <div className="game-invite">
      <div className="game-invite-head">
        <span className="game-invite-icon">
          <Game size={24} variant="Linear" color="currentColor" />
        </span>
        <div>
          <strong>{invite.game}</strong>
          <span>o'ynaymizmi?</span>
        </div>
      </div>

      {isGroup ? (
        <div className="game-invite-people">
          <b>
            {invite.slots ? `${ready}/${invite.slots} tayyor` : `${ready} kishi tayyor`}
            {isFull && ", jamoa to'ldi"}
          </b>
          <span>{[nameFor(senderId), namesWith("YES")].filter(Boolean).join(", ")}</span>
          {namesWith("SOON") && <span>5 daqiqada: {namesWith("SOON")}</span>}
          {namesWith("NO") && <span>Bora olmaydi: {namesWith("NO")}</span>}
        </div>
      ) : (
        isMine && (
          <div className="game-invite-people">
            {friend ? (
              <b>
                {nameFor(friend.userId)} {ANSWER_ABOUT[friend.answer]}
              </b>
            ) : (
              <span>{minutes > 0 ? "Javob kutilmoqda" : "Javob bo'lmadi"}</span>
            )}
          </div>
        )
      )}

      {!isMine && minutes > 0 && (
        <InviteAnswers chosen={myAnswer} isFull={isFull} onAnswer={(answer) => onAnswer(invite.id, answer)} />
      )}
      {!isMine && !isGroup && minutes === 0 && myAnswer && (
        <div className="game-invite-people">
          <span>Javobingiz: {ANSWERS.find((a) => a.answer === myAnswer)?.label}</span>
        </div>
      )}
      {canOpen && (
        <button type="button" className="game-invite-open" onClick={() => onOpenGame(invite.steamAppId!)}>
          O'yinni ochish
        </button>
      )}
      <small className="game-invite-time">{minutes > 0 ? timeText(minutes) : "Taklif muddati tugagan"}</small>
    </div>
  );
}
