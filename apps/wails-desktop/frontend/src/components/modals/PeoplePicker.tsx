import { PublicUser } from "../../types";
import { BotBadge } from "../chat/BotParts";
import { ChatAvatar } from "../chat/ChatAvatar";

type PeoplePickerProps = {
  users: PublicUser[];
  chosen: string[];
  onChange: (ids: string[]) => void;
  /** Shown when there is nobody to choose. */
  empty: string;
};

export const isNamed = (user: PublicUser, search: string) =>
  user.displayName.toLowerCase().includes(search) || Boolean(user.username?.toLowerCase().includes(search));

/** What was typed in a search field, the way isNamed() wants it. */
export const asSearch = (query: string) => query.trim().replace(/^@/, "").toLowerCase();

/** A list of people where several can be ticked. */
export function PeoplePicker({ users, chosen, onChange, empty }: PeoplePickerProps) {
  if (users.length === 0) return <p className="pick-empty">{empty}</p>;
  return (
    <div className="pick-list">
      {users.map((user) => (
        <label key={user.id} className="pick-row">
          <ChatAvatar id={user.id} name={user.displayName} url={user.avatarUrl} />
          <span className="pick-name">
            <span>
              {user.displayName}
              {user.isBot && <BotBadge />}
            </span>
            {user.username && <small>@{user.username}</small>}
          </span>
          <input
            type="checkbox"
            checked={chosen.includes(user.id)}
            onChange={(e) =>
              onChange(e.target.checked ? [...chosen, user.id] : chosen.filter((id) => id !== user.id))
            }
          />
        </label>
      ))}
    </div>
  );
}
