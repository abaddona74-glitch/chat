import type { FoundMessage } from "../../types";
import { avatarTint, getInitialLetter } from "../../utils/formatters";
import { chatListTime, plainText } from "../../utils/chatPreview";

type FoundMessagesProps = {
  results: FoundMessage[];
  query: string;
  isSearching: boolean;
  /** Names of the chats the messages are in. */
  nameOf: (chatId: string) => string | undefined;
  currentUserId: string;
  onOpen: (found: FoundMessage) => void;
};

/** How much of the text goes before the found words. */
const LEAD = 24;

/** The part of the text around the found words, with the words marked. */
function Excerpt({ text, query }: { text: string; query: string }) {
  const plain = plainText(text);
  const at = plain.toLowerCase().indexOf(query.trim().toLowerCase());
  if (at < 0) return <>{plain}</>;
  const start = at > LEAD ? at - LEAD : 0;
  const end = at + query.trim().length;
  return (
    <>
      {start > 0 && "…"}
      {plain.slice(start, at)}
      <mark>{plain.slice(at, end)}</mark>
      {plain.slice(end, end + 120)}
    </>
  );
}

/** Messages under the found chats in the sidebar. */
export function FoundMessages({ results, query, isSearching, nameOf, currentUserId, onOpen }: FoundMessagesProps) {
  return (
    <>
      <div className="found-heading">{isSearching && !results.length ? "Xabarlar qidirilmoqda..." : "Xabarlar"}</div>
      {results.map((found) => {
        const name = found.chatId === currentUserId ? "Saqlangan xabarlar" : (nameOf(found.chatId) ?? "Suhbat");
        const sender = found.senderId === currentUserId ? "Siz" : found.senderName?.split(" ")[0];
        return (
          <button key={found.id} type="button" className="user-item" onClick={() => onOpen(found)}>
            <div className="user-avatar" style={{ background: avatarTint(found.chatId) }}>
              {getInitialLetter(name)}
            </div>
            <div className="user-meta">
              <div className="user-name-row">
                <span className="user-display-name">{name}</span>
                <span className="user-item-side">
                  <time dateTime={found.createdAt}>{chatListTime(found.createdAt)}</time>
                </span>
              </div>
              <div className="user-preview-row">
                <small>
                  {sender && `${sender}: `}
                  <Excerpt text={found.text} query={query} />
                </small>
              </div>
            </div>
          </button>
        );
      })}
    </>
  );
}
