import { Game as GameIcon } from "iconsax-react";
import { useEffect, useState } from "react";
import { type Game, gamesToOffer } from "../../lib/gameInvites";
import { GetInviteGames, type InviteGame } from "../../platform/bridge";
import { Dialog } from "../window/Dialog";

const MAX_NAME = 80;
const TEAM_SIZES = [2, 3, 4, 5, 6, 8, 10];
const SLOTS_KEY = "invite_slots";

type GameInviteDialogProps = {
  /** People in the group; undefined in a direct chat. */
  memberCount?: number;
  /** Returns whether the invite went out. */
  onSend: (game: Game, slots: number | null) => Promise<boolean>;
  onClose: () => void;
};

/** Choosing the game to call this chat to. A press on a game sends the invite. */
export function GameInviteDialog({ memberCount, onSend, onClose }: GameInviteDialogProps) {
  const [own, setOwn] = useState<InviteGame[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const sizes = TEAM_SIZES.filter((size) => size <= (memberCount ?? 0));
  const [slots, setSlots] = useState<number | null>(() => {
    const saved = Number(localStorage.getItem(SLOTS_KEY));
    return sizes.includes(saved) ? saved : null;
  });

  useEffect(() => {
    void GetInviteGames().then(setOwn);
  }, []);

  const typed = query.replace(/\s+/g, " ").trim();
  const search = typed.toLowerCase();
  const found = gamesToOffer(own).filter((game) => game.name.toLowerCase().includes(search));
  const canSendTyped = typed && !found.some((game) => game.name.toLowerCase() === search);

  const send = async (game: Game) => {
    if (busy) return;
    setBusy(true);
    if (sizes.length > 0) localStorage.setItem(SLOTS_KEY, String(slots ?? 0));
    if (await onSend(game, slots)) onClose();
    else setBusy(false);
  };

  return (
    <Dialog label="O'yinga chaqirish" className="create-group-dialog" onClose={onClose}>
      <h3>O'yinga chaqirish</h3>
      {sizes.length > 0 && (
        <div className="team-size" role="radiogroup" aria-label="Necha kishi kerak">
          <span>Necha kishi kerak</span>
          <div>
            {[null, ...sizes].map((size) => (
              <button
                key={size ?? "any"}
                type="button"
                role="radio"
                aria-checked={slots === size}
                onClick={() => setSlots(size)}
              >
                {size ?? "Farqi yo'q"}
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSendTyped) void send({ name: typed });
          else if (typed && found[0]) void send(found[0]);
        }}
      >
        <input
          type="text"
          placeholder="O'yin nomi"
          aria-label="O'yin nomi"
          maxLength={MAX_NAME}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
      </form>
      <div className="pick-list">
        {found.map((game) => (
          <GameRow
            key={`${game.steamAppId ?? ""}${game.name}`}
            name={game.name}
            detail={game.running ? "Hozir ochiq" : undefined}
            disabled={busy}
            onPick={() => void send(game)}
          />
        ))}
        {canSendTyped && (
          <GameRow name={typed} detail="Shu nom bilan chaqirish" disabled={busy} onPick={() => void send({ name: typed })} />
        )}
      </div>
      <div className="confirm-actions">
        <button type="button" onClick={onClose}>
          Bekor qilish
        </button>
      </div>
    </Dialog>
  );
}

function GameRow({ name, detail, disabled, onPick }: { name: string; detail?: string; disabled: boolean; onPick: () => void }) {
  return (
    <button type="button" className="pick-row" disabled={disabled} onClick={onPick}>
      <span className="pick-avatar game-avatar">
        <GameIcon size={20} variant="Linear" color="currentColor" />
      </span>
      <span className="pick-name">
        <span>{name}</span>
        {detail && <small>{detail}</small>}
      </span>
    </button>
  );
}
