import { copyText } from "../utils/clipboard";

/** A username that is copied with one click. */
export function CopyName({ username, className = "" }: { username: string; className?: string }) {
  const name = `@${username}`;
  return (
    <button
      type="button"
      className={`copy-name ${className}`}
      title="Nusxalash"
      aria-label={`${name} nusxalash`}
      onClick={() => void copyText(name)}
    >
      {name}
    </button>
  );
}
