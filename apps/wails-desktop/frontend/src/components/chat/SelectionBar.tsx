import { Dispatch, SetStateAction, useEffect } from "react";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { SaveFileFromURL, ShowInExplorer } from "../../platform/bridge";
import { PublicUser, Message, ChatMode } from "../../types";
import { readAxiosMessage, normalizeFileUrl } from "../../utils/formatters";

type SelectionBarProps = {
  setShowForwardModal: Dispatch<SetStateAction<boolean>>;
  selectedMessageIds: Set<string>;
  currentUser: PublicUser;
  setSelectedMessageIds: Dispatch<SetStateAction<Set<string>>>;
  setIsSelectionMode: Dispatch<SetStateAction<boolean>>;
  messages: Message[];
  chatMode: ChatMode;
  users: PublicUser[];
  selectedUserId: string;
  /** False when the selection has group messages the user may not delete. */
  canDelete: boolean;
  setDeleteModalState: Dispatch<SetStateAction<{ isOpen: boolean; messageIds: string[]; canDeleteForEveryone: boolean; recipientName: string; isGroup: boolean; } | null>>;
};

export function SelectionBar({
  setShowForwardModal,
  selectedMessageIds,
  currentUser,
  setSelectedMessageIds,
  setIsSelectionMode,
  messages,
  chatMode,
  users,
  selectedUserId,
  canDelete,
  setDeleteModalState,
}: SelectionBarProps) {
  const none = selectedMessageIds.size === 0;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // A window over the chat closes first.
      if (e.key !== "Escape" || document.querySelector('[aria-modal="true"]:not([data-leaving] *)')) return;
      setIsSelectionMode(false);
      setSelectedMessageIds(new Set());
    };
    // Before the window's own listener, which would already have taken it away.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [setIsSelectionMode, setSelectedMessageIds]);

  return (
    <div className="selection-bar">
      <button
        className="sel-btn sel-forward"
        disabled={none}
        onClick={() => setShowForwardModal(true)}
      >
        Yuborish ({selectedMessageIds.size})
      </button>
      <button
        className="sel-btn sel-save"
        disabled={none}
        onClick={async () => {
          try {
            await api.post("/messages/forward", {
              messageIds: [...selectedMessageIds],
              recipientId: currentUser.id,
            });
            toast.success(
              `${selectedMessageIds.size} ta xabar saqlandi`,
            );
          } catch (err) {
            toast.error(readAxiosMessage(err, "Saqlab bo'lmadi"));
          }
          setSelectedMessageIds(new Set());
          setIsSelectionMode(false);
        }}
      >
        Saqlash
      </button>
      {/* Show in Explorer — only when 1 file message selected and already downloaded */}
      {selectedMessageIds.size === 1 &&
        (() => {
          const selMsg = messages.find((m) =>
            selectedMessageIds.has(m.id),
          );
          return selMsg && selMsg.type === "FILE" && selMsg.fileUrl ? (
            <>
              <button
                className="sel-btn sel-explorer"
                onClick={async () => {
                  try {
                    const rawUrl = selMsg.fileUrl ?? "";
                    const url = normalizeFileUrl(rawUrl) ?? rawUrl;
                    const savedPath = await SaveFileFromURL(
                      url,
                      selMsg.fileName ?? "file",
                    );
                    await ShowInExplorer(savedPath);
                  } catch (err) {
                    toast.error("Faylni ochib bo'lmadi");
                  }
                }}
              >
                Papkada ko'rsatish
              </button>
            </>
          ) : null;
        })()}
      <button
        className="sel-btn sel-delete"
        disabled={none || !canDelete}
        title={canDelete ? undefined : "Guruhda faqat o'z xabarlaringizni o'chira olasiz"}
        onClick={() => {
          if (selectedMessageIds.size === 0) return;
          const isGroup = (chatMode as string) === "group";
          const hasMyMessage = isGroup
            ? false
            : messages.some(
              (m) =>
                selectedMessageIds.has(m.id) &&
                m.senderId === currentUser?.id,
            );
          const activePartnerName =
            users.find((u) => u.id === selectedUserId)?.displayName ||
            "suhbatdosh";
          const partner = users.find((u) => u.id === selectedUserId);
          setDeleteModalState({
            isOpen: true,
            messageIds: [...selectedMessageIds],
            canDeleteForEveryone: hasMyMessage && (!partner?.isTelegram || Boolean(partner.telegramActive)),
            recipientName: activePartnerName,
            isGroup,
          });
        }}
      >
        O'chirish
      </button>
      <button
        className="sel-btn sel-cancel"
        onClick={() => {
          setIsSelectionMode(false);
          setSelectedMessageIds(new Set());
        }}
      >
        Bekor qilish
      </button>
    </div>
  );
}
