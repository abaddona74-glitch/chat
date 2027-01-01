import type { GroupMessage, Message } from "../types";
import { isImageFile, isSticker } from "./messageUtils";

type AnyMessage = Message | GroupMessage;

const MAX_PHOTOS = 10;
/** Photos of one album are sent back to back, after all of them have been uploaded. */
const MAX_GAP_MS = 3000;

const isPhoto = (m: AnyMessage) => m.type === "FILE" && !m.isPending && !m.viaBot && isImageFile(m) && !isSticker(m);

/** Splits the chat into rows: an album of photos sent together, or a single message. */
export function groupAlbums<M extends AnyMessage>(messages: M[]): M[][] {
  const rows: M[][] = [];
  for (const message of messages) {
    const row = rows[rows.length - 1];
    const prev = row?.[row.length - 1];
    if (
      prev &&
      row.length < MAX_PHOTOS &&
      isPhoto(prev) &&
      isPhoto(message) &&
      // The text of an album comes with its last photo.
      !prev.text &&
      prev.senderId === message.senderId &&
      (prev.replyToId ?? null) === (message.replyToId ?? null) &&
      new Date(message.createdAt).getTime() - new Date(prev.createdAt).getTime() <= MAX_GAP_MS &&
      new Date(message.createdAt).toDateString() === new Date(prev.createdAt).toDateString()
    ) {
      row.push(message);
    } else {
      rows.push([message]);
    }
  }
  return rows;
}

const LAYOUTS: Record<number, number[]> = {
  2: [2],
  3: [1, 2],
  4: [2, 2],
  5: [2, 3],
  6: [3, 3],
  7: [2, 2, 3],
  8: [2, 3, 3],
  9: [3, 3, 3],
  10: [3, 4, 3],
};

/** Photos of an album arranged in lines of one to four. */
export function albumLines<T>(photos: T[]): T[][] {
  let from = 0;
  return (LAYOUTS[photos.length] ?? [photos.length]).map((count) =>
    photos.slice(from, (from += count)),
  );
}
