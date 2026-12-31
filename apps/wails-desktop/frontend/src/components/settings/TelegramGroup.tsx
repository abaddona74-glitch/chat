import { FormEvent, useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import toast from "react-hot-toast";
import {
  beginTelegramLink,
  cancelTelegramLink,
  fetchTelegram,
  sendTelegramPassword,
  TELEGRAM_CHANGED,
  TelegramState,
  unlinkTelegram,
} from "../../lib/telegram";
import { isNativeMobileRuntime } from "../../platform/bridge";
import { readAxiosMessage } from "../../utils/formatters";
import { ConfirmDialog } from "../modals/ConfirmDialog";
import { TelegramPeopleDialog } from "../modals/TelegramPeopleDialog";
import { Group, Row } from "./SettingsParts";

const POLL_MS = 1500;
const isLinking = (state: TelegramState | null) =>
  state?.status === "starting" || state?.status === "qr" || state?.status === "password";

/**
 * Linking one's own Telegram, and choosing whom to write to there. In a window of its own `onLinked` is
 * called as soon as people can be chosen.
 */
export function TelegramGroup({ onLinked }: { onLinked?: () => void }) {
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<TelegramState | null>(null);
  const [qr, setQr] = useState("");
  const [password, setPassword] = useState("");
  const [choosing, setChoosing] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const stopChoosing = useCallback(() => setChoosing(false), []);
  const stopUnlinking = useCallback(() => setUnlinking(false), []);

  const load = useCallback(
    () =>
      fetchTelegram().then(
        (next) => {
          setState(next);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [],
  );
  useEffect(() => {
    void load();
    window.addEventListener(TELEGRAM_CHANGED, load);
    return () => window.removeEventListener(TELEGRAM_CHANGED, load);
  }, [load]);

  const linking = isLinking(state);
  const isReady = state?.status === "linked" && state.isConnected;
  const waiting = linking || (state?.status === "linked" && !state.isConnected);
  useEffect(() => {
    if (isReady) onLinked?.();
  }, [isReady, onLinked]);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [waiting, load]);
  // A code nobody looks at any more must not stay valid. For a finished link the server ignores this.
  useEffect(() => {
    if (!linking) return;
    return () => void cancelTelegramLink().catch(() => undefined);
  }, [linking]);

  const url = state?.status === "qr" ? state.url : "";
  useEffect(() => {
    setQr("");
    if (!url) return;
    let stale = false;
    void QRCode.toDataURL(url, { width: 336, margin: 1 }).then((data) => !stale && setQr(data));
    return () => {
      stale = true;
    };
  }, [url]);

  const attempt = async (action: () => Promise<unknown>, problem: string) => {
    try {
      await action();
    } catch (error) {
      toast.error(readAxiosMessage(error, problem));
    }
    await load();
  };
  const begin = () => attempt(beginTelegramLink, "Telegram'ni ulab bo'lmadi");
  const cancel = () => attempt(cancelTelegramLink, "Bekor qilib bo'lmadi");
  const submitPassword = (e: FormEvent) => {
    e.preventDefault();
    const typed = password;
    setPassword("");
    void attempt(() => sendTelegramPassword(typed), "Parolni yuborib bo'lmadi");
  };
  const unlink = () =>
    attempt(async () => {
      if (await unlinkTelegram()) toast.success("Telegram uzildi");
      else toast("Bu yerda uzildi. Telegram → Sozlamalar → Qurilmalar'dan ham sessiyani yoping.", { duration: 8000 });
    }, "Telegram'ni uzib bo'lmadi");

  if (!state || state.status === "unavailable") {
    // Among the settings a server without Telegram has nothing to show.
    if (!onLinked) return null;
    if (!state && !failed) return <p className="pick-empty">Yuklanmoqda...</p>;
    return <p className="pick-empty">{state ? "Bu serverda Telegram hali yoqilmagan." : "Server bilan aloqa yo'q. Keyinroq urinib ko'ring."}</p>;
  }
  const cancelButton = (
    <button type="button" className="st-btn" onClick={() => void cancel()}>
      Bekor qilish
    </button>
  );

  return (
    <Group
      title={onLinked ? undefined : "Telegram"}
      note="Telegram API orqali ishlaydi. Faqat siz tanlagan odamlar bilan yozishmalar shu yerga keladi va serverda saqlanadi. Hozircha faqat matn yuboriladi."
    >
      {(state.status === "none" || state.status === "failed") && (
        <Row
          label={state.status === "failed" ? "Ulanmadi" : "Telegram hisobingiz ulanmagan"}
          hint={state.status === "failed" ? state.message : "Odamlaringizga shu yerdan, o'z nomingizdan yozasiz"}
        >
          <button type="button" className="st-btn primary" onClick={() => void begin()}>
            {state.status === "failed" ? "Qayta urinish" : "Ulash"}
          </button>
        </Row>
      )}

      {state.status === "starting" && <Row label="Telegram'ga ulanmoqda...">{cancelButton}</Row>}

      {state.status === "qr" && (
        <>
          <Row label="QR kodni telefoningizdagi Telegram bilan skanerlang" hint={
              isNativeMobileRuntime
                ? "Telegram shu telefonda bo'lsa, uni avval kompyuterdagi Chat'dan ulang"
                : "Telegram: Sozlamalar → Qurilmalar → Qurilma ulash"
            }>
            {cancelButton}
          </Row>
          <div className="st-form">{qr && <img src={qr} alt="Telegram'ga kirish uchun QR kod" className="st-qr" />}</div>
        </>
      )}

      {state.status === "password" && (
        <form className="st-form" onSubmit={submitPassword}>
          <label htmlFor="telegram-password">
            {state.wrong ? "Parol noto'g'ri. Qaytadan kiriting." : "Telegram'dagi ikki bosqichli parolingizni kiriting."}
          </label>
          <input
            id="telegram-password"
            type="password"
            autoComplete="off"
            autoFocus
            placeholder="Telegram paroli"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div className="st-form-actions">
            {cancelButton}
            <button type="submit" className="st-btn primary" disabled={!password}>
              Davom etish
            </button>
          </div>
        </form>
      )}

      {state.status === "linked" && (
        <>
          <Row label={state.name} hint={state.isConnected ? "Ulangan" : "Telegram bilan aloqa tiklanmoqda..."}>
            <button type="button" className="st-btn danger" onClick={() => setUnlinking(true)}>
              Uzish
            </button>
          </Row>
          <Row label="Odamlar" hint={state.contacts > 0 ? `${state.contacts} kishi tanlangan` : "Hali hech kim tanlanmagan"}>
            <button type="button" className="st-btn" disabled={!state.isConnected} onClick={() => setChoosing(true)}>
              Tanlash
            </button>
          </Row>
        </>
      )}

      {choosing && <TelegramPeopleDialog onClose={stopChoosing} />}
      {unlinking && (
        <ConfirmDialog
          title="Telegram uzilsinmi?"
          description="Yozishmalar tarixi shu yerda qoladi, lekin yangi xabarlar kelmaydi va yuborilmaydi. Qayta ulasangiz, odamlarni yana tanlaysiz."
          confirmLabel="Uzish"
          onConfirm={unlink}
          onClose={stopUnlinking}
        />
      )}
    </Group>
  );
}
