import { RefObject, useEffect } from "react";

const TEXT_FIELD =
  'textarea, [role="combobox"], iframe, [contenteditable="true"], input:not([type="range"], [type="checkbox"], [type="radio"], [type="file"], [type="button"])';
const POPUP = '[role="dialog"], [role="alertdialog"], [role="menu"]';

/**
 * Keeps the cursor in the composer, as Telegram does: a mouse click elsewhere gives it back, and
 * typing always lands in it. Other text fields, open windows and selected text are left alone.
 */
export function useKeepComposerFocus(textareaRef: RefObject<HTMLTextAreaElement>) {
  useEffect(() => {
    const canFocus = () => {
      const composer = textareaRef.current;
      const active = document.activeElement;
      if (!composer || active === composer || active?.closest(`${TEXT_FIELD}, ${POPUP}`)) {
        return false;
      }
      // Something on top of the composer (a window, a menu, the photo viewer) owns the keyboard.
      const box = composer.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return top === composer;
    };
    const focus = () => textareaRef.current?.focus({ preventScroll: true });

    const giveBack = () => {
      // Focusing would drop text selected in the chat, so it stays until the next click or key.
      if (window.getSelection()?.isCollapsed !== false && canFocus()) focus();
    };
    // After the click has been handled and what it opened or closed is on screen.
    const later = () => window.setTimeout(giveBack, 0);

    const onPointerUp = (e: PointerEvent) => {
      // On touch screens this would bring up the keyboard.
      if (e.pointerType === "mouse") later();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Escape") later();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.metaKey) return;
      const types = e.ctrlKey ? e.code === "KeyV" : e.key.length === 1;
      if (!types || (e.key === " " && document.activeElement?.closest("button, a, input"))) return;
      // The key goes on to the field that has just been focused.
      if (canFocus()) focus();
    };

    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("focus", later);
    return () => {
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("focus", later);
    };
  }, [textareaRef]);
}
