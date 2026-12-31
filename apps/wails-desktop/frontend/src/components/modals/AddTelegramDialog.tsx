import { useState, type ReactNode } from "react";
import { Eye, EyeSlash, InfoCircle, Lock1, ScanBarcode, Send2 } from "iconsax-react";
import { useTelegramLink } from "../../hooks/useTelegramLink";
import { isNativeMobileRuntime } from "../../platform/bridge";
import { Dialog } from "../window/Dialog";
import { DialogStep } from "../window/DialogStep";
import { TelegramPeopleDialog } from "./TelegramPeopleDialog";

/** Adds people from Telegram to the chats; whoever has not linked their Telegram yet does that first. */
export function AddTelegramDialog({ onClose }: { onClose: () => void }) {
  const { state, failed, qr, password, setPassword, isChecking, begin, submitPassword } = useTelegramLink();
  const [isShown, setIsShown] = useState(false);
  if (state?.status === "linked" && state.isConnected) return <TelegramPeopleDialog onClose={onClose} />;

  // Closing the window halfway cancels the link, so every step needs only one way out.
  const actions = (primary?: ReactNode) => (
    <div className="confirm-actions">
      <button type="button" onClick={onClose}>
        {primary ? "Bekor qilish" : "Yopish"}
      </button>
      {primary}
    </div>
  );

  const step = () => {
    if (!state && failed)
      return (
        <>
          <DialogStep icon={InfoCircle} isProblem title="Server bilan aloqa yo'q" text="Birozdan keyin qayta urinib ko'ring." />
          {actions()}
        </>
      );
    if (!state || state.status === "starting" || state.status === "linked")
      return (
        <>
          <DialogStep icon={Send2} title="Telegram'ga ulanmoqda" text="Bir necha soniya kuting..." />
          {actions()}
        </>
      );
    if (state.status === "unavailable")
      return (
        <>
          <DialogStep icon={InfoCircle} title="Telegram yoqilmagan" text="Bu serverda Telegram hali sozlanmagan." />
          {actions()}
        </>
      );
    if (state.status === "qr")
      return (
        <>
          <DialogStep
            icon={ScanBarcode}
            title="QR kodni skanerlang"
            text={
              isNativeMobileRuntime
                ? "Telegram shu telefonda bo'lsa, uni avval kompyuterdagi Chat'dan ulang."
                : "Telefoningizdagi Telegram: Sozlamalar → Qurilmalar → Qurilma ulash"
            }
          >
            <div className="dialog-step-qr">{qr && <img src={qr} alt="Telegram'ga kirish uchun QR kod" />}</div>
          </DialogStep>
          {actions()}
        </>
      );
    if (state.status === "password")
      return (
        <form onSubmit={submitPassword}>
          <DialogStep
            icon={Lock1}
            isProblem={state.wrong}
            title={state.wrong ? "Parol noto'g'ri" : "Telegram paroli"}
            text={
              state.wrong
                ? "Tekshirib, qaytadan kiriting."
                : "Hisobingiz ikki bosqichli parol bilan himoyalangan. Shu parolni kiriting."
            }
          >
            <div className={`dialog-step-password${state.wrong ? " problem" : ""}`}>
              <input
                id="telegram-password"
                type={isShown ? "text" : "password"}
                autoComplete="off"
                autoFocus
                placeholder="Parol"
                aria-label="Telegram paroli"
                aria-invalid={state.wrong}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                aria-label={isShown ? "Parolni yashirish" : "Parolni ko'rsatish"}
                onClick={() => setIsShown((shown) => !shown)}
              >
                {isShown ? (
                  <EyeSlash size={19} variant="Linear" color="currentColor" />
                ) : (
                  <Eye size={19} variant="Linear" color="currentColor" />
                )}
              </button>
            </div>
          </DialogStep>
          {actions(
            <button type="submit" className="primary" disabled={!password || isChecking}>
              {isChecking ? "Tekshirilmoqda..." : "Davom etish"}
            </button>,
          )}
        </form>
      );
    return (
      <>
        <DialogStep
          icon={state.status === "failed" ? InfoCircle : Send2}
          isProblem={state.status === "failed"}
          title={state.status === "failed" ? "Ulanmadi" : "Telegram'ni ulang"}
          text={
            state.status === "failed"
              ? state.message
              : "Faqat siz tanlagan odamlar bilan yozishmalar shu yerga keladi va serverda saqlanadi. Hozircha faqat matn."
          }
        />
        {actions(
          <button type="button" className="primary" onClick={() => void begin()}>
            {state.status === "failed" ? "Qayta urinish" : "Ulash"}
          </button>,
        )}
      </>
    );
  };

  return (
    <Dialog label="Telegram'dan odam qo'shish" className="create-group-dialog dialog-step" onClose={onClose}>
      {step()}
    </Dialog>
  );
}
