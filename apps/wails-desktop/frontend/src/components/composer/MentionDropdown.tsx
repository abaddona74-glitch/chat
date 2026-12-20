import { Dispatch, SetStateAction, useState } from "react";
import { PublicUser } from "../../types";
import { avatarTint, getInitialLetter, hasUsableAvatar, normalizeFileUrl } from "../../utils/formatters";

type MentionDropdownProps = {
  mentionCandidates: PublicUser[];
  mentionSelectedIdx: number;
  insertMention: (user: PublicUser) => void;
  setMentionSelectedIdx: Dispatch<SetStateAction<number>>;
};

/** The photo, or the first letter in the person's own colour when there is none or it can't be loaded. */
function MentionAvatar({ user }: { user: PublicUser }) {
  const [broken, setBroken] = useState(false);
  if (hasUsableAvatar(user.avatarUrl) && !broken) {
    return (
      <img
        src={normalizeFileUrl(user.avatarUrl)}
        alt=""
        className="mention-dropdown-avatar-img"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <div className="mention-dropdown-avatar" style={{ background: avatarTint(user.id) }}>
      {getInitialLetter(user.displayName)}
    </div>
  );
}

export function MentionDropdown({
  mentionCandidates,
  mentionSelectedIdx,
  insertMention,
  setMentionSelectedIdx,
}: MentionDropdownProps) {
  return (
    <div className="mention-dropdown">
      {mentionCandidates.map((u, idx) => (
        <div
          key={u.id}
          className={`mention-dropdown-item${idx === mentionSelectedIdx ? " selected" : ""}`}
          onMouseDown={(e) => {
            e.preventDefault();
            insertMention(u);
          }}
          onMouseEnter={() => setMentionSelectedIdx(idx)}
        >
          <MentionAvatar user={u} />
          <div className="mention-dropdown-info">
            <span className="mention-dropdown-name">
              {u.displayName}
            </span>
            {u.username && (
              <small className="mention-dropdown-username">
                @{u.username}
              </small>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
