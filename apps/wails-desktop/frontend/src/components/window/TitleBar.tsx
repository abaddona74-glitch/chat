import { useEffect, useState } from "react";
import { Add, Copy, MessageText1, Minus, Stop } from "iconsax-react";
import {
  WindowHide,
  WindowIsMaximised,
  WindowMinimise,
  WindowToggleMaximise,
} from "../../../wailsjs/runtime/runtime";

/** Title bar of the frameless desktop window. Dragging is handled by Wails (--wails-draggable). */
export function TitleBar() {
  const [maximised, setMaximised] = useState(false);
  const [focused, setFocused] = useState(() => document.hasFocus());

  useEffect(() => {
    const syncSize = () => void WindowIsMaximised().then(setMaximised);
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    syncSize();
    window.addEventListener("resize", syncSize);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("resize", syncSize);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return (
    <header
      className={`titlebar${focused ? "" : " inactive"}`}
      onDoubleClick={WindowToggleMaximise}
    >
      <span className="titlebar-logo">
        <MessageText1 size={12} variant="Bold" color="currentColor" />
      </span>
      <span className="titlebar-title">Chat Desktop</span>
      <div className="titlebar-controls" onDoubleClick={(e) => e.stopPropagation()}>
        <button type="button" tabIndex={-1} aria-label="Yig'ish" onClick={WindowMinimise}>
          <Minus size={16} variant="Linear" color="currentColor" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label={maximised ? "Asl o'lchamga qaytarish" : "Kattalashtirish"}
          onClick={WindowToggleMaximise}
        >
          {maximised ? (
            <Copy size={14} variant="Linear" color="currentColor" />
          ) : (
            <Stop size={14} variant="Linear" color="currentColor" />
          )}
        </button>
        {/* Same as the native close button had: the app keeps running in the tray. */}
        <button
          type="button"
          tabIndex={-1}
          className="titlebar-close"
          aria-label="Yopish"
          onClick={WindowHide}
        >
          <Add size={20} variant="Linear" color="currentColor" />
        </button>
      </div>
    </header>
  );
}
