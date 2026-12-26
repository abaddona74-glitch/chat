import { CloseCircle, EmojiNormal, GalleryAdd } from "iconsax-react";
import { Dispatch, SetStateAction, RefObject, useEffect, useRef, useState } from "react";
import { BotCommand, PublicUser, MessageType, PendingAttachment } from "../../types";
import { useCopiedImage } from "../../hooks/useCopiedImage";
import { useInlineBot, type InlineItem } from "../../hooks/useInlineBot";
import { CommandMenu } from "../chat/BotButtons";
import { EmojiPicker } from "../chat/EmojiPicker";
import { FormatToolbar } from "./FormatToolbar";
import { InlineResults } from "./InlineResults";
import { MentionDropdown } from "./MentionDropdown";
import { SmoothCaret, canGlideCaret } from "./SmoothCaret";

type ComposerInputProps = {
  showMentionDropdown: boolean;
  mentionCandidates: PublicUser[];
  mentionSelectedIdx: number;
  insertMention: (user: PublicUser) => void;
  setMentionSelectedIdx: Dispatch<SetStateAction<number>>;
  showFormatBar: boolean;
  showLinkPrompt: boolean;
  linkInputUrl: string;
  setLinkInputUrl: Dispatch<SetStateAction<string>>;
  applyLinkFormatting: (url: string) => void;
  setShowLinkPrompt: Dispatch<SetStateAction<boolean>>;
  setShowFormatDropdown: Dispatch<SetStateAction<boolean>>;
  applyFormatting: (type: "bold" | "strike" | "italic" | "mono" | "spoiler" | "underline" | "quote" | "clear") => void;
  showFormatDropdown: boolean;
  textareaRef: RefObject<HTMLTextAreaElement>;
  smoothCaret: boolean;
  cursorBlink: boolean;
  messageText: string;
  setShowFormatBar: Dispatch<SetStateAction<boolean>>;
  handleTextChange: (value: string) => void;
  editingMessage: { id: string; text: string; isGroup: boolean; } | null;
  handleCancelEdit: () => void;
  replyingToMessage: { id: string; senderName: string; text: string; isGroup: boolean; } | null;
  setReplyingToMessage: Dispatch<SetStateAction<{ id: string; senderName: string; text: string; isGroup: boolean; } | null>>;
  showEmojiPicker: boolean;
  setShowEmojiPicker: Dispatch<SetStateAction<boolean>>;
  setShowMentionDropdown: Dispatch<SetStateAction<boolean>>;
  messageType: MessageType;
  selectedFile: File | null;
  pendingAttachments: PendingAttachment[];
  sendMessage: (options?: { silent?: boolean | undefined; } | undefined) => Promise<void>;
  queueComposerFiles: (files: File[]) => void;
  handleSelectEmoji: (emoji: string) => void;
  /** Commands of the bot whose chat this is, or of the bots in this group. */
  commands?: BotCommand[];
  sendCommand: (text: string) => void;
  /** True when the picked result of an inline bot has been sent. */
  sendInlineResult: (item: InlineItem) => Promise<boolean>;
  placeholder?: string;
};

