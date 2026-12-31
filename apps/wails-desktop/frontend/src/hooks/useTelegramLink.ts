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
} from "../lib/telegram";
import { readAxiosMessage } from "../utils/formatters";

const POLL_MS = 1500;
const isLinking = (state: TelegramState | null) =>
  state?.status === "starting" || state?.status === "qr" || state?.status === "password";

/** The steps of linking one's own Telegram. Leaving the screen halfway cancels the link. */
export function useTelegramLink() {
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<TelegramState | null>(null);
  const [qr, setQr] = useState("");
  const [password, setPassword] = useState("");
  const [isChecking, setIsChecking] = useState(false);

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
  const waiting = linking || (state?.status === "linked" && !state.isConnected);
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
  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    const typed = password;
    setPassword("");
    setIsChecking(true);
    await attempt(() => sendTelegramPassword(typed), "Parolni yuborib bo'lmadi");
    setIsChecking(false);
  };

  return { state, failed, qr, password, setPassword, isChecking, attempt, begin, cancel, submitPassword };
}
