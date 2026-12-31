import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { DeviceSession, closeOtherSessions, closeSession, deviceName, fetchSessions } from "../../lib/sessions";
import { formatReadReceiptTime, readAxiosMessage } from "../../utils/formatters";
import { ConfirmDialog } from "../modals/ConfirmDialog";
import { Group, Row } from "./SettingsParts";

function details(session: DeviceSession) {
  const seen = session.isCurrent ? "shu qurilma" : formatReadReceiptTime(session.lastSeenAt);
  return [/^\d/.test(session.clientVersion ?? "") && `v${session.clientVersion}`, session.ip, seen].filter(Boolean).join(" · ");
}

/** The devices signed in to the account, and signing them out. */
export function SessionsGroup() {
  const [sessions, setSessions] = useState<DeviceSession[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState<DeviceSession | "others" | null>(null);
  const stopAsking = useCallback(() => setAsking(null), []);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setSessions(await fetchSessions());
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const signOut = async () => {
    try {
      await (asking === "others" ? closeOtherSessions() : closeSession((asking as DeviceSession).id));
      toast.success(asking === "others" ? "Boshqa qurilmalar hisobdan chiqarildi" : "Qurilma hisobdan chiqarildi");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Qurilmani chiqarib bo'lmadi"));
    }
    await load();
  };

  return (
    <Group
      title="Qurilmalar"
      note="Ilova yangilanmagan qurilmalar ro'yxatda ko'rinmaydi, lekin umumiy tugma ularni ham chiqaradi."
    >
      {failed ? (
        <Row label="Qurilmalar ro'yxatini yuklab bo'lmadi">
          <button type="button" className="st-btn" onClick={() => void load()}>
            Qayta urinish
          </button>
        </Row>
      ) : !sessions ? (
        <Row label="Yuklanmoqda..." />
      ) : (
        <>
          {[...sessions]
            .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent))
            .map((session) => (
              <Row key={session.id} label={deviceName(session)} hint={details(session)}>
                {!session.isCurrent && (
                  <button type="button" className="st-btn danger" onClick={() => setAsking(session)}>
                    Chiqarish
                  </button>
                )}
              </Row>
            ))}
          <Row label="Boshqa hamma qurilmalar" hint="Faqat shu qurilma hisobda qoladi">
            <button type="button" className="st-btn danger" onClick={() => setAsking("others")}>
              Hammasini chiqarish
            </button>
          </Row>
        </>
      )}
      {asking && (
        <ConfirmDialog
          title={asking === "others" ? "Hamma qurilmadan chiqilsinmi?" : "Qurilma chiqarilsinmi?"}
          description={
            asking === "others"
              ? "Shu qurilmadan boshqa hammasida qaytadan kirish kerak bo'ladi."
              : `${deviceName(asking)}: unda qaytadan kirish kerak bo'ladi.`
          }
          confirmLabel="Chiqarish"
          onConfirm={signOut}
          onClose={stopAsking}
        />
      )}
    </Group>
  );
}
