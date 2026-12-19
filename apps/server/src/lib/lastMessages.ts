/** Columns the chat list needs to show the last message of a chat. */
export const lastMessageSelect = {
  id: true,
  senderId: true,
  type: true,
  text: true,
  fileName: true,
  fileMime: true,
  createdAt: true
} as const;

const PREVIEW_LENGTH = 200;

/** The list shows one line, so long texts are not sent in full. */
export function trimPreview<T extends { text: string | null }>(message: T): T {
  return message.text && message.text.length > PREVIEW_LENGTH
    ? { ...message, text: message.text.slice(0, PREVIEW_LENGTH) }
    : message;
}
