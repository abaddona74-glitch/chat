import { BotBadge, TelegramBadge } from "./chat/BotParts";
import { useEffect, useRef } from "react";
import { Call, CloseCircle, Copy, Message, Slash } from "iconsax-react";
import { PublicUser, ZeroTierNetwork } from "../types";
import { Group, Row } from "./settings/SettingsParts";
import { CopyName } from "./CopyName";
import { copyText } from "../utils/clipboard";
import { normalizeFileUrl } from "../utils/formatters";
import { FadeOut } from "./window/FadeOut";

export interface UserProfileModalProps {
  user: PublicUser | null;
  onClose: () => void;
  onSendMessage: (user: PublicUser) => void;
  /** Left out when a call can't be started (own profile, already in a call). */
  onCall?: (user: PublicUser) => void;
  /** Left out when there is no one to block (own profile, a bot). */
  onToggleBlock?: (user: PublicUser) => void;
  onOpenLightbox?: (url: string) => void;
  brokenAvatars: Record<string, boolean>;
  onAvatarError: (userId: string) => void;
  hasUsableAvatar: (url?: string | null) => boolean;
  getInitialLetter: (name?: string | null) => string;
  formatLastSeen: (date?: string | null) => string;
  myZeroTierNetworks?: ZeroTierNetwork[];
}

const same = (a?: string | null, b?: string | null) =>
  Boolean(a && b && a.toLowerCase() === b.toLowerCase());

function CopyButton({ text }: { text: string }) {
  return (
    <button
      type="button"
      className="st-btn quiet"
      title="Nusxalash"
      aria-label={`${text} nusxalash`}
      onClick={() => void copyText(text)}
    >
      <Copy size={17} variant="Linear" color="currentColor" />
    </button>
  );
}

export function UserProfileModal({
  user,
  onClose,
  onSendMessage,
  onCall,
  onToggleBlock,
  onOpenLightbox,
  brokenAvatars,
  onAvatarError,
  hasUsableAvatar,
  getInitialLetter,
  formatLastSeen,
  myZeroTierNetworks = [],
}: UserProfileModalProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A photo opened from here closes on its own.
      if (e.key === "Escape" && !document.querySelector(".lightbox-image")) onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!user) return null;

  const avatarUrl =
    hasUsableAvatar(user.avatarUrl) && !brokenAvatars[user.id]
      ? normalizeFileUrl(user.avatarUrl)
      : null;
  const networks = user.zerotierNetworks ?? [];

  return (
    <FadeOut className="dialog-overlay st-overlay" onClick={onClose}>
      <div
        className="pf-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={user.displayName}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="st-close" onClick={onClose} aria-label="Yopish">
          <CloseCircle size={21} variant="Linear" color="currentColor" />
        </button>
        <div className="pf-body">
          <div className="pf-hero">
            {avatarUrl ? (
              <button
                type="button"
                className="pf-avatar"
                onClick={() => onOpenLightbox?.(avatarUrl)}
                aria-label="Rasmni ochish"
              >
                <img src={avatarUrl} alt="" onError={() => onAvatarError(user.id)} />
              </button>
            ) : (
              <div className="pf-avatar">{getInitialLetter(user.displayName)}</div>
            )}
            <strong>
              {user.displayName} {user.isBot && <BotBadge />}{user.isTelegram && <TelegramBadge />}
            </strong>
            {!user.isBot && !user.isTelegram && (
              <span className={user.isOnline ? "online" : undefined}>
                {user.isOnline ? "onlayn" : formatLastSeen(user.lastSeenAt)}
              </span>
            )}
            {(user.statusText || user.statusEmoji) && (
              <p>
                {user.statusEmoji} {user.statusText}
              </p>
            )}
          </div>

          <div className="pf-actions">
            <button
              type="button"
              className="st-btn primary"
              onClick={() => {
                onSendMessage(user);
                onClose();
              }}
            >
              <Message size={18} variant="Linear" color="currentColor" />
              Xabar yozish
            </button>
            {onCall && !user.isBot && !user.isTelegram && (
              <button
                type="button"
                className="st-btn"
                onClick={() => {
                  onCall(user);
                  onClose();
                }}
              >
                <Call size={18} variant="Linear" color="currentColor" />
                Qo'ng'iroq
              </button>
            )}
            {onToggleBlock && (
              <button
                type="button"
                className={`st-btn${user.isBlocked ? "" : " danger"}`}
                onClick={() => {
                  onToggleBlock(user);
                  onClose();
                }}
              >
                <Slash size={18} variant="Linear" color="currentColor" />
                {user.isBlocked ? "Blokdan chiqarish" : "Bloklash"}
              </button>
            )}
          </div>

          {user.username && (
            <Group>
              <Row label={<CopyName username={user.username} />} hint="Foydalanuvchi nomi">
                <CopyButton text={`@${user.username}`} />
              </Row>
            </Group>
          )}

          {networks.length > 0 && (
            <Group title="ZeroTier">
              {networks.map((net) => {
                const mine = myZeroTierNetworks.find(
                  (my) => same(my.id, net.id) || same(my.name, net.name),
                );
                // Some clients only report the id; our own list may know the name.
                const named = [net, mine].find((n) => n?.name && n.name !== n.id);
                return (
                  <Row
                    key={net.id || net.ip}
                    label={net.ip || "IP kutilmoqda..."}
                    hint={
                      <span className={`st-status${mine ? " ok" : ""}`}>
                        {named?.name || net.id || "ZeroTier"},{" "}
                        {mine ? "bir xil tarmoq" : "boshqa tarmoq"}
                      </span>
                    }
                  >
                    {net.ip && <CopyButton text={net.ip} />}
                  </Row>
                );
              })}
            </Group>
          )}
        </div>
      </div>
    </FadeOut>
  );
}
