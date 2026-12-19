import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Copy, ExportSquare } from "iconsax-react";
import type { BotCommand, BotInlineButton, BotKeyboard, GroupMessage, Message } from "../../types";
import { openMessageLink } from "../../utils/messageUtils";
import { FadeOut } from "../window/FadeOut";

type InlineKeyboardProps = {
  message: Message | GroupMessage;
  /** Resolves when the bot has answered. */
  onPress: (message: Message | GroupMessage, data: string) => Promise<void>;
};

/** The buttons a bot has put under its message. */
export function InlineKeyboard({ message, onPress }: InlineKeyboardProps) {
  const [busy, setBusy] = useState<string | null>(null);

  const press = async (button: BotInlineButton, key: string) => {
    if (button.url) return openMessageLink(button.url);
    if (button.copy_text) {
      await navigator.clipboard.writeText(button.copy_text.text);
      toast.success("Nusxalandi");
      return;
    }
    if (busy || !button.callback_data) return;
    setBusy(key);
    await onPress(message, button.callback_data);
    setBusy(null);
  };

  return (
    <div className="bot-inline">
      {message.replyMarkup!.inline_keyboard.map((row, y) => (
        <div key={y} className="bot-inline-row">
          {row.map((button, x) => {
            const key = `${y}:${x}`;
            return (
              <button
                key={key}
                type="button"
                className={busy === key ? "busy" : undefined}
                aria-busy={busy === key}
                title={button.url}
                onClick={(e) => {
                  e.stopPropagation();
                  void press(button, key);
                }}
              >
                <span>{button.text}</span>
                {button.url && <ExportSquare size="13" variant="Linear" />}
                {button.copy_text && <Copy size="13" variant="Linear" />}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

type ReplyKeyboardProps = {
  keyboard: BotKeyboard;
  onPress: (text: string) => void;
};

/** The keyboard a bot has put under the composer: a button sends its text. */
export function ReplyKeyboard({ keyboard, onPress }: ReplyKeyboardProps) {
  return (
    <div className="bot-keyboard">
      {keyboard.keyboard.map((row, y) => (
        <div key={y} className="bot-keyboard-row">
          {row.map((text, x) => (
            <button
              key={x}
              type="button"
              // The cursor stays in the composer.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPress(text)}
            >
              {text}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

type CommandMenuProps = {
  commands: BotCommand[];
  selectedIdx: number;
  onSelect: (idx: number) => void;
  onPick: (command: BotCommand) => void;
};

/** The bot's commands, shown while "/" is being typed. */
export function CommandMenu({ commands, selectedIdx, onSelect, onPick }: CommandMenuProps) {
  return (
    <div className="mention-dropdown" role="listbox" aria-label="Bot buyruqlari">
      {commands.map((item, idx) => (
        <div
          key={item.command}
          role="option"
          aria-selected={idx === selectedIdx}
          ref={(el) => {
            if (idx === selectedIdx) el?.scrollIntoView({ block: "nearest" });
          }}
          className={`mention-dropdown-item bot-command${idx === selectedIdx ? " selected" : ""}`}
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(item);
          }}
          onMouseEnter={() => onSelect(idx)}
        >
          <strong>/{item.command}</strong>
          <span>{item.description}</span>
        </div>
      ))}
    </div>
  );
}

type BotAlertProps = { title: string; text: string; onClose: () => void };

/** What a bot answers to a button when it wants to be sure it is read. */
export function BotAlert({ title, text, onClose }: BotAlertProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <FadeOut className="confirm-overlay" onClick={onClose}>
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="bot-alert-title"
        aria-describedby="bot-alert-text"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="bot-alert-title">{title}</h3>
        <p id="bot-alert-text">{text}</p>
        <div className="confirm-actions">
          <button type="button" autoFocus onClick={onClose}>
            Yopish
          </button>
        </div>
      </div>
    </FadeOut>
  );
}
