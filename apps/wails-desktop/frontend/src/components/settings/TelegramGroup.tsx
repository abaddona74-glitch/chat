import { useCallback, useState } from "react";
import toast from "react-hot-toast";
import { useTelegramLink } from "../../hooks/useTelegramLink";
import { unlinkTelegram } from "../../lib/telegram";
import { isNativeMobileRuntime } from "../../platform/bridge";
import { ConfirmDialog } from "../modals/ConfirmDialog";
import { TelegramPeopleDialog } from "../modals/TelegramPeopleDialog";
import { Group, Row } from "./SettingsParts";

/** Linking one's own Telegram, and choosing whom to write to there. */
export function TelegramGroup() {
  const { state, qr, password, setPassword, isChecking, attempt, begin, cancel, submitPassword } = useTelegramLink();
  const [choosing, setChoosing] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const stopChoosing = useCallback(() => setChoosing(false), []);
  const stopUnlinking = useCallback(() => setUnlinking(false), []);

  const unlink = () =>
    attempt(async () => {
      if (await unlinkTelegram()) toast.success("Telegram uzildi");
      else toast("Bu yerda uzildi. Telegram → Sozlamalar → Qurilmalar'dan ham sessiyani yoping.", { duration: 8000 });
    }, "Telegram'ni uzib bo'lmadi");

  // A server that doesn't know about Telegram has nothing to show.
  if (!state || state.status === "unavailable") return null;
  const cancelButton = (
    <button type="button" className="st-btn" onClick={() => void cancel()}>
      Bekor qilish
    </button>
  );

  return (
    <Group
      title="Telegram"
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
          <Row
            label="QR kodni telefoningizdagi Telegram bilan skanerlang"
            hint={
              isNativeMobileRuntime
                ? "Telegram shu telefonda bo'lsa, uni avval kompyuterdagi Chat'dan ulang"
                : "Telegram: Sozlamalar → Qurilmalar → Qurilma ulash"
            }
          >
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
            <button type="submit" className="st-btn primary" disabled={!password || isChecking}>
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
