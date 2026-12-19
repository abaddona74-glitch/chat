import { DirectInbox, Document, Gallery, Location, Musicnote, Paperclip2 } from "iconsax-react";
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { ChatMode } from "../../types";

type AttachMenuProps = {
  composerFileInputRef: RefObject<HTMLInputElement>;
  queueComposerFiles: (files: File[]) => void;
  chatMode: ChatMode;
  peerIsBot: boolean;
  isWails: boolean;
  handleStartP2PTransfer: () => Promise<void>;
  handleGetLocation: () => void;
};

const OPEN_DELAY_MS = 120;
/** Long enough to cross from the button to the menu. */
const CLOSE_DELAY_MS = 250;

/** Hovering shows the menu, a click goes straight to the file dialog. Touch and keys open the menu. */
export function AttachMenu({
  composerFileInputRef,
  queueComposerFiles,
  chatMode,
  isWails,
  peerIsBot,
  handleStartP2PTransfer,
  handleGetLocation,
}: AttachMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number>();
  const pressedWithMouse = useRef(false);

  const show = (next: boolean, delay = 0) => {
    window.clearTimeout(timerRef.current);
    if (delay) timerRef.current = window.setTimeout(() => setOpen(next), delay);
    else setOpen(next);
  };

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: globalThis.PointerEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const onHover = (next: boolean) => (e: PointerEvent) => {
    if (e.pointerType === "mouse") show(next, next ? OPEN_DELAY_MS : CLOSE_DELAY_MS);
  };

  const chooseFiles = (accept = "") => {
    const input = composerFileInputRef.current;
    if (!input) return;
    input.accept = accept;
    input.click();
  };

  const items = [
    { label: "Rasm yoki video", icon: Gallery, run: () => chooseFiles("image/*,video/*") },
    { label: "Fayl", icon: Document, run: () => chooseFiles() },
    { label: "Musiqa", icon: Musicnote, run: () => chooseFiles("audio/*") },
    { label: "Joylashuv", icon: Location, run: handleGetLocation },
  ];
  if (chatMode === "user" && isWails && !peerIsBot) {
    items.push({
      label: "To'g'ridan-to'g'ri (ZeroTier P2P)",
      icon: DirectInbox,
      run: () => void handleStartP2PTransfer(),
    });
  }

  return (
    <div
      ref={wrapperRef}
      className="attach-wrapper"
      onPointerEnter={onHover(true)}
      onPointerLeave={onHover(false)}
    >
      <button
        type="button"
        className="attach-btn"
        aria-label="Fayl biriktirish"
        aria-haspopup="menu"
        aria-expanded={open}
        onPointerDown={(e) => {
          pressedWithMouse.current = e.pointerType === "mouse";
        }}
        onClick={(e) => {
          // A click made with the keyboard has no pointer, so its detail is 0.
          if (pressedWithMouse.current && e.detail > 0) {
            show(false);
            chooseFiles();
          } else {
            show(!open);
          }
        }}
      >
        <Paperclip2 size="20" variant="Linear" />
      </button>
      <input
        ref={composerFileInputRef}
        type="file"
        multiple
        style={{ display: "none" }}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) {
            queueComposerFiles(files);
          }
          event.currentTarget.value = "";
        }}
      />
      {open && (
        <div className="attach-menu" role="menu">
          {items.map(({ label, icon: Icon, run }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              onClick={() => {
                show(false);
                run();
              }}
            >
              <Icon size={20} variant="Linear" color="currentColor" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
