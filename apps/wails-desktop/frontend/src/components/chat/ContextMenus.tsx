import React, { useEffect, useRef, useState, useLayoutEffect } from "react";
import toast from "react-hot-toast";
import {
  Bookmark,
  Bookmark2,
  ArchiveAdd,
  ArchiveMinus,
  Flash,
  Brush2,
  Trash,
  DirectSend,
  Global,
  ExportSquare,
  Link,
  Copy,
  Back,
  Edit2,
  TickCircle,
  Slash,
} from "iconsax-react";
import { API_URL } from "../../lib/api";
import { Message, GroupMessage } from "../../types";
import { BrowserOpenURL, OpenMiniBrowser } from "../../platform/bridge";
import { URL_REGEX } from "../../utils/linkUtils";

/** Escape closes the menu, and only the menu. */
function useCloseOnEscape(isOpen: boolean, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close.current();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen]);
}

export interface ChatContextMenuState {
  x: number;
  y: number;
  chatId: string;
  type: "user" | "group";
}

export interface MessageContextMenuState {
  x: number;
  y: number;
  message: Message | GroupMessage;
  isGroup: boolean;
}

export interface ChatContextMenuProps {
  contextMenu: ChatContextMenuState | null;
  onClose: () => void;
  pinnedChats: Set<string>;
  archivedChats: Set<string>;
  onTogglePin: (chatId: string) => void;
  onToggleArchive: (chatId: string) => void;
  onClearHistory: (chatId: string) => Promise<void>;
  onRemoveChat: (chatId: string, type: "user" | "group") => Promise<void>;
  isExpectedAutoAnswer?: boolean;
  onToggleAutoAnswerExpected?: (userId: string) => void;
  /** The current user owns the group the menu was opened on. */
  isGroupOwner: boolean;
  /** Left out for chats where there is no one to block. */
  onToggleBlock?: (userId: string) => void;
  isBlocked?: boolean;
}

export function ChatContextMenu({
  contextMenu,
  onClose,
  pinnedChats,
  archivedChats,
  onTogglePin,
  onToggleArchive,
  onClearHistory,
  onRemoveChat,
  isExpectedAutoAnswer,
  onToggleAutoAnswerExpected,
  isGroupOwner,
  onToggleBlock,
  isBlocked,
}: ChatContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [confirmClear, setConfirmClear] = useState(false);
  useCloseOnEscape(Boolean(contextMenu), onClose);
  // Asked once must not mean agreed for the next chat.
  useEffect(() => setConfirmClear(false), [contextMenu]);

  useLayoutEffect(() => {
    if (!contextMenu) return;
    const padding = 12;
    let top = contextMenu.y;
    let left = contextMenu.x;

    if (menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      if (top + rect.height > window.innerHeight - padding) {
        top = Math.max(padding, window.innerHeight - rect.height - padding);
      }
      if (left + rect.width > window.innerWidth - padding) {
        left = Math.max(padding, window.innerWidth - rect.width - padding);
      }
    }

    setCoords({ top, left });
  }, [contextMenu]);

  if (!contextMenu) return null;

  const isPinned = pinnedChats.has(contextMenu.chatId);
  const isArchived = archivedChats.has(contextMenu.chatId);

  return (
    <>
      <div
        className="context-menu-backdrop"
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
      />
      <div
        ref={menuRef}
        className="context-menu"
        style={{ top: coords.top || contextMenu.y, left: coords.left || contextMenu.x }}
      >
        <button
          onClick={() => {
            onTogglePin(contextMenu.chatId);
            onClose();
          }}
        >
          {isPinned ? (
            <>
              <Bookmark2 size={16} color="currentColor" />
              <span>Suhbatni bo'shatish</span>
            </>
          ) : (
            <>
              <Bookmark size={16} color="currentColor" />
              <span>Suhbatni qadash</span>
            </>
          )}
        </button>

        <button
          onClick={() => {
            onToggleArchive(contextMenu.chatId);
            onClose();
          }}
        >
          {isArchived ? (
            <>
              <ArchiveMinus size={16} color="currentColor" />
              <span>Arxivdan chiqarish</span>
            </>
          ) : (
            <>
              <ArchiveAdd size={16} color="currentColor" />
              <span>Arxivga olish</span>
            </>
          )}
        </button>

        {contextMenu.type === "user" && onToggleAutoAnswerExpected && (
          <button
            onClick={() => {
              onToggleAutoAnswerExpected(contextMenu.chatId);
              onClose();
            }}
          >
            <Flash size={16} color="currentColor" />
            <span>
              {isExpectedAutoAnswer
                ? "Kutish ro'yxatidan chiqarish"
                : "Avto-javobgichda kutish"}
            </span>
          </button>
        )}

        {contextMenu.type === "user" && (
          <>
            {!confirmClear ? (
              <button
                className="context-menu-danger"
                onClick={() => setConfirmClear(true)}
              >
                <Brush2 size={16} color="currentColor" />
                <span>Suhbat tarixini tozalash</span>
              </button>
            ) : (
              <button
                className="context-menu-danger"
                style={{ fontWeight: 600, background: "rgba(239, 68, 68, 0.15)" }}
                onClick={async () => {
                  const chatId = contextMenu.chatId;
                  onClose();
                  await onClearHistory(chatId);
                }}
              >
                <Trash size={16} color="currentColor" />
                <span>Haqiqatan tozalansinmi? (Ha)</span>
              </button>
            )}
          </>
        )}

        {onToggleBlock && (
          <button
            className={isBlocked ? undefined : "context-menu-danger"}
            onClick={() => {
              onToggleBlock(contextMenu.chatId);
              onClose();
            }}
          >
            <Slash size={16} color="currentColor" />
            <span>{isBlocked ? "Blokdan chiqarish" : "Bloklash"}</span>
          </button>
        )}

        <button
          className="context-menu-danger"
          onClick={async () => {
            const menu = contextMenu;
            onClose();
            await onRemoveChat(menu.chatId, menu.type);
          }}
        >
          <Trash size={16} color="currentColor" />
          <span>
            {contextMenu.type !== "group"
              ? "Suhbatni yashirish"
              : isGroupOwner
                ? "Guruhni o'chirish"
                : "Guruhdan chiqish"}
          </span>
        </button>
      </div>
    </>
  );
}

