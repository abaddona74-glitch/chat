import { useEffect, useRef, type ReactNode } from "react";

type PickerSheetProps = { label: string; className: string; onClose: () => void; children: ReactNode };

/** A small window over a dialog. What is chosen in it counts at once, so every way out keeps it. */
export function PickerSheet({ label, className, onClose, children }: PickerSheetProps) {
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    sheet.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => opener?.focus();
  }, []);

  return (
    <div className="picker-backdrop" onClick={onClose}>
      <div
        ref={sheet}
        className={`picker-sheet ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            // Only this window, not the one below it.
            e.preventDefault();
            onClose();
          } else if (e.key === "Tab") {
            const stops = [...e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled):not([tabindex='-1'])")];
            const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
            if (document.activeElement === edge) {
              e.preventDefault();
              (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
            }
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
