import { Fragment, useMemo, useRef, type Dispatch, type SetStateAction } from "react";
import type { GroupMember, PublicUser } from "../../types";
import { groupAlbums } from "../../utils/albums";
import { daySeparatorLabel, normalizeFileUrl } from "../../utils/formatters";
import {
  MessageRow,
  type ChatMessage,
  type MessageRowActions,
  type VoiceQueueItem,
} from "./MessageRow";

type MessageListProps = {
  messages: ChatMessage[];
  isGroup: boolean;
  currentUserId: string;
  users: PublicUser[];
  members?: GroupMember[];
  reactions: Record<string, Record<string, string[]>>;
  brokenAvatarIds: Record<string, true>;
  isSelectionMode: boolean;
  selectedIds: Set<string>;
  setSelectedIds: Dispatch<SetStateAction<Set<string>>>;
  onOpenMenu: (menu: { x: number; y: number; message: ChatMessage; isGroup: boolean }) => void;
  onReact: (messageId: string, emoji: string, isGroup: boolean) => void;
  onPressBotButton?: MessageRowActions["pressBotButton"];
  onAskBot: MessageRowActions["askBot"];
  onJumpTo: MessageRowActions["jumpTo"];
  onOpenImage: MessageRowActions["openImage"];
  onOpenMention: MessageRowActions["openMention"];
  onOpenProfile: MessageRowActions["openProfile"];
  onAvatarFailed: MessageRowActions["avatarFailed"];
  onAnswerInvite: MessageRowActions["answerInvite"];
  onOpenGame: MessageRowActions["openGame"];
};

export function MessageList(props: MessageListProps) {
  const { messages, isGroup, currentUserId, users, members, isSelectionMode, selectedIds } = props;

  // Rows are memoized, so their callbacks keep one identity and read the latest props here.
  const latest = useRef(props);
  latest.current = props;
  const lastSelectedId = useRef<string | null>(null);

  const actions = useMemo<MessageRowActions>(
    () => ({
      nameOf: (userId) =>
        latest.current.users.find((u) => u.id === userId)?.displayName ??
        latest.current.members?.find((m) => m.userId === userId)?.user?.displayName,
      select: (messageId, range) => {
        const { messages, setSelectedIds } = latest.current;
        const from = range ? messages.findIndex((m) => m.id === lastSelectedId.current) : -1;
        if (from >= 0) {
          const to = messages.findIndex((m) => m.id === messageId);
          const ids = messages.slice(Math.min(from, to), Math.max(from, to) + 1).map((m) => m.id);
          setSelectedIds((prev) => new Set([...prev, ...ids]));
          return;
        }
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (!next.delete(messageId)) next.add(messageId);
          return next;
        });
        lastSelectedId.current = messageId;
      },
      openMenu: (message, x, y) =>
        latest.current.onOpenMenu({ x, y, message, isGroup: latest.current.isGroup }),
      react: (messageId, emoji) =>
        latest.current.onReact(messageId, emoji, latest.current.isGroup),
      pressBotButton: async (message, data) => latest.current.onPressBotButton?.(message, data),
      askBot: (username) => latest.current.onAskBot(username),
      jumpTo: (messageId) => latest.current.onJumpTo(messageId),
      openImage: (url) => latest.current.onOpenImage(url),
      openMention: (userId) => latest.current.onOpenMention(userId),
      openProfile: (user) => latest.current.onOpenProfile(user),
      avatarFailed: (userId) => latest.current.onAvatarFailed(userId),
      answerInvite: (inviteId, answer) => latest.current.onAnswerInvite(inviteId, answer),
      openGame: (steamAppId) => latest.current.onOpenGame(steamAppId),
    }),
    [],
  );

  const voiceQueue = useMemo<VoiceQueueItem[]>(
    () =>
      messages.flatMap((m) => {
        const src = m.type === "VOICE" ? normalizeFileUrl(m.fileUrl) : undefined;
        return src ? [{ id: m.id, src, durationSec: m.durationSec }] : [];
      }),
    [messages],
  );

  const people = useMemo(() => {
    const byId = new Map<string, PublicUser>();
    for (const m of members ?? []) if (m.user) byId.set(m.userId, m.user);
    for (const u of users) byId.set(u.id, u);
    return byId;
  }, [users, members]);

  const rows = useMemo(() => groupAlbums(messages), [messages]);

  return (
    <>
      {rows.map((row, idx) => {
        const message = row[row.length - 1];
        const album = row.length > 1 ? row : undefined;
        const prev = rows[idx - 1]?.[0];
        const next = rows[idx + 1]?.[0];
        const dayLabel = daySeparatorLabel(message.createdAt, prev?.createdAt);
        return (
          <Fragment key={row[0].id}>
            {dayLabel && <div className="day-separator">{dayLabel}</div>}
            <MessageRow
              message={message}
              album={album}
              allReactions={album ? props.reactions : undefined}
              isGroup={isGroup}
              currentUserId={currentUserId}
              sender={
                people.get(message.senderId) ?? ("sender" in message ? message.sender : undefined)
              }
              startsRun={!!dayLabel || prev?.senderId !== message.senderId}
              endsRun={
                next?.senderId !== message.senderId ||
                !!daySeparatorLabel(next.createdAt, message.createdAt)
              }
              avatarBroken={!!props.brokenAvatarIds[message.senderId]}
              isSelectionMode={isSelectionMode}
              isSelected={selectedIds.has(message.id)}
              reactions={props.reactions[message.id]}
              voiceQueue={message.type === "VOICE" ? voiceQueue : undefined}
              actions={actions}
            />
          </Fragment>
        );
      })}
    </>
  );
}
