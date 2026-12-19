import { useCallback, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import toast from "react-hot-toast";
import { api } from "../lib/api";
import { playSound } from "../lib/sounds";
import type { BotCallbackAnswer, BotCommand, BotKeyboard, Group, GroupMessage, Message, PublicUser } from "../types";
import type { InlineItem } from "./useInlineBot";
import { readAxiosMessage } from "../utils/formatters";

/** How long a pressed button waits for its bot. */
const ANSWER_TIMEOUT_MS = 15_000;

type BotChatOptions = {
  /** The bot whose chat is open. */
  bot: PublicUser | null;
  /** The open group; it may have bots among its members. */
  group: Group | null;
  /** The open chat, whoever it is with. */
  chatId: string;
  isGroup: boolean;
  setUsers: Dispatch<SetStateAction<PublicUser[]>>;
  withSocketAck: <T>(event: string, payload: unknown) => Promise<T>;
  updateChatActivity: (chatId: string, timestamp?: string | number) => void;
};

/** Buttons under a bot's messages, the keyboard it puts under the composer and its commands. */
export function useBotChat({
  bot,
  group,
  chatId,
  isGroup,
  setUsers,
  withSocketAck,
  updateChatActivity,
}: BotChatOptions) {
  const [botAlert, setBotAlert] = useState<{ title: string; text: string } | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  // The answer may come before the press has got its id back, so both sides can arrive first.
  const waiting = useRef(new Map<string, (answer: BotCallbackAnswer) => void>());
  const early = useRef(new Map<string, BotCallbackAnswer>());

  const onBotCallbackAnswer = useCallback((answer: BotCallbackAnswer) => {
    const settle = waiting.current.get(answer.queryId);
    if (settle) return settle(answer);
    early.current.set(answer.queryId, answer);
    window.setTimeout(() => early.current.delete(answer.queryId), ANSWER_TIMEOUT_MS);
  }, []);

  const answerTo = (queryId: string) =>
    new Promise<BotCallbackAnswer | null>((resolve) => {
      const done = (answer: BotCallbackAnswer | null) => {
        window.clearTimeout(timer);
        waiting.current.delete(queryId);
        early.current.delete(queryId);
        resolve(answer);
      };
      const timer = window.setTimeout(() => done(null), ANSWER_TIMEOUT_MS);
      const arrived = early.current.get(queryId);
      if (arrived) done(arrived);
      else waiting.current.set(queryId, done);
    });

  /** Resolves when the bot has answered, so the button knows how long to look busy. */
  const pressBotButton = async (message: Message | GroupMessage, data: string) => {
    try {
      const { data: press } = await api.post<{ queryId: string | null }>(
        `/bots/${message.senderId}/callback`,
        { messageId: message.id, data, groupId: "groupId" in message ? message.groupId : undefined },
      );
      const answer = press.queryId ? await answerTo(press.queryId) : null;
      if (!answer?.text) return;
      const name = "groupId" in message ? message.sender?.displayName : bot?.displayName;
      if (answer.showAlert) setBotAlert({ title: name ?? "Bot", text: answer.text });
      else toast(answer.text);
    } catch (error) {
      toast.error(readAxiosMessage(error, "Botga ulanib bo'lmadi."));
    }
  };

  const onBotKeyboard = useCallback(
    ({ botId, keyboard }: { botId: string; keyboard: BotKeyboard | null }) => {
      setUsers((prev) => prev.map((u) => (u.id === botId ? { ...u, botKeyboard: keyboard } : u)));
      setCollapsed((prev) => ({ ...prev, [botId]: false }));
    },
    [setUsers],
  );

  /** Sends a command or a keyboard button; whatever is being written stays in the composer. */
  const sendToBot = async (text: string) => {
    const chat = bot ?? group;
    if (!chat) return;
    try {
      if (bot) await withSocketAck("message:send", { recipientId: bot.id, type: "TEXT", text });
      else await withSocketAck("group:message:send", { groupId: chat.id, type: "TEXT", text });
      updateChatActivity(chat.id, Date.now());
      playSound("send");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Xabar yuborilmadi."));
    }
  };

  /** Sends what an inline bot has offered; the server puts in the content. */
  const sendInlineResult = async (item: InlineItem, replyToId?: string) => {
    if (!chatId) return false;
    if (!navigator.onLine) {
      toast.error("Internet yo'q. Aloqa tiklangach, qayta tanlang.");
      return false;
    }
    const inline = { answerId: item.answerId, resultId: item.id };
    try {
      await Promise.race([
        isGroup
          ? withSocketAck("group:message:send", { groupId: chatId, replyToId, inline })
          : withSocketAck("message:send", { recipientId: chatId, replyToId, inline }),
        // The connection may be lost without the browser knowing.
        new Promise((_, reject) =>
          window.setTimeout(() => reject(new Error("Serverdan javob kelmadi.")), ANSWER_TIMEOUT_MS),
        ),
      ]);
      updateChatActivity(chatId, Date.now());
      playSound("send");
      return true;
    } catch (error) {
      toast.error(readAxiosMessage(error, "Xabar yuborilmadi."));
      return false;
    }
  };

  /** In a group a command names its bot, as there may be several. */
  const commands = useMemo<BotCommand[]>(
    () =>
      bot
        ? (bot.botCommands ?? [])
        : (group?.members ?? []).flatMap(({ user }) =>
            (user?.bot?.commands ?? []).map((item) => ({
              ...item,
              command: `${item.command}@${user!.username}`,
            })),
          ),
    [bot, group],
  );

  const keyboard = bot?.botKeyboard?.keyboard.length ? bot.botKeyboard : null;
  const keyboardOpen = Boolean(bot && keyboard && !collapsed[bot.id]);
  const setKeyboardOpen = (open: boolean) => {
    if (bot) setCollapsed((prev) => ({ ...prev, [bot.id]: !open }));
  };

  return {
    botAlert,
    closeBotAlert: () => setBotAlert(null),
    onBotCallbackAnswer,
    onBotKeyboard,
    pressBotButton,
    sendToBot,
    sendInlineResult,
    commands,
    keyboard,
    keyboardOpen,
    setKeyboardOpen,
    pressKeyboardButton: (text: string) => {
      if (keyboard?.one_time_keyboard) setKeyboardOpen(false);
      return sendToBot(text);
    },
  };
}
