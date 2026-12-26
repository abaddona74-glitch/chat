import { useState } from "react";
import { avatarTint, getInitialLetter, hasUsableAvatar, normalizeFileUrl } from "../../utils/formatters";

type ChatAvatarProps = { id: string; name: string; url?: string | null; isGroup?: boolean };

/** Photo of a person or a group, or the first letter when there is none or it does not load. */
export function ChatAvatar({ id, name, url, isGroup }: ChatAvatarProps) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  if (url && hasUsableAvatar(url) && url !== brokenUrl) {
    return <img className="pick-avatar" src={normalizeFileUrl(url)} alt="" onError={() => setBrokenUrl(url)} />;
  }
  return (
    <span className={`pick-avatar${isGroup ? " group-avatar" : ""}`} style={{ background: avatarTint(id) }}>
      {getInitialLetter(name)}
    </span>
  );
}
