import { Dispatch, SetStateAction, RefObject, MutableRefObject, useRef, useCallback, useEffect } from "react";
import { Socket } from "socket.io-client";

type ComposerInputOptions = {
  setMessageText: Dispatch<SetStateAction<string>>;
  textareaRef: RefObject<HTMLTextAreaElement>;
  setShowMentionDropdown: Dispatch<SetStateAction<boolean>>;
  setMentionQuery: Dispatch<SetStateAction<string>>;
  setMentionStartIndex: Dispatch<SetStateAction<number>>;
  setMentionSelectedIdx: Dispatch<SetStateAction<number>>;
  messageText: string;
  selectedUserId: string;
  socketRef: MutableRefObject<Socket | null>;
};

/** Typing in the composer: text, height, emoji and typing signal. */
export function useComposerInput({
  setMessageText,
  textareaRef,
  setShowMentionDropdown,
  setMentionQuery,
  setMentionStartIndex,
  setMentionSelectedIdx,
  messageText,
  selectedUserId,
  socketRef,
}: ComposerInputOptions) {
  const typingTimerRef = useRef<number | null>(null);



  const sendTypingSignal = useCallback(
    (isTyping: boolean) => {
      if (!selectedUserId || !socketRef.current) {
        return;
      }
      socketRef.current.emit(isTyping ? "typing:start" : "typing:stop", {
        recipientId: selectedUserId,
      });
    },
    [selectedUserId],
  );

  const handleTextChange = (value: string) => {
    setMessageText(value);
    sendTypingSignal(true);
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      sendTypingSignal(false);
    }, 800);

    // ── Mention detection ──
    const cursorPos = textareaRef.current?.selectionStart ?? value.length;
    const textBeforeCursor = value.slice(0, cursorPos);
    // Not in the middle of a word: that is an address or a command for one bot, /help@some_bot.
    const atMatch = textBeforeCursor.match(/(?<!\w)@(\S*)$/);
    if (atMatch) {
      setShowMentionDropdown(true);
      setMentionQuery(atMatch[1].toLowerCase());
      setMentionStartIndex(cursorPos - atMatch[0].length);
      setMentionSelectedIdx(0);
    } else {
      setShowMentionDropdown(false);
      setMentionQuery("");
      setMentionStartIndex(-1);
      setMentionSelectedIdx(0);
    }
  };

  const syncComposerHeight = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const minHeight = 46;
    const maxHeight = 120;
    ta.style.height = `${minHeight}px`;
    const nextHeight = Math.min(
      maxHeight,
      Math.max(minHeight, ta.scrollHeight),
    );
    ta.style.height = `${nextHeight}px`;
    ta.style.overflowY = ta.scrollHeight > maxHeight ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    syncComposerHeight();
  }, [messageText, syncComposerHeight]);

  const handleSelectEmoji = useCallback(
    (emoji: string) => {
      const ta = textareaRef.current;
      const start = ta?.selectionStart ?? messageText.length;
      const end = ta?.selectionEnd ?? messageText.length;
      const before = messageText.slice(0, start);
      const after = messageText.slice(end);
      const newText = before + emoji + after;
      handleTextChange(newText);

      setTimeout(() => {
        if (ta) {
          ta.focus();
          const pos = start + emoji.length;
          ta.setSelectionRange(pos, pos);
        }
      }, 0);
    },
    [messageText, setMessageText, sendTypingSignal],
  );

  return {
    handleTextChange,
    syncComposerHeight,
    handleSelectEmoji,
    sendTypingSignal,
  };
}
