import { RefObject, Dispatch, SetStateAction, useState, useCallback } from "react";

type TextFormattingOptions = {
  textareaRef: RefObject<HTMLTextAreaElement>;
  messageText: string;
  setMessageText: Dispatch<SetStateAction<string>>;
};

/** Markdown formatting of the text selected in the composer. */
export function useTextFormatting({
  textareaRef,
  messageText,
  setMessageText,
}: TextFormattingOptions) {
  // ── TEXT FORMATTING TOOLBAR STATE ──
  const [showFormatBar, setShowFormatBar] = useState(false);
  const [showFormatDropdown, setShowFormatDropdown] = useState(false);
  const [showLinkPrompt, setShowLinkPrompt] = useState(false);
  const [linkInputUrl, setLinkInputUrl] = useState("https://");

  // ── TEXT FORMATTING ACTIONS (Bold, Italic, Link, etc.) ──
  const applyFormatting = useCallback(
    (
      type:
        | "bold"
        | "italic"
        | "strike"
        | "mono"
        | "spoiler"
        | "underline"
        | "quote"
        | "clear",
    ) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (start == null || end == null || start === end) return;

      const selected = messageText.slice(start, end);
      let newText = "";
      let newCursorStart = start;
      let newCursorEnd = end;

      if (type === "clear") {
        let cleaned = selected;
        cleaned = cleaned.replace(/^(\*\*|\*|__|_|~~|`|\|\||> )+/, "");
        cleaned = cleaned.replace(/(\*\*|\*|__|_|~~|`|\|\|)+$/, "");
        newText = messageText.slice(0, start) + cleaned + messageText.slice(end);
        newCursorStart = start;
        newCursorEnd = start + cleaned.length;
      } else {
        let prefix = "";
        let suffix = "";

        switch (type) {
          case "bold":
            prefix = "**";
            suffix = "**";
            break;
          case "italic":
            prefix = "*";
            suffix = "*";
            break;
          case "strike":
            prefix = "~~";
            suffix = "~~";
            break;
          case "mono":
            prefix = "`";
            suffix = "`";
            break;
          case "spoiler":
            prefix = "||";
            suffix = "||";
            break;
          case "underline":
            prefix = "__";
            suffix = "__";
            break;
          case "quote":
            prefix = "> ";
            suffix = "";
            break;
        }

        if (
          prefix &&
          suffix &&
          selected.startsWith(prefix) &&
          selected.endsWith(suffix) &&
          selected.length >= prefix.length + suffix.length
        ) {
          // Unwrap selection
          const unwrapped = selected.slice(
            prefix.length,
            selected.length - suffix.length,
          );
          newText =
            messageText.slice(0, start) + unwrapped + messageText.slice(end);
          newCursorStart = start;
          newCursorEnd = start + unwrapped.length;
        } else if (
          prefix &&
          suffix &&
          start >= prefix.length &&
          messageText.slice(start - prefix.length, start) === prefix &&
          messageText.slice(end, end + suffix.length) === suffix
        ) {
          // Unwrap outer text
          newText =
            messageText.slice(0, start - prefix.length) +
            selected +
            messageText.slice(end + suffix.length);
          newCursorStart = start - prefix.length;
          newCursorEnd = end - prefix.length;
        } else {
          // Wrap selection
          const wrapped = prefix + selected + suffix;
          newText = messageText.slice(0, start) + wrapped + messageText.slice(end);
          newCursorStart = start + prefix.length;
          newCursorEnd = start + prefix.length + selected.length;
        }
      }

      setMessageText(newText);
      setShowFormatBar(false);
      setShowFormatDropdown(false);
      setShowLinkPrompt(false);

      setTimeout(() => {
        if (ta) {
          ta.focus();
          ta.setSelectionRange(newCursorStart, newCursorEnd);
        }
      }, 0);
    },
    [messageText, setMessageText],
  );

  const applyLinkFormatting = useCallback(
    (url: string) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (start == null || end == null || start === end) return;

      const selected = messageText.slice(start, end);
      const cleanUrl = url.trim() || "https://";
      const wrapped = `[${selected}](${cleanUrl})`;
      const newText =
        messageText.slice(0, start) + wrapped + messageText.slice(end);

      setMessageText(newText);
      setShowFormatBar(false);
      setShowFormatDropdown(false);
      setShowLinkPrompt(false);
      setLinkInputUrl("https://");

      setTimeout(() => {
        if (ta) {
          ta.focus();
          const pos = start + wrapped.length;
          ta.setSelectionRange(pos, pos);
        }
      }, 0);
    },
    [messageText, setMessageText],
  );

  return {
    applyFormatting,
    applyLinkFormatting,
    showFormatBar,
    setShowFormatBar,
    showLinkPrompt,
    setShowLinkPrompt,
    linkInputUrl,
    setLinkInputUrl,
    showFormatDropdown,
    setShowFormatDropdown,
  };
}