export interface MessageContextMenuProps {
  msgContextMenu: MessageContextMenuState | null;
  onClose: () => void;
  /** Left out where reactions can't be put. */
  onToggleReaction?: (
    messageId: string,
    emoji: string,
    isGroup: boolean,
  ) => void;
  onReply?: (message: Message | GroupMessage, isGroup: boolean) => void;
  onEdit?: (message: Message | GroupMessage, isGroup: boolean) => void;
  /** Set when the message is a photo of an album. */
  albumIds?: string[];
  onForward: (messageIds: string[]) => void;
  /** Starts choosing several messages, beginning with these. */
  onSelect: (messageIds: string[]) => void;
  onDelete: (message: Message | GroupMessage, isGroup: boolean, messageIds: string[]) => void;
  /** Admins may delete any group message, others only their own. */
  canDeleteAnyGroupMessage: boolean;
  copyImageToClipboard: (url: string) => Promise<void>;
  currentUserId?: string;
}

const REACTION_EMOJIS = ["👍", "❤️", "🔥", "😂", "😮", "😢", "👏", "🎉"];

export function MessageContextMenu({
  msgContextMenu,
  onClose,
  onToggleReaction,
  onReply,
  onEdit,
  albumIds,
  onForward,
  onSelect,
  onDelete,
  canDeleteAnyGroupMessage,
  copyImageToClipboard,
  currentUserId,
}: MessageContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  useCloseOnEscape(Boolean(msgContextMenu), onClose);

  useLayoutEffect(() => {
    if (!msgContextMenu) return;
    const padding = 12;
    let top = msgContextMenu.y;
    let left = msgContextMenu.x;

    if (menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      if (top + rect.height > window.innerHeight - padding) {
        top = Math.max(padding, window.innerHeight - rect.height - padding);
      }
      if (left + rect.width > window.innerWidth - padding) {
        left = Math.max(padding, window.innerWidth - rect.width - padding);
      }
    }

    setCoords({ top, left });
  }, [msgContextMenu]);

  if (!msgContextMenu) return null;

  const text = msgContextMenu.message.text || "";
  const foundUrls: string[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(URL_REGEX.source, "gi");
  while ((m = re.exec(text)) !== null) {
    if (!foundUrls.includes(m[0])) {
      foundUrls.push(m[0]);
    }
  }

  return (
    <>
      <div
        className="context-menu-backdrop"
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
      />
      <div
        ref={menuRef}
        className="context-menu"
        style={{ top: coords.top || msgContextMenu.y, left: coords.left || msgContextMenu.x }}
      >
        {/* Quick Emoji Reactions */}
        {onToggleReaction && <div
          className="context-menu-reactions"
          style={{
            display: "flex",
            gap: 4,
            padding: "6px 8px",
            borderBottom: "1px solid var(--line)",
            justifyContent: "space-between",
          }}
        >
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="reaction-emoji-btn"
              style={{
                background: "transparent",
                border: "none",
                fontSize: "18px",
                padding: "4px 6px",
                cursor: "pointer",
                borderRadius: "6px",
                lineHeight: 1,
              }}
              onClick={() => {
                onToggleReaction(
                  msgContextMenu.message.id,
                  emoji,
                  msgContextMenu.isGroup,
                );
                onClose();
              }}
            >
              {emoji}
            </button>
          ))}
        </div>}

        {msgContextMenu.message.text && (
          <button
            onClick={() => {
              navigator.clipboard.writeText(msgContextMenu.message.text!);
              onClose();
              toast.success("Nusxalandi");
            }}
          >
            <Copy size={16} color="currentColor" />
            <span>Matnni nusxalash</span>
          </button>
        )}

        {/* Forward */}
        <button
          onClick={() => {
            onForward(albumIds ?? [msgContextMenu.message.id]);
            onClose();
          }}
        >
          <DirectSend size={16} color="currentColor" />
          <span>{albumIds ? "Albomni boshqaga yuborish" : "Boshqaga yuborish"}</span>
        </button>

        <button
          onClick={() => {
            onSelect(albumIds ?? [msgContextMenu.message.id]);
            onClose();
          }}
        >
          <TickCircle size={16} color="currentColor" />
          <span>Tanlash</span>
        </button>

        {/* Reply */}
        {onReply && (
          <button
            onClick={() => {
              onReply(msgContextMenu.message, msgContextMenu.isGroup);
              onClose();
            }}
          >
            <Back size={16} color="currentColor" />
            <span>Javob berish</span>
          </button>
        )}

        {msgContextMenu.message.fileUrl && (
          <button
            onClick={() => {
              copyImageToClipboard(
                `${API_URL}${msgContextMenu.message.fileUrl}`,
              );
              onClose();
            }}
          >
            <Copy size={16} color="currentColor" />
            <span>Rasmni nusxalash</span>
          </button>
        )}

        {/* Link Actions */}
        {foundUrls.map((targetUrl, idx) => {
          let host = "havola";
          try {
            host = new URL(targetUrl).hostname.replace(/^www\./, "");
          } catch {}

          return (
            <React.Fragment key={targetUrl + idx}>
              <button
                onClick={() => {
                  OpenMiniBrowser(targetUrl);
                  onClose();
                }}
                title={`Mini-brauzerda ochish: ${targetUrl}`}
              >
                <Global size={16} color="currentColor" />
                <span>Mini-brauzerda ochish ({host})</span>
              </button>
              <button
                onClick={() => {
                  BrowserOpenURL(targetUrl);
                  onClose();
                }}
                title={`Tashqi tizim brauzerida ochish: ${targetUrl}`}
              >
                <ExportSquare size={16} color="currentColor" />
                <span>Tizim brauzerida ochish ({host})</span>
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(targetUrl);
                  onClose();
                  toast.success("Havola nusxalandi!");
                }}
              >
                <Link size={16} color="currentColor" />
                <span>Havolani nusxalash</span>
              </button>
            </React.Fragment>
          );
        })}

        {/* Edit (only sender's own text message within 48h) */}
        {onEdit &&
          msgContextMenu.message.senderId === currentUserId &&
          msgContextMenu.message.type === "TEXT" &&
          !msgContextMenu.message.viaBot &&
          !msgContextMenu.message.gameInvite &&
          Date.now() - new Date(msgContextMenu.message.createdAt).getTime() < 48 * 3600 * 1000 && (
            <button
              onClick={() => {
                onEdit(msgContextMenu.message, msgContextMenu.isGroup);
                onClose();
              }}
            >
              <Edit2 size={16} color="currentColor" />
              <span>Tahrirlash</span>
            </button>
          )}

        {(!msgContextMenu.isGroup ||
          canDeleteAnyGroupMessage ||
          msgContextMenu.message.senderId === currentUserId) && (
          <>
            <button
              className="context-menu-danger"
              onClick={() => {
                const { message, isGroup } = msgContextMenu;
                onClose();
                onDelete(message, isGroup, [message.id]);
              }}
            >
              <Trash size={16} color="currentColor" />
              <span>{albumIds ? "Shu rasmni o'chirish" : "Xabarni o'chirish"}</span>
            </button>
            {albumIds && (
              <button
                className="context-menu-danger"
                onClick={() => {
                  const { message, isGroup } = msgContextMenu;
                  onClose();
                  onDelete(message, isGroup, albumIds);
                }}
              >
                <Trash size={16} color="currentColor" />
                <span>{`Albomni o'chirish (${albumIds.length})`}</span>
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}
