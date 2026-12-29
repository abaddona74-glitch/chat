import { memo, type CSSProperties, type ReactNode } from "react";
import { Clock } from "iconsax-react";
import type { GameAnswer, GroupMessage, Message, PublicUser } from "../../types";
import {
  avatarTint,
  clockTime,
  formatReadReceiptTime,
  getInitialLetter,
  hasUsableAvatar,
  normalizeFileUrl,
} from "../../utils/formatters";
import { GameInviteCard } from "./GameInviteCard";
import { InlineKeyboard } from "./BotButtons";
import { PhotoAlbum } from "./PhotoAlbum";
import { ReadTicks, bubbleClass, captionOf, renderMessage, renderTextWithLinks } from "../../utils/messageUtils";

export type ChatMessage = Message | GroupMessage;

export type VoiceQueueItem = { id: string; src: string; durationSec?: number | null };

/** Callbacks shared by every row. Must keep the same identity between renders. */
export type MessageRowActions = {
  nameOf: (userId?: string) => string | undefined;
  select: (messageId: string, range: boolean) => void;
  openMenu: (message: ChatMessage, x: number, y: number) => void;
  jumpTo: (messageId?: string | null) => void;
  react: (messageId: string, emoji: string) => void;
  pressBotButton: (message: ChatMessage, data: string) => Promise<void>;
  /** Starts asking the same inline bot. */
  askBot: (username: string) => void;
  openImage: (url: string) => void;
  openMention: (userId: string) => void;
  openProfile: (user: PublicUser) => void;
  avatarFailed: (userId: string) => void;
  answerInvite: (inviteId: string, answer: GameAnswer) => Promise<void>;
  openGame: (steamAppId: number) => void;
};

type MessageRowProps = {
  /** The newest one when the row is an album. */
  message: ChatMessage;
  /** Photos sent together; `allReactions` comes only with it. */
  album?: ChatMessage[];
  allReactions?: Record<string, Record<string, string[]>>;
  isGroup: boolean;
  currentUserId: string;
  sender?: PublicUser;
  /** First and last message of a run by one sender (groups only). */
  startsRun: boolean;
  endsRun: boolean;
  avatarBroken: boolean;
  isSelectionMode: boolean;
  isSelected: boolean;
  reactions?: Record<string, string[]>;
  voiceQueue?: VoiceQueueItem[];
  actions: MessageRowActions;
};

const clock = (date: string) =>
  clockTime(date);

function seenByLines(message: GroupMessage, nameOf: MessageRowActions["nameOf"]): string {
  const seen = (message.seenBy ?? []).filter((s) => s.userId !== message.senderId);
  if (seen.length === 0) return "Hali hech kim ko'rmagan";
  const lines = seen.map((s) => {
    const name = s.user?.displayName || nameOf(s.userId) || "Guruh a'zosi";
    return `• ${name}${s.seenAt ? ` (${formatReadReceiptTime(s.seenAt)})` : ""}`;
  });
  return `Ko'rganlar:\n${lines.join("\n")}`;
}

function replyPreview(reply: Partial<ChatMessage>): string {
  if (reply.type === "FILE") {
    return captionOf(reply) || (reply.fileName ? `Fayl: ${reply.fileName}` : "Fayl");
  }
  if (reply.type === "VOICE") return "Ovozli xabar";
  if (reply.type === "LOCATION") return "Geolokatsiya";
  return reply.text || "Xabar";
}

/** Reactions of every photo in the album, shown as the album's own. */
function albumReactions(
  album: ChatMessage[],
  all: Record<string, Record<string, string[]>>,
): Record<string, string[]> {
  const merged: Record<string, string[]> = {};
  for (const { id } of album) {
    for (const [emoji, userIds] of Object.entries(all[id] ?? {})) {
      merged[emoji] = [...new Set([...(merged[emoji] ?? []), ...userIds])];
    }
  }
  return merged;
}

