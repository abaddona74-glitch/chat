import { useEffect, useRef, type ReactNode } from "react";
import { FadeOut } from "./FadeOut";

type DialogProps = {
  /** Read aloud when the window opens; usually the same words as its heading. */
  label: string;
  onClose: () => void;
  className: string;
  style?: React.CSSProperties;
  children: ReactNode;
};

/** A window over the app. Escape and a click beside it close it. */
export function Dialog({ label, onClose, className, style, children }: DialogProps) {
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) close.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <FadeOut className="dialog-overlay" onClick={onClose}>
      <div
        className={className}
        style={style}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </FadeOut>
  );
}
