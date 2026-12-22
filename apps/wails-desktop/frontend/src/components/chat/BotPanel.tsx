import { FormEvent, useEffect, useState } from "react";
import { Camera, Edit2, Trash } from "iconsax-react";
import toast from "react-hot-toast";
import { MyBot, errorText, fetchMyBots, updateMyBot, uploadPhoto } from "../../lib/myBots";
import { PublicUser } from "../../types";
import { avatarTint, getInitialLetter, hasUsableAvatar, normalizeFileUrl } from "../../utils/formatters";
import { CopyName } from "../CopyName";
import { BotBadge } from "./BotParts";

type BotPanelProps = {
  bot: PublicUser;
  onStop: (bot: PublicUser) => void;
  onChanged: (bot: MyBot) => void;
  onOpenPhoto: (url: string) => void;
};

/** A bot's profile. Its owner can change the photo, name and description right here. */
export function BotPanel({ bot, onStop, onChanged, onOpenPhoto }: BotPanelProps) {
  const [mine, setMine] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    // Without an answer the panel stays as everyone else sees it.
    fetchMyBots()
      .then((bots) => current && setMine(bots.some((b) => b.id === bot.id)))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [bot.id]);

  const photo =
    hasUsableAvatar(bot.avatarUrl) && bot.avatarUrl !== brokenPhoto ? normalizeFileUrl(bot.avatarUrl) : undefined;

  const change = async (data: () => Promise<Partial<MyBot>>, fallback: string) => {
    setBusy(true);
    try {
      onChanged(await updateMyBot(bot.id, await data()));
      toast.success("Saqlandi");
      return true;
    } catch (error) {
      toast.error(errorText(error, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="right-profile">
        <div className="pf-photo gp-photo">
          {photo ? (
            <button type="button" className="pf-avatar" onClick={() => onOpenPhoto(photo)} aria-label="Bot rasmini ochish">
              <img src={photo} alt="" onError={() => setBrokenPhoto(bot.avatarUrl ?? null)} />
            </button>
          ) : (
            <div className="pf-avatar" style={{ background: avatarTint(bot.id), color: "#fff" }}>
              {getInitialLetter(bot.displayName)}
            </div>
          )}
          {mine && (
            <label
              className={`pf-photo-edit${busy ? " busy" : ""}`}
              title={photo ? "Rasmni almashtirish" : "Rasm qo'yish"}
            >
              <Camera size={16} variant="Linear" color="currentColor" />
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label={photo ? "Bot rasmini almashtirish" : "Botga rasm qo'yish"}
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void change(async () => ({ avatarUrl: await uploadPhoto(file) }), "Rasmni yuklab bo'lmadi");
                }}
              />
            </label>
          )}
        </div>
        <h3>
          {bot.displayName} <BotBadge />
        </h3>
        {bot.username && <CopyName username={bot.username} className="right-profile-username" />}
      </div>

      <div className="right-section">
        {editing ? (
          <BotEditForm
            bot={bot}
            busy={busy}
            onCancel={() => setEditing(false)}
            onSave={async (data) => {
              if (await change(async () => data, "Saqlab bo'lmadi")) setEditing(false);
            }}
          />
        ) : (
          <>
            {bot.botDescription && <p className="right-note bot-about">{bot.botDescription}</p>}
            <div className="bot-panel-actions">
              {mine && (
                <button type="button" className="st-btn" onClick={() => setEditing(true)}>
                  <Edit2 size={16} variant="Linear" color="currentColor" />
                  Tahrirlash
                </button>
              )}
              {mine && photo && (
                <button
                  type="button"
                  className="st-btn"
                  disabled={busy}
                  onClick={() => void change(async () => ({ avatarUrl: null }), "Rasmni olib tashlab bo'lmadi")}
                >
                  <Trash size={16} variant="Linear" color="currentColor" />
                  Rasmni olib tashlash
                </button>
              )}
              {bot.botActive && (
                <button type="button" className="st-btn danger" onClick={() => onStop(bot)}>
                  Botni to'xtatish
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}

type BotEditFormProps = {
  bot: PublicUser;
  busy: boolean;
  onCancel: () => void;
  onSave: (data: Partial<MyBot>) => Promise<void>;
};

function BotEditForm({ bot, busy, onCancel, onSave }: BotEditFormProps) {
  const [displayName, setDisplayName] = useState(bot.displayName);
  const [description, setDescription] = useState(bot.botDescription ?? "");
  const name = displayName.trim();
  const about = description.trim();
  const changed = name !== bot.displayName || about !== (bot.botDescription ?? "");

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (name && changed && !busy) void onSave({ displayName: name, description: about || null });
  };

  return (
    <form className="st-form bot-panel-form" onSubmit={save}>
      <input
        type="text"
        aria-label="Bot nomi"
        placeholder="Bot nomi"
        maxLength={64}
        autoFocus
        value={displayName}
        onChange={(e) => setDisplayName(e.target.value)}
      />
      <textarea
        rows={4}
        maxLength={512}
        aria-label="Bot haqida"
        placeholder="Bu bot nima qila oladi?"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="st-form-actions">
        <button type="button" className="st-btn quiet" onClick={onCancel}>
          Bekor qilish
        </button>
        <button type="submit" className="st-btn primary" disabled={!name || !changed || busy}>
          Saqlash
        </button>
      </div>
    </form>
  );
}
