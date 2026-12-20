import { RefObject, Dispatch, SetStateAction, useState, useMemo } from "react";
import { ChatMode, Group, PublicUser } from "../types";
import { mentionInsertText } from "../utils/formatters";

type MentionsOptions = {
  chatMode: ChatMode;
  activeGroup: Group | null;
  currentUser: PublicUser | null;
  messageText: string;
  textareaRef: RefObject<HTMLTextAreaElement>;
  setMessageText: Dispatch<SetStateAction<string>>;
};

/** The @mention dropdown of the composer. */
export function useMentions({
  chatMode,
  activeGroup,
  currentUser,
  messageText,
  textareaRef,
  setMessageText,
}: MentionsOptions) {
  // ── MENTION STATE ──
  const [showMentionDropdown, setShowMentionDropdown] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionStartIndex, setMentionStartIndex] = useState<number>(-1);
  const [mentionSelectedIdx, setMentionSelectedIdx] = useState(0);

  const mentionCandidates = useMemo(() => {
    if (!showMentionDropdown) return [];
    // Only people who are here: a mention calls someone in this group.
    const members = chatMode === "group" ? (activeGroup?.members ?? []) : [];
    return members
      .flatMap((m) => (m.user ? [m.user] : []))
      .filter((u) => u.id !== currentUser?.id)
      .filter(
        (u) =>
          u.displayName.toLowerCase().includes(mentionQuery) ||
          (u.username && u.username.toLowerCase().includes(mentionQuery)),
      )
      .slice(0, 8);
  }, [
    showMentionDropdown,
    mentionQuery,
    chatMode,
    activeGroup,
    currentUser,
  ]);

  const insertMention = (user: PublicUser) => {
    const before = messageText.slice(0, mentionStartIndex);
    const after = messageText.slice(
      textareaRef.current?.selectionStart ?? messageText.length,
    );
    const mentionText = mentionInsertText(user);
    const newText = before + mentionText + after;
    setMessageText(newText);
    setShowMentionDropdown(false);
    setMentionQuery("");
    setMentionStartIndex(-1);
    // Focus back on textarea
    setTimeout(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        const pos = before.length + mentionText.length;
        ta.setSelectionRange(pos, pos);
      }
    }, 0);
  };

  return {
    mentionCandidates,
    insertMention,
    showMentionDropdown,
    setShowMentionDropdown,
    setMentionQuery,
    mentionSelectedIdx,
    setMentionSelectedIdx,
    setMentionStartIndex,
  };
}