export const MessageRow = memo(function MessageRow({
  message,
  album,
  allReactions,
  isGroup,
  currentUserId,
  sender,
  startsRun,
  endsRun,
  avatarBroken,
  isSelectionMode,
  isSelected,
  reactions: ownReactions,
  voiceQueue,
  actions,
}: MessageRowProps) {
  const reactions = album ? albumReactions(album, allReactions ?? {}) : ownReactions;
  const react = (emoji: string) => {
    const has = (id: string, userId?: string) => {
      const userIds = allReactions?.[id]?.[emoji];
      return userId ? userIds?.includes(userId) : userIds?.length;
    };
    const target =
      album?.find((m) => has(m.id, currentUserId)) ?? album?.find((m) => has(m.id)) ?? message;
    actions.react(target.id, emoji);
  };
  if (isGroup && (message as GroupMessage).isService) {
    return (
      <div id={`msg-${message.id}`} className="service-message" title={clock(message.createdAt)}>
        {message.text}
      </div>
    );
  }
  const isMine = message.senderId === currentUserId;
  const groupMessage = isGroup ? (message as GroupMessage) : null;
  const readAt = isGroup ? null : (message as Message).readAt;
  const isRead = groupMessage ? (groupMessage.seenBy?.length ?? 0) > 0 : Boolean(readAt);
  const senderName = sender?.displayName;

  // An album is drawn by its newest photo, and that is the one with the text.
  const caption = message.gameInvite ? "" : captionOf(message);

  let timeTitle: string;
  if (message.isPending) timeTitle = "Yuborilmoqda...";
  else if (!isMine) timeTitle = `Qabul qilindi: ${clock(message.createdAt)}`;
  else if (groupMessage) {
    const seen = seenByLines(groupMessage, actions.nameOf);
    timeTitle = seen.startsWith("Ko'rganlar")
      ? seen
      : `Yetkazildi: ${clock(message.createdAt)}\n${seen}`;
  } else {
    timeTitle = `Yetkazildi: ${clock(message.createdAt)}\n${
      readAt ? `O'qildi: ${formatReadReceiptTime(readAt)}` : "Hali o'qilmagan"
    }`;
  }

  let quote: ReactNode = null;
  if (message.replyTo) {
    const reply = message.replyTo;
    const replySender =
      reply.senderId === currentUserId
        ? "Siz"
        : (reply as Partial<GroupMessage>).sender?.displayName ||
          actions.nameOf(reply.senderId) ||
          (isGroup ? "Guruh a'zosi" : "Suhbatdosh");
    quote = (
      <div
        className="msg-reply-quote"
        onClick={(e) => {
          e.stopPropagation();
          actions.jumpTo(message.replyToId);
        }}
      >
        <div className="msg-reply-quote-body">
          <span className="msg-reply-quote-sender">{replySender}</span>
          <span className="msg-reply-quote-text">{replyPreview(reply)}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      id={album ? undefined : `msg-${message.id}`}
      className={`message-row${isGroup ? " in-group" : ""}${isMine ? " mine" : ""}${isSelectionMode ? " selectable" : ""}${isSelected ? " selected" : ""}`}
      onClick={(e) => {
        if (isSelectionMode) actions.select(message.id, e.shiftKey);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (isSelectionMode) actions.select(message.id, false);
        else actions.openMenu(message, e.clientX, e.clientY);
      }}
    >
      {isSelectionMode && (
        <label className="msg-checkbox" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={isSelected}
            onChange={(e) =>
              actions.select(
                message.id,
                e.nativeEvent instanceof MouseEvent && e.nativeEvent.shiftKey,
              )
            }
          />
        </label>
      )}
      {isGroup && !isMine && (
        <span className="msg-avatar">
          {endsRun && (
            <button
              type="button"
              className="gp-avatar"
              aria-label={senderName ?? "Profil"}
              onClick={() => {
                if (!isSelectionMode && sender) actions.openProfile(sender);
              }}
            >
              {hasUsableAvatar(sender?.avatarUrl) && !avatarBroken ? (
                <img
                  src={normalizeFileUrl(sender?.avatarUrl)}
                  alt=""
                  onError={() => actions.avatarFailed(message.senderId)}
                />
              ) : (
                <i style={{ background: avatarTint(message.senderId) }}>
                  {getInitialLetter(senderName ?? "?")}
                </i>
              )}
            </button>
          )}
        </span>
      )}
      <article
        className={isMine ? "message mine" : "message"}
        title={groupMessage && isMine ? seenByLines(groupMessage, actions.nameOf) : undefined}
      >
        {!isGroup && quote}
        <div className={bubbleClass(message as Message)}>
          {isGroup && !isMine && startsRun && (
            <small
              className="group-sender"
              style={{ "--sender": avatarTint(message.senderId) } as CSSProperties}
            >
              {senderName ?? "?"}
            </small>
          )}
          {message.viaBot && (
            <button
              type="button"
              className="msg-via"
              title="Shu botdan foydalanish"
              onClick={(e) => {
                if (isSelectionMode) return;
                e.stopPropagation();
                actions.askBot(message.viaBot!);
              }}
            >
              @{message.viaBot} orqali
            </button>
          )}
          {isGroup && quote}
          {album ? (
            <PhotoAlbum photos={album} actions={actions} />
          ) : message.gameInvite ? (
            <GameInviteCard
              invite={message.gameInvite}
              senderId={message.senderId}
              currentUserId={currentUserId}
              isGroup={isGroup}
              nameOf={actions.nameOf}
              onAnswer={actions.answerInvite}
              onOpenGame={actions.openGame}
            />
          ) : (
            renderMessage(
              message as Message,
              actions.openImage,
              isMine,
              actions.openMention,
              voiceQueue,
              isMine ? "Siz" : senderName,
            )
          )}
          {caption && (
            <span className="message-text message-caption">
              {renderTextWithLinks(caption, actions.openMention)}
            </span>
          )}
          <time title={timeTitle}>
            {message.editedAt && (
              <span className="msg-edited-tag" title={clock(message.editedAt)}>
                tahrirlangan
              </span>
            )}
            {clock(message.createdAt)}
            {(message.isPending || isMine) && (
              <span
                className={`msg-check${isRead ? " read" : ""}`}
                style={{ display: "inline-flex", alignItems: "center", cursor: "help" }}
              >
                {message.isPending ? (
                  <Clock size="12" variant="Linear" />
                ) : (
                  <ReadTicks read={isRead} />
                )}
              </span>
            )}
          </time>
        </div>
        {message.replyMarkup && (
          <InlineKeyboard message={message} onPress={actions.pressBotButton} />
        )}
        {reactions && Object.keys(reactions).length > 0 && (
          <div className="msg-reactions-row">
            {Object.entries(reactions).map(([emoji, userIds]) => (
              <button
                key={emoji}
                type="button"
                className={`msg-reaction-badge${userIds.includes(currentUserId) ? " active" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  react(emoji);
                }}
              >
                <span>{emoji}</span>
                <span className="msg-reaction-count">{userIds.length}</span>
              </button>
            ))}
          </div>
        )}
      </article>
    </div>
  );
});
