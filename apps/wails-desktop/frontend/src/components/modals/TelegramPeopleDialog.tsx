import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { chooseTelegramPeople, fetchTelegramPeople } from "../../lib/telegram";
import type { PublicUser } from "../../types";
import { readAxiosMessage } from "../../utils/formatters";
import { Dialog } from "../window/Dialog";
import { asSearch, isNamed, PeoplePicker } from "./PeoplePicker";

/** Chooses which people from Telegram appear among the chats. */
export function TelegramPeopleDialog({ onClose }: { onClose: () => void }) {
  const [people, setPeople] = useState<PublicUser[] | null>(null);
  const [problem, setProblem] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setProblem("");
    try {
      const found = await fetchTelegramPeople();
      setChosen(found.filter((p) => p.isChosen).map((p) => p.id));
      // The chosen ones first; the rest stay in the order of the latest chats.
      setPeople(
        [...found]
          .sort((a, b) => Number(b.isChosen) - Number(a.isChosen))
          .map(({ id, name, username }) => ({ id, email: "", displayName: name, username })),
      );
    } catch (error) {
      setProblem(readAxiosMessage(error, "Odamlar ro'yxatini yuklab bo'lmadi"));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const search = asSearch(query);
  const shown = useMemo(() => (people ?? []).filter((p) => isNamed(p, search)), [people, search]);

  const save = async () => {
    setSaving(true);
    try {
      await chooseTelegramPeople(chosen);
      toast.success("Odamlar saqlandi");
      onClose();
    } catch (error) {
      toast.error(readAxiosMessage(error, "Saqlab bo'lmadi"));
      setSaving(false);
    }
  };

  return (
    <Dialog label="Telegram'dagi odamlar" className="create-group-dialog" onClose={onClose}>
      <h3>Telegram'dagi odamlar</h3>
      <input
        type="text"
        placeholder="Ism yoki username"
        aria-label="Odam qidirish"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />
      {people && !problem ? (
        <PeoplePicker users={shown} chosen={chosen} onChange={setChosen} empty="Hech kim topilmadi" />
      ) : (
        <p className="pick-empty">{problem || "Yuklanmoqda..."}</p>
      )}
      <div className="confirm-actions">
        <button type="button" onClick={onClose}>
          Bekor qilish
        </button>
        {problem ? (
          <button type="button" className="primary" onClick={() => void load()}>
            Qayta urinish
          </button>
        ) : (
          <button type="button" className="primary" disabled={!people || saving} onClick={() => void save()}>
            Saqlash ({chosen.length})
          </button>
        )}
      </div>
    </Dialog>
  );
}
