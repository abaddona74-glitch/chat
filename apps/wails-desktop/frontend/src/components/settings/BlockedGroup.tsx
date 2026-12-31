import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { BlockedUser, fetchBlocked, setBlocked } from "../../lib/blocks";
import { readAxiosMessage } from "../../utils/formatters";
import { Group, Row } from "./SettingsParts";

/** The people the user has blocked. */
export function BlockedGroup() {
  const [users, setUsers] = useState<BlockedUser[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setUsers(await fetchBlocked());
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const unblock = async (user: BlockedUser) => {
    try {
      await setBlocked(user.id, false);
      setUsers((prev) => prev && prev.filter((u) => u.id !== user.id));
    } catch (error) {
      toast.error(readAxiosMessage(error, "Blokdan chiqarib bo'lmadi"));
    }
  };

  return (
    <Group title="Bloklanganlar" note="Ular sizga yoza olmaydi, qo'ng'iroq qila olmaydi va onlayn ekaningizni ko'rmaydi.">
      {failed ? (
        <Row label="Ro'yxatni yuklab bo'lmadi">
          <button type="button" className="st-btn" onClick={() => void load()}>
            Qayta urinish
          </button>
        </Row>
      ) : !users ? (
        <Row label="Yuklanmoqda..." />
      ) : users.length === 0 ? (
        <Row label="Hech kim bloklanmagan" />
      ) : (
        users.map((user) => (
          <Row key={user.id} label={user.displayName} hint={user.username && `@${user.username}`}>
            <button type="button" className="st-btn" onClick={() => void unblock(user)}>
              Blokdan chiqarish
            </button>
          </Row>
        ))
      )}
    </Group>
  );
}
