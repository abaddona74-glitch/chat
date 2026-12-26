import { Bookmark2, MessageText1, UserAdd } from "iconsax-react";

/** Fills the chat pane while no chat is open. */
export function NoChatOpen({ hasChats, onAddFriend }: { hasChats: boolean; onAddFriend: () => void }) {
  return (
    <div className="chat-placeholder no-chat-open">
      <MessageText1 size={44} variant="Linear" color="currentColor" />
      <strong>{hasChats ? "Suhbatni tanlang" : "Suhbatni boshlang"}</strong>
      <p>
        {hasChats
          ? "Yozishmani ochish uchun ro'yxatdan kimnidir tanlang."
          : "Do'stingizni ismi, username yoki email orqali topib, unga yozing."}
      </p>
      {!hasChats && (
        <button type="button" className="btn-primary" onClick={onAddFriend}>
          <UserAdd size={18} variant="Linear" color="currentColor" />
          Do'st qo'shish
        </button>
      )}
    </div>
  );
}

/** Shown in an open chat that has no messages. */
export function EmptyChat({ isSaved }: { isSaved: boolean }) {
  const Icon = isSaved ? Bookmark2 : MessageText1;
  return (
    <div className="chat-placeholder">
      <Icon size={36} variant="Linear" color="currentColor" />
      <strong>{isSaved ? "Bu yer faqat siz uchun" : "Hali xabar yo'q"}</strong>
      <p>
        {isSaved
          ? "Eslatma, havola va fayllarni shu yerga yuboring: ular barcha qurilmalaringizda ko'rinadi."
          : "Birinchi xabarni yozing."}
      </p>
    </div>
  );
}
