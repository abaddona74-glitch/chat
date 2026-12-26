import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { ClipboardImage, hasClipboardImages, toImageFile } from "../platform/clipboardImage";

/** An older copy is hardly what the person came to send. */
const FRESH_MS = 5 * 60_000;
/** The copy that was already pasted or refused; it isn't offered again in another chat. */
let settledCopy = -1;

/** On the phone: pictures from the keyboard, and the offer to paste a copied one. */
export function useCopiedImage(fieldRef: RefObject<HTMLTextAreaElement>, onImage: (files: File[]) => void) {
  const [copiedAt, setCopiedAt] = useState<number | null>(null);
  const onImageRef = useRef(onImage);
  onImageRef.current = onImage;

  useEffect(() => {
    if (!hasClipboardImages) return;
    let gone = false;
    const look = async () => {
      const copy = await ClipboardImage.check().catch(() => null);
      if (gone) return;
      const isFresh = copy?.available && (!copy.copiedAt || Date.now() - copy.copiedAt < FRESH_MS);
      setCopiedAt(isFresh && copy.copiedAt !== settledCopy ? copy.copiedAt : null);
    };
    // Android shows the clipboard only to the window in front, a moment after it comes there.
    const lookSoon = () => window.setTimeout(look, 300);
    const add = (image: Parameters<typeof toImageFile>[0]) =>
      toImageFile(image).then((file) => onImageRef.current([file]), fail);
    const fail = () => void toast.error("Rasmni qo'yib bo'lmadi");

    const field = fieldRef.current;
    field?.addEventListener("focus", lookSoon);
    window.addEventListener("focus", lookSoon);
    document.addEventListener("visibilitychange", lookSoon);
    const listeners = [ClipboardImage.addListener("image", add), ClipboardImage.addListener("failed", fail)];
    lookSoon();
    return () => {
      gone = true;
      field?.removeEventListener("focus", lookSoon);
      window.removeEventListener("focus", lookSoon);
      document.removeEventListener("visibilitychange", lookSoon);
      listeners.forEach((listener) => void listener.then((handle) => handle.remove()));
    };
  }, [fieldRef]);

  const dismiss = useCallback(() => {
    setCopiedAt((copy) => {
      if (copy !== null) settledCopy = copy;
      return null;
    });
  }, []);

  const paste = useCallback(async () => {
    dismiss();
    try {
      onImageRef.current([await toImageFile(await ClipboardImage.read())]);
    } catch {
      toast.error("Rasmni qo'yib bo'lmadi");
    }
  }, [dismiss]);

  return { hasCopiedImage: copiedAt !== null, paste, dismiss };
}
