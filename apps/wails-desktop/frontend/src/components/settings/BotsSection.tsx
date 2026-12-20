import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Add, ArrowLeft2, Copy } from "iconsax-react";
import { api } from "../../lib/api";
import { PublicUser } from "../../types";
import { avatarTint, getInitialLetter, normalizeFileUrl } from "../../utils/formatters";
import { ConfirmDialog } from "../modals/ConfirmDialog";
import { Group, Row, SwitchRow } from "./SettingsParts";

type MyBot = {
  id: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  description: string | null;
  readAll: boolean;
  inline: boolean;
};

const errorText = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

function BotAvatar({ bot }: { bot: MyBot }) {
  return (
    <span className="bot-avatar" style={{ background: avatarTint(bot.id) }}>
      {bot.avatarUrl ? <img src={normalizeFileUrl(bot.avatarUrl)} alt="" /> : getInitialLetter(bot.displayName)}
    </span>
  );
}

/** "Botlarim": creating bots, changing them and getting their tokens. */
export function BotsSection({
  startNew,
  onOpenBot,
}: {
  startNew: boolean;
  onOpenBot: (bot: PublicUser) => void;
}) {
  const [bots, setBots] = useState<MyBot[] | null>(null);
  const [failed, setFailed] = useState(false);
  /** "list", "new" or the id of the bot being changed. */
  const [view, setView] = useState(startNew ? "new" : "list");
  // Known only right after it was made: the server keeps a hash.
  const [token, setToken] = useState<string | null>(null);

  const load = () => {
    setFailed(false);
    api
      .get<{ bots: MyBot[] }>("/bots")
      .then((res) => setBots(res.data.bots))
      .catch(() => setFailed(true));
  };
  useEffect(load, []);

  const open = (next: string) => {
    setToken(null);
    setView(next);
  };

  if (failed) {
    return (
      <Group>
        <Row label="Botlar ro'yxatini yuklab bo'lmadi">
          <button type="button" className="st-btn" onClick={load}>
            Qayta urinish
          </button>
        </Row>
      </Group>
    );
  }
  if (!bots) return <p className="st-muted">Yuklanmoqda...</p>;

  if (view === "new") {
    return (
      <NewBot
        onBack={() => open("list")}
        onCreated={(bot, newToken) => {
          setBots([...bots, bot]);
          setToken(newToken);
          setView(bot.id);
        }}
      />
    );
  }

  const current = bots.find((b) => b.id === view);
  if (current) {
    return (
      <BotDetails
        key={current.id}
        bot={current}
        token={token}
        onToken={setToken}
        onBack={() => open("list")}
        onChanged={(bot) => setBots(bots.map((b) => (b.id === bot.id ? bot : b)))}
        onDeleted={() => {
          setBots(bots.filter((b) => b.id !== current.id));
          open("list");
        }}
        onOpenBot={onOpenBot}
      />
    );
  }

  return (
    <Group note="Botni dasturingiz token orqali boshqaradi. Bot API Telegramnikiga mos.">
      {bots.map((bot) => (
        <button type="button" key={bot.id} className="st-row bot-row" onClick={() => open(bot.id)}>
          <BotAvatar bot={bot} />
          <span className="st-row-text">
            <span>{bot.displayName}</span>
            <small>@{bot.username}</small>
          </span>
        </button>
      ))}
      <button type="button" className="st-row bot-row" onClick={() => open("new")}>
        <Add size={22} variant="Linear" color="currentColor" />
        <span className="st-row-text">
          <span>Yangi bot</span>
        </span>
      </button>
    </Group>
  );
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" className="st-btn quiet bot-back" onClick={onBack}>
      <ArrowLeft2 size={16} variant="Linear" color="currentColor" />
      Botlarim
    </button>
  );
}

type NewBotProps = { onBack: () => void; onCreated: (bot: MyBot, token: string) => void };

function NewBot({ onBack, onCreated }: NewBotProps) {
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const name = username.trim().replace(/^@/, "");
  const ready = /^[a-z][a-z0-9_]{1,26}bot$/i.test(name) && displayName.trim() && !busy;

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    try {
      const res = await api.post<{ bot: MyBot; token: string }>("/bots", { displayName, username: name });
      onCreated(res.data.bot, res.data.token);
    } catch (error) {
      toast.error(errorText(error, "Botni yaratib bo'lmadi"));
      setBusy(false);
    }
  };

  return (
    <>
      <BackButton onBack={onBack} />
      <Group
        title="Yangi bot"
        note={`Username lotin harflari, raqam va _ dan iborat bo'ladi va "bot" bilan tugaydi: ob_havo_bot.`}
      >
        <form className="st-form" onSubmit={(e) => void create(e)}>
          <input
            type="text"
            placeholder="Bot nomi"
            aria-label="Bot nomi"
            maxLength={64}
            autoFocus
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <input
            type="text"
            placeholder="username_bot"
            aria-label="Bot username"
            maxLength={31}
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <div className="st-form-actions">
            <button type="submit" className="st-btn primary" disabled={!ready}>
              Yaratish
            </button>
          </div>
        </form>
      </Group>
    </>
  );
}

type BotDetailsProps = {
  bot: MyBot;
  token: string | null;
  onToken: (token: string) => void;
  onBack: () => void;
  onChanged: (bot: MyBot) => void;
  onDeleted: () => void;
  onOpenBot: (bot: PublicUser) => void;
};