export function ComposerInput({
  showMentionDropdown,
  mentionCandidates,
  mentionSelectedIdx,
  insertMention,
  setMentionSelectedIdx,
  showFormatBar,
  showLinkPrompt,
  linkInputUrl,
  setLinkInputUrl,
  applyLinkFormatting,
  setShowLinkPrompt,
  setShowFormatDropdown,
  applyFormatting,
  showFormatDropdown,
  textareaRef,
  smoothCaret,
  cursorBlink,
  messageText,
  setShowFormatBar,
  handleTextChange,
  editingMessage,
  handleCancelEdit,
  replyingToMessage,
  setReplyingToMessage,
  showEmojiPicker,
  setShowEmojiPicker,
  setShowMentionDropdown,
  messageType,
  selectedFile,
  pendingAttachments,
  sendMessage,
  queueComposerFiles,
  handleSelectEmoji,
  commands = [],
  sendCommand,
  sendInlineResult,
  placeholder = "Xabar yozing...",
}: ComposerInputProps) {
  const glide = smoothCaret && canGlideCaret();
  const [commandIdx, setCommandIdx] = useState(0);
  const [commandsClosed, setCommandsClosed] = useState(false);
  const typedCommand = editingMessage ? null : messageText.match(/^\/([\w@]*)$/);
  const shownCommands =
    typedCommand && !commandsClosed
      ? commands.filter((c) => c.command.startsWith(typedCommand[1].toLowerCase()))
      : [];
  const pickCommand = (item: BotCommand) => {
    handleTextChange("");
    sendCommand(`/${item.command}`);
  };

  const [inlineClosed, setInlineClosed] = useState(false);
  const { inline, loadMore } = useInlineBot(editingMessage || inlineClosed ? "" : messageText);
  const [inlineIdx, setInlineIdx] = useState(0);
  const inlineSending = useRef(false);
  useEffect(() => {
    setInlineIdx(0);
    // An answer lost with the connection must not block the next pick.
    inlineSending.current = false;
  }, [messageText]);
  const latestText = useRef(messageText);
  latestText.current = messageText;
  const pickInline = async (item?: InlineItem) => {
    // Results of the words before are still shown while new ones are on the way.
    if (!item || inline?.status !== "ready" || inlineSending.current) return;
    inlineSending.current = true;
    const sent = await sendInlineResult(item);
    inlineSending.current = false;
    if (sent && latestText.current === messageText) handleTextChange("");
  };

  const {
    hasCopiedImage,
    paste: pasteCopiedImage,
    dismiss: dismissCopiedImage,
  } = useCopiedImage(textareaRef, queueComposerFiles);

  return (
    <div className="textarea-mention-wrapper">
      {/* Mention dropdown */}
      {inline && (
        <InlineResults
          inline={inline}
          selectedIdx={inlineIdx}
          onSelect={setInlineIdx}
          onPick={(item) => void pickInline(item)}
          onEnd={() => void loadMore()}
        />
      )}

      {!inline && showMentionDropdown && mentionCandidates.length > 0 && (
        <MentionDropdown
          mentionCandidates={mentionCandidates}
          mentionSelectedIdx={mentionSelectedIdx}
          insertMention={insertMention}
          setMentionSelectedIdx={setMentionSelectedIdx}
        />
      )}

      {shownCommands.length > 0 && (
        <CommandMenu
          commands={shownCommands}
          selectedIdx={commandIdx}
          onSelect={setCommandIdx}
          onPick={pickCommand}
        />
      )}

      {hasCopiedImage && !inline && !showMentionDropdown && !showFormatBar && shownCommands.length === 0 && (
        <div className="copied-image">
          <button type="button" className="copied-image-paste" onClick={() => void pasteCopiedImage()}>
            <GalleryAdd size={20} variant="Linear" color="currentColor" />
            Nusxalangan rasmni qo'yish
          </button>
          <button type="button" className="copied-image-hide" aria-label="Yashirish" onClick={dismissCopiedImage}>
            <CloseCircle size={20} variant="Linear" color="currentColor" />
          </button>
        </div>
      )}

      {/* ── TEXT FORMATTING FLOATING TOOLBAR ── */}
      {showFormatBar && (
        <FormatToolbar
          showLinkPrompt={showLinkPrompt}
          linkInputUrl={linkInputUrl}
          setLinkInputUrl={setLinkInputUrl}
          applyLinkFormatting={applyLinkFormatting}
          setShowLinkPrompt={setShowLinkPrompt}
          setShowFormatDropdown={setShowFormatDropdown}
          applyFormatting={applyFormatting}
          showFormatDropdown={showFormatDropdown}
        />
      )}

      {glide && <SmoothCaret fieldRef={textareaRef} text={messageText} blink={cursorBlink} />}
      <textarea
        ref={textareaRef}
        rows={1}
        className={`${glide ? "smooth-caret" : ""}${cursorBlink ? " cursor-blink-phase" : " cursor-no-blink"}`}
        placeholder={placeholder}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="none"
        autoComplete="off"
        value={messageText}
        onSelect={() => {
          const ta = textareaRef.current;
          if (
            ta &&
            ta.selectionStart != null &&
            ta.selectionEnd != null &&
            ta.selectionStart !== ta.selectionEnd
          ) {
            setShowFormatBar(true);
          } else if (!showLinkPrompt) {
            setShowFormatBar(false);
            setShowFormatDropdown(false);
          }
        }}
        onMouseUp={() => {
          const ta = textareaRef.current;
          if (
            ta &&
            ta.selectionStart != null &&
            ta.selectionEnd != null &&
            ta.selectionStart !== ta.selectionEnd
          ) {
            setShowFormatBar(true);
          } else if (!showLinkPrompt) {
            setShowFormatBar(false);
            setShowFormatDropdown(false);
          }
        }}
        onChange={(event) => {
          handleTextChange(event.target.value);
          setCommandIdx(0);
          setCommandsClosed(false);
          setInlineClosed(false);
          const ta = textareaRef.current;
          if (!ta || ta.selectionStart === ta.selectionEnd) {
            if (!showLinkPrompt) {
              setShowFormatBar(false);
              setShowFormatDropdown(false);
            }
          }
        }}
        onKeyDown={(event) => {
          // Keyboard shortcuts for formatting
          if ((event.ctrlKey || event.metaKey) && !event.altKey) {
            const key = event.key.toLowerCase();
            const ta = textareaRef.current;
            const hasSelection =
              ta && ta.selectionStart !== ta.selectionEnd;
            if (hasSelection) {
              if (key === "b") {
                event.preventDefault();
                applyFormatting("bold");
                return;
              }
              if (key === "i") {
                event.preventDefault();
                applyFormatting("italic");
                return;
              }
              if (key === "u") {
                event.preventDefault();
                applyFormatting("underline");
                return;
              }
              if (key === "k") {
                event.preventDefault();
                setShowFormatBar(true);
                setShowLinkPrompt(true);
                return;
              }
              if (event.shiftKey && (key === "x" || key === "s")) {
                event.preventDefault();
                applyFormatting("strike");
                return;
              }
              if (event.shiftKey && key === "m") {
                event.preventDefault();
                applyFormatting("mono");
                return;
              }
              if (event.shiftKey && key === "p") {
                event.preventDefault();
                applyFormatting("spoiler");
                return;
              }
            }
          }

          if (
            event.key === "Escape" &&
            (showFormatBar || showFormatDropdown || showLinkPrompt)
          ) {
            setShowFormatBar(false);
            setShowFormatDropdown(false);
            setShowLinkPrompt(false);
            return;
          }

          if (inline) {
            if ((event.key === "ArrowDown" || event.key === "ArrowUp") && inline.items.length > 0) {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : inline.items.length - 1;
              setInlineIdx((prev) => (prev + step) % inline.items.length);
              return;
            }
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (!event.repeat) void pickInline(inline.items[inlineIdx]);
              return;
            }
            if (event.key === "Escape") {
              setInlineClosed(true);
              return;
            }
          }
          if (!inline && showMentionDropdown && mentionCandidates.length > 0) {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setMentionSelectedIdx(
                (prev) => (prev + 1) % mentionCandidates.length,
              );
              return;
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setMentionSelectedIdx(
                (prev) =>
                  (prev - 1 + mentionCandidates.length) %
                  mentionCandidates.length,
              );
              return;
            }
            if (event.key === "Tab" || event.key === "Enter") {
              event.preventDefault();
              insertMention(mentionCandidates[mentionSelectedIdx]);
              return;
            }
          }
          if (shownCommands.length > 0) {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : shownCommands.length - 1;
              setCommandIdx((prev) => (prev + step) % shownCommands.length);
              return;
            }
            if (event.key === "Tab") {
              event.preventDefault();
              handleTextChange(`/${shownCommands[commandIdx].command} `);
              return;
            }
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (!event.repeat) pickCommand(shownCommands[commandIdx]);
              return;
            }
            if (event.key === "Escape") {
              setCommandsClosed(true);
              return;
            }
          }
          if (event.key === "Escape") {
            if (editingMessage) {
              handleCancelEdit();
              return;
            }
            if (replyingToMessage) {
              setReplyingToMessage(null);
              return;
            }
            if (showEmojiPicker) {
              setShowEmojiPicker(false);
              return;
            }
            if (showMentionDropdown) {
              setShowMentionDropdown(false);
              return;
            }
          }
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            if (event.repeat) return;
            if (
              messageType === "TEXT" &&
              !messageText.trim() &&
              !selectedFile &&
              pendingAttachments.length === 0
            ) {
              return;
            }
            void sendMessage();
          }
        }}
        onBlur={() => {
          setTimeout(() => {
            setShowMentionDropdown(false);
            if (!showLinkPrompt) {
              setShowFormatBar(false);
              setShowFormatDropdown(false);
            }
          }, 180);
        }}
        onPaste={(event) => {
          const items = event.clipboardData?.items;
          if (!items) return;

          const pastedImages: File[] = [];
          for (let i = 0; i < items.length; i++) {
            if (!items[i].type.startsWith("image/")) continue;
            const blob = items[i].getAsFile();
            if (!blob) continue;
            const ext = items[i].type.split("/")[1] || "png";
            pastedImages.push(
              new File([blob], `clipboard_${Date.now()}_${i}.${ext}`, {
                type: items[i].type,
              }),
            );
          }

          if (pastedImages.length > 0) {
            event.preventDefault();
            queueComposerFiles(pastedImages);
          } else if (hasCopiedImage && !event.clipboardData.getData("text")) {
            event.preventDefault();
            void pasteCopiedImage();
          }
        }}
      />
      {messageText.length > 0 && (
        <span className="composer-char-counter" aria-hidden="true">
          {messageText.length}
        </span>
      )}
      <button
        type="button"
        className={`composer-emoji-btn${showEmojiPicker ? " active" : ""}`}
        onClick={() => setShowEmojiPicker((prev) => !prev)}
        title="Emojilar"
      >
        <EmojiNormal size="20" variant="Linear" />
      </button>
      {showEmojiPicker && (
        <EmojiPicker
          onSelect={handleSelectEmoji}
          onClose={() => setShowEmojiPicker(false)}
        />
      )}
    </div>
  );
}
