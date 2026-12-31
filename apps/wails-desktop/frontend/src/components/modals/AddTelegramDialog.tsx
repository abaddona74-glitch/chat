import { useCallback, useState } from "react";
import { TelegramGroup } from "../settings/TelegramGroup";
import { Dialog } from "../window/Dialog";
import { TelegramPeopleDialog } from "./TelegramPeopleDialog";

/** Adds people from Telegram to the chats; whoever has not linked their Telegram yet does that first. */
export function AddTelegramDialog({ onClose }: { onClose: () => void }) {
  const [isLinked, setIsLinked] = useState(false);
  const onLinked = useCallback(() => setIsLinked(true), []);
  if (isLinked) return <TelegramPeopleDialog onClose={onClose} />;
  return (
    <Dialog label="Telegram'dan odam qo'shish" className="create-group-dialog" onClose={onClose}>
      <h3>Telegram'dan odam qo'shish</h3>
      <TelegramGroup onLinked={onLinked} />
      <div className="confirm-actions">
        <button type="button" onClick={onClose}>
          Yopish
        </button>
      </div>
    </Dialog>
  );
}