function BotDetails({ bot, token, onToken, onBack, onChanged, onDeleted, onOpenBot }: BotDetailsProps) {
  const [displayName, setDisplayName] = useState(bot.displayName);
  const [description, setDescription] = useState(bot.description ?? "");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<"token" | "delete" | null>(null);
  const changed =
    displayName.trim() !== bot.displayName || description.trim() !== (bot.description ?? "");

  const update = async (data: Partial<MyBot>) => {
    setBusy(true);
    try {
      const res = await api.patch<{ bot: MyBot }>(`/bots/${bot.id}`, data);
      onChanged(res.data.bot);
      toast.success("Saqlandi");
    } catch (error) {
      toast.error(errorText(error, "Saqlab bo'lmadi"));
    } finally {
      setBusy(false);
    }
  };

  const changePhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    setBusy(true);
    try {
      const uploaded = await api.post<{ url: string }>("/upload", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      await update({ avatarUrl: uploaded.data.url });
    } catch {
      toast.error("Rasmni yuklab bo'lmadi");
      setBusy(false);
    }
  };

  const copyToken = () =>
    navigator.clipboard.writeText(token ?? "").then(
      () => toast.success("Token nusxalandi"),
      () => toast.error("Nusxalab bo'lmadi"),
    );

  return (
    <>
      <BackButton onBack={onBack} />
      <Group>
        <div className="st-row">
          <BotAvatar bot={bot} />
          <div className="st-row-text bot-title">
            <span>{bot.displayName}</span>
            <small>@{bot.username}</small>
          </div>
          <div className="st-row-control">
            <label className="st-btn">
              Rasm
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={busy}
                onChange={(e) => void changePhoto(e)}
              />
            </label>
            <button
              type="button"
              className="st-btn"
              onClick={() =>
                onOpenBot({ ...bot, email: "", isBot: true, botActive: false, botDescription: bot.description })
              }
            >
              Chatni ochish
            </button>
          </div>
        </div>
      </Group>

      <Group
        title="Token"
        note={
          token
            ? "Tokenni hozir nusxalab oling, u boshqa ko'rsatilmaydi. Tokenni bilgan odam botni to'liq boshqaradi."
            : "Token faqat yaratilganda ko'rinadi. Yo'qotgan bo'lsangiz, yangisini oling: eskisi darhol ishlamay qoladi."
        }
      >
        {token ? (
          <div className="st-row">
            <code className="bot-token">{token}</code>
            <button type="button" className="st-btn primary" onClick={() => void copyToken()}>
              <Copy size={16} variant="Linear" color="currentColor" />
              Nusxalash
            </button>
          </div>
        ) : (
          <Row label="Bot tokeni">
            <button type="button" className="st-btn" onClick={() => setAsking("token")}>
              Yangi token olish
            </button>
          </Row>
        )}
      </Group>

      <Group title="Ma'lumotlar">
        <form
          className="st-form"
          onSubmit={(e) => {
            e.preventDefault();
            void update({ displayName: displayName.trim(), description: description.trim() || null });
          }}
        >
          <input
            type="text"
            aria-label="Bot nomi"
            maxLength={64}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <textarea
            rows={3}
            maxLength={512}
            aria-label="Bot haqida"
            placeholder="Bu bot nima qila oladi? Foydalanuvchi uni boshlashdan oldin ko'radi."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="st-form-actions">
            <button type="submit" className="st-btn primary" disabled={!changed || !displayName.trim() || busy}>
              Saqlash
            </button>
          </div>
        </form>
      </Group>

      <Group
        title="Guruhlarda"
        note="Guruhga qo'shilgandan keyin yoqsangiz, botni guruhdan chiqarib, qayta qo'shing. Admin qilingan bot hammasini o'qiydi."
      >
        <SwitchRow
          label="Barcha xabarlarni o'qiydi"
          hint="O'chiq bo'lsa, faqat buyruqlar, @username va o'ziga javoblarni oladi"
          checked={bot.readAll}
          disabled={busy}
          onChange={() => void update({ readAll: !bot.readAll })}
        />
      </Group>

      <Group
        title="Inline rejim"
        note={`Istalgan chatda @${bot.username} va so'z yozilsa, bot variantlar taklif qiladi, tanlangani yuboriladi. Botingiz inline_query ga javob berishi kerak.`}
      >
        <SwitchRow
          label="Boshqa chatlarda ham ishlaydi"
          checked={bot.inline}
          disabled={busy}
          onChange={() => void update({ inline: !bot.inline })}
        />
      </Group>

      <Group>
        <Row label="Botni o'chirish" hint="Barcha foydalanuvchilardagi yozishmalari ham o'chadi">
          <button type="button" className="st-btn danger" onClick={() => setAsking("delete")}>
            O'chirish
          </button>
        </Row>
      </Group>

      {asking === "token" && (
        <ConfirmDialog
          title="Yangi token olinsinmi?"
          description="Eski token darhol ishlamay qoladi. Botingiz kodiga yangisini qo'yishingiz kerak bo'ladi."
          confirmLabel="Yangi token"
          onClose={() => setAsking(null)}
          onConfirm={async () => {
            try {
              onToken((await api.post<{ token: string }>(`/bots/${bot.id}/token`)).data.token);
            } catch (error) {
              toast.error(errorText(error, "Token olib bo'lmadi"));
            }
          }}
        />
      )}
      {asking === "delete" && (
        <ConfirmDialog
          title={`${bot.displayName} o'chirilsinmi?`}
          description="Bot va uning barcha foydalanuvchilar bilan yozishmalari butunlay o'chadi. Buni qaytarib bo'lmaydi."
          confirmLabel="O'chirish"
          onClose={() => setAsking(null)}
          onConfirm={async () => {
            try {
              await api.delete(`/bots/${bot.id}`);
              onDeleted();
            } catch (error) {
              toast.error(errorText(error, "Botni o'chirib bo'lmadi"));
            }
          }}
        />
      )}
    </>
  );
}
