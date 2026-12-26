import { type Dispatch, type MutableRefObject, type SetStateAction, useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import type { Socket } from "socket.io-client";
import { ANSWER_ABOUT, type Game, type InviteTarget, isOver, rememberGame } from "../lib/gameInvites";
import type { NotificationTarget } from "../lib/notificationTarget";
import { playSound } from "../lib/sounds";
import { OpenSteamGame, isNativeMobileRuntime } from "../platform/bridge";
import type { GameAnswer, GameInvite, Group, GroupMessage, Message, PublicUser } from "../types";

const ACK_MS = 8000;

/** An invite waiting for my answer. */
export type WaitingInvite = {
  messageId: string;
  invite: GameInvite;
  senderId: string;
  senderName: string;
  avatarUrl?: string | null;
  groupName?: string;
  target: NotificationTarget;
};

type InviteUpdate = {
  messageId: string;
  groupId: string | null;
  senderId: string;
  invite: GameInvite;
  answeredBy: string;
  answer: GameAnswer;
};

type GameInvitesOptions = {
  socketRef: MutableRefObject<Socket | null>;
  currentUserIdRef: MutableRefObject<string>;
  users: PublicUser[];
  groups: Group[];
  setMessages: Dispatch<SetStateAction<Message[]>>;
  setGroupMessages: Dispatch<SetStateAction<GroupMessage[]>>;
  notifyIncoming: (title: string, body: string, target?: NotificationTarget, sender?: string) => Promise<void>;
};

const chatOf = (target: NotificationTarget) => (target.chatMode === "group" ? target.groupId : target.userId);

/** In a call the app counts as in use even behind a game, so this looks at the window itself. */
const isWindowInFront = () => !document.hidden && (isNativeMobileRuntime || document.hasFocus());

const withInvite = <T extends { id: string; gameInvite?: GameInvite | null }>(
  messages: T[],
  messageId: string,
  invite: GameInvite,
) => messages.map((m) => (m.id === messageId ? { ...m, gameInvite: invite } : m));

/** "Shall we play?": sends invites, answers them and tells about both. */
export function useGameInvites(options: GameInvitesOptions) {
  const { socketRef, currentUserIdRef, setMessages, setGroupMessages } = options;
  const latest = useRef(options);
  latest.current = options;

  const [waiting, setWaiting] = useState<WaitingInvite[]>([]);
  /** The chat on the screen: its invites are seen as cards there. */
  const openChatIdRef = useRef("");
  const setOpenChat = useCallback((chatId: string) => {
    openChatIdRef.current = chatId;
    if (chatId) setWaiting((prev) => (prev.some((w) => chatOf(w.target) === chatId) ? prev.filter((w) => chatOf(w.target) !== chatId) : prev));
  }, []);

  const dismissInvite = useCallback(
    (messageId: string) => setWaiting((prev) => prev.filter((w) => w.messageId !== messageId)),
    [],
  );

  // An invite whose time is over needs no answer any more.
  useEffect(() => {
    if (waiting.length === 0) return;
    const next = Math.min(...waiting.map((w) => Date.parse(w.invite.expiresAt)));
    const timer = window.setTimeout(
      () => setWaiting((prev) => prev.filter((w) => !isOver(w.invite))),
      Math.max(0, next - Date.now()) + 50,
    );
    return () => window.clearTimeout(timer);
  }, [waiting]);

  const ask = useCallback(async (event: string, payload: object): Promise<{ ok: boolean; error?: string; invite?: GameInvite }> => {
    const socket = socketRef.current;
    if (!socket?.connected) return { ok: false, error: "Server bilan aloqa yo'q. Birozdan keyin urinib ko'ring." };
    return new Promise((resolve) => {
      socket.timeout(ACK_MS).emit(event, payload, (error: unknown, answer: { ok: boolean; error?: string }) =>
        resolve(error ? { ok: false, error: "Server javob bermadi. Qayta urinib ko'ring." } : answer),
      );
    });
  }, []);

  const sendInvite = useCallback(async (target: InviteTarget, game: Game, slots: number | null) => {
    const result = await ask("game:invite", { ...target, game: game.name, steamAppId: game.steamAppId, slots });
    if (result.ok) rememberGame(game);
    else toast.error(result.error ?? "Taklif yuborilmadi");
    return result.ok;
  }, []);

  /** Also called from the popup, when the app itself is behind a game or in the tray. */
  const answerInvite = useCallback(async (inviteId: string, answer: GameAnswer) => {
    const result = await ask("game:invite:answer", { inviteId, answer });
    if (!result.ok) {
      const error = result.error ?? "Javob yuborilmadi";
      if (isWindowInFront()) toast.error(error);
      else await latest.current.notifyIncoming("Javobingiz yuborilmadi", error);
      return;
    }
    setWaiting((prev) => prev.filter((w) => w.invite.id !== inviteId));
    const { game, steamAppId } = result.invite!;
    if (answer === "YES" && steamAppId && (await OpenSteamGame(steamAppId))) toast(`${game} ochilmoqda`);
  }, []);

  /** Rings for an invite from someone else, in place of the usual message notification. */
  const announceInvite = useCallback(async (message: Message | GroupMessage) => {
    const { users, groups, notifyIncoming } = latest.current;
    const invite = message.gameInvite!;
    const groupId = "groupId" in message ? message.groupId : null;
    const target: NotificationTarget = groupId
      ? { chatMode: "group", groupId }
      : { chatMode: "user", userId: message.senderId };
    const sender = users.find((u) => u.id === message.senderId);
    const senderName = sender?.displayName ?? ("sender" in message ? message.sender?.displayName : undefined) ?? "Do'stingiz";

    if (openChatIdRef.current !== chatOf(target)) {
      const next: WaitingInvite = {
        messageId: message.id,
        invite,
        senderId: message.senderId,
        senderName,
        avatarUrl: sender?.avatarUrl,
        groupName: groupId ? groups.find((g) => g.id === groupId)?.name : undefined,
        target,
      };
      setWaiting((prev) => [...prev.filter((w) => w.messageId !== message.id), next]);
    }
    if (isWindowInFront()) playSound("invite");
    else {
      await notifyIncoming(
        senderName,
        message.text ?? invite.game,
        { ...target, kind: "game-invite", inviteId: invite.id },
        groupId ? senderName : undefined,
      );
    }
  }, []);

  const attachInviteHandlers = useCallback((socket: Socket) => {
    socket.on("game:invite:update", (update: InviteUpdate) => {
      const { messageId, groupId, senderId, invite, answeredBy, answer } = update;
      if (groupId) setGroupMessages((prev) => withInvite(prev, messageId, invite));
      else setMessages((prev) => withInvite(prev, messageId, invite));

      const me = currentUserIdRef.current;
      // Answered on another device.
      if (answeredBy === me) dismissInvite(messageId);
      // In a group a "no" from one person is only shown on the card.
      if (senderId !== me || (groupId && answer === "NO")) return;

      const { users, groups, notifyIncoming } = latest.current;
      const name =
        users.find((u) => u.id === answeredBy)?.displayName ??
        groups.find((g) => g.id === groupId)?.members?.find((m) => m.userId === answeredBy)?.user?.displayName ??
        "Do'stingiz";
      const target: NotificationTarget = groupId
        ? { chatMode: "group", groupId }
        : { chatMode: "user", userId: answeredBy };
      if (!isWindowInFront()) {
        void notifyIncoming(name, `${invite.game}: ${ANSWER_ABOUT[answer]}`, target, groupId ? name : undefined);
        return;
      }
      playSound("receive");
      if (openChatIdRef.current !== chatOf(target)) toast(`${name} ${ANSWER_ABOUT[answer]}: ${invite.game}`);
    });

    const forget = ({ messageIds }: { messageIds: string[] }) =>
      setWaiting((prev) => prev.filter((w) => !messageIds.includes(w.messageId)));
    socket.on("messages:deleted", forget);
    socket.on("group:messages:deleted", forget);
  }, []);

  return { waiting, setOpenChat, dismissInvite, sendInvite, answerInvite, announceInvite, attachInviteHandlers };
}
