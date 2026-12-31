import { useState } from "react";
import { Send2 } from "iconsax-react";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { PublicUser } from "../../types";

export function BotBadge() {
  return <span className="bot-badge">BOT</span>;
}

/** Marks a person who is written to in Telegram. */
export function TelegramBadge() {
  return (
    <span className="bot-badge telegram">
      <Send2 size={11} variant="Bold" color="currentColor" />
      Telegram
    </span>
  );
}

/** What the bot does, shown while its chat is empty. */
export function BotIntro({ bot }: { bot: PublicUser }) {
  return (
    <div className="bot-intro">
      <strong>{bot.displayName}</strong>
      <p>{bot.botDescription || "Suhbatni boshlash uchun pastdagi tugmani bosing."}</p>
    </div>
  );
}

type BotStartBarProps = {
  bot: PublicUser;
  restart: boolean;
  onStarted: () => void;
};

/** Stands where the composer is until the bot is started: it can't be written to before that. */
export function BotStartBar({ bot, restart, onStarted }: BotStartBarProps) {
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      await api.post(`/bots/${bot.id}/start`);
      onStarted();
    } catch {
      toast.error("Botni boshlab bo'lmadi");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="composer bot-start">
      <button type="button" disabled={busy} onClick={() => void start()}>
        {restart ? "Qayta boshlash" : "Boshlash"}
      </button>
    </section>
  );
}
