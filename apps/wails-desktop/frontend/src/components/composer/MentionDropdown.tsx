import { Dispatch, SetStateAction } from "react";
import { API_URL } from "../../lib/api";
import { PublicUser } from "../../types";

type MentionDropdownProps = {
  mentionCandidates: PublicUser[];
  mentionSelectedIdx: number;
  insertMention: (user: PublicUser) => void;
  setMentionSelectedIdx: Dispatch<SetStateAction<number>>;
};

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
          {u.avatarUrl ? (
            <img
              src={`${API_URL}${u.avatarUrl}`}
              alt=""
              className="mention-dropdown-avatar-img"
            />
          ) : (
            <div className="mention-dropdown-avatar">
              {u.displayName.charAt(0).toUpperCase()}
            </div>
          )}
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
