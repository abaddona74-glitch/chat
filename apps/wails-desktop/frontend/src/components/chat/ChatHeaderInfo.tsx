import { Flash } from "iconsax-react";
import { PublicUser, AutoAnswerConfig, Group, ChatMode } from "../../types";
import { formatLastSeen } from "../../utils/formatters";
import { BotBadge, TelegramBadge } from "./BotParts";

type ChatHeaderInfoProps = {
  selectedUserId: string;
  currentUser: PublicUser;
  setRightOpen: (open: boolean) => void;
  rightOpen: boolean;
  chatMode: ChatMode;
  activeUser: PublicUser | null;
  autoAnswerConfig: AutoAnswerConfig;
  activeGroup: Group | null;
  /** The person on screen is being called and has not answered yet. */
  isCalling: boolean;
};

export function ChatHeaderInfo({
  selectedUserId,
  currentUser,
  setRightOpen,
  rightOpen,
  chatMode,
  activeUser,
  autoAnswerConfig,
  activeGroup,
  isCalling,
}: ChatHeaderInfoProps) {
  return (
    <div
      className="chat-header-info"
      onClick={() =>
        selectedUserId !== currentUser.id && setRightOpen(!rightOpen)
      }
      style={{ cursor: "pointer" }}
    >
      {chatMode === "user" ? (
        selectedUserId === currentUser.id ? (
          <>
            <strong>Saqlangan xabarlar</strong>
            <p>eslatmalar va saqlangan xabarlar</p>
          </>
        ) : (
          <>
            <strong style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span>{activeUser?.displayName ?? "Suhbatdoshni tanlang"}</span>
              {activeUser?.isBot && <BotBadge />}
              {activeUser?.isTelegram && <TelegramBadge />}
              {activeUser && autoAnswerConfig.selectedUserIds.includes(activeUser.id) && (
                <span
                  title="Bu do'stingiz avto-javobgichda kutilmoqda"
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    padding: "1px 6px",
                    borderRadius: 8,
                    background: autoAnswerConfig.enabled
                      ? "rgba(34, 197, 94, 0.2)"
                      : "rgba(255, 255, 255, 0.1)",
                    color: autoAnswerConfig.enabled
                      ? "#22c55e"
                      : "var(--text-muted)",
                    border: `1px solid ${autoAnswerConfig.enabled
                      ? "#22c55e"
                      : "rgba(255, 255, 255, 0.2)"
                      }`,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 3,
                  }}
                >
                  <Flash size={10} variant="Linear" /> Kutilmoqda
                </span>
              )}
            </strong>
            <p>
              {isCalling ? (
                <span role="status">Qo'ng'iroq qilinmoqda…</span>
              ) : activeUser?.isBot ? (
                activeUser.username && `@${activeUser.username}`
              ) : activeUser?.isTelegram ? (
                activeUser.telegramActive ? "Telegram orqali" : "Telegram'dan uzilgan"
              ) : activeUser?.isOnline ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "color-mix(in srgb, #22c55e 55%, var(--text))" }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#22c55e", display: "inline-block" }} />
                  onlayn{activeUser.statusText ? ` • ${activeUser.statusText}` : ""}
                </span>
              ) : activeUser ? (
                formatLastSeen(activeUser.lastSeenAt)
              ) : (
                ""
              )}
            </p>
          </>
        )
      ) : (
        <>
          <strong>{activeGroup?.name ?? "Guruhni tanlang"}</strong>
          <p>
            {activeGroup
              ? `${activeGroup._count?.members ?? activeGroup.members?.length ?? 0} a'zo`
              : ""}
          </p>
        </>
      )}
    </div>
  );
}
