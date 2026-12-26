import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Bookmark2 } from "iconsax-react";
import { api } from "../../lib/api";
import { PublicUser } from "../../types";
import { readAxiosMessage } from "../../utils/formatters";
import { ChatAvatar } from "../chat/ChatAvatar";
import { UnifiedChatItem } from "../chat/ChatListItem";
import { Dialog } from "../window/Dialog";
import { asSearch, isNamed } from "./PeoplePicker";

const SAVED = "Saqlangan xabarlar";

interface ForwardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: PublicUser | null;
  /** Direct chats and groups, in the order of the chat list. */
  chats: UnifiedChatItem[];
  selectedMessageIds: Set<string>;
  onForwardComplete: () => void;
}

export function ForwardModal({
  isOpen,
  onClose,
  currentUser,
  chats,
  selectedMessageIds,
  onForwardComplete,
}: ForwardModalProps) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) setQuery("");
  }, [isOpen]);

  if (!isOpen || !currentUser) return null;

  const search = asSearch(query);
  const found = chats.filter((c) =>
    c.kind === "group"
      ? c.group.name.toLowerCase().includes(search)
      : c.id !== currentUser.id && isNamed(c.user, search),
  );
  const showSaved = SAVED.toLowerCase().includes(search);

  /** On failure the choice stays, so another chat can be tried. */
  const forwardTo = async (target: { recipientId: string } | { groupId: string }, done: string) => {
    setBusy(true);
    try {
      await api.post("/messages/forward", { messageIds: [...selectedMessageIds], ...target });
      toast.success(done);
      onForwardComplete();
      onClose();
    } catch (err) {
      toast.error(readAxiosMessage(err, "Yuborib bo'lmadi"));
    } finally {
      setBusy(false);
    }
  };

  const count = selectedMessageIds.size;

  return (
    <Dialog label="Kimga yuborilsin" className="create-group-dialog" onClose={onClose}>
      <h3>Kimga yuborilsin</h3>
      <input
        type="text"
        placeholder="Qidirish"
        aria-label="Suhbat qidirish"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />
      {!showSaved && found.length === 0 ? (
        <p className="pick-empty">Hech narsa topilmadi</p>
      ) : (
        <div className="pick-list">
          {showSaved && (
            <button
              type="button"
              className="pick-row"
              disabled={busy}
              onClick={() => void forwardTo({ recipientId: currentUser.id }, `${count} ta xabar saqlandi`)}
            >
              <span className="pick-avatar saved-avatar">
                <Bookmark2 size={18} variant="Linear" color="#ffffff" />
              </span>
              <span className="pick-name">
                <span>{SAVED}</span>
              </span>
            </button>
          )}
          {found.map((c) => {
            const isGroup = c.kind === "group";
            const name = isGroup ? c.group.name : c.user.displayName;
            const members = isGroup ? (c.group._count?.members ?? c.group.members?.length) : undefined;
            const detail = isGroup ? members && `${members} a'zo` : c.user.username && `@${c.user.username}`;
            return (
              <button
                key={c.id}
                type="button"
                className="pick-row"
                disabled={busy}
                onClick={() =>
                  void forwardTo(isGroup ? { groupId: c.id } : { recipientId: c.id }, `${name}: ${count} ta xabar yuborildi`)
                }
              >
                <ChatAvatar id={c.id} name={name} url={isGroup ? c.group.avatarUrl : c.user.avatarUrl} isGroup={isGroup} />
                <span className="pick-name">
                  <span>{name}</span>
                  {detail && <small>{detail}</small>}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="confirm-actions">
        <button type="button" onClick={onClose}>
          Bekor qilish
        </button>
      </div>
    </Dialog>
  );
}
