import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown2, Monitor, TickCircle } from "iconsax-react";
import { SCREEN_RATES, ScreenRate } from "../../lib/screenShare";
import { FadeOut } from "../window/FadeOut";

const MENU_WIDTH = 220;
const MENU_HEIGHT = 262;
const GAP = 8;

interface Props {
  rate: ScreenRate;
  onChange: (rate: ScreenRate) => void;
  className: string;
  /** While sharing: reads the frame rate really being sent. */
  readFps?: () => Promise<number | null>;
}

export function ScreenRatePicker({ rate, onChange, className, readFps }: Props) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [fps, setFps] = useState<number | null>(null);
  const readFpsRef = useRef(readFps);
  readFpsRef.current = readFps;
  const isLive = Boolean(readFps);

  useEffect(() => {
    if (!isLive) return;
    const timer = window.setInterval(() => {
      void readFpsRef.current?.().then(setFps, () => setFps(null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isLive]);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close();
      buttonRef.current?.focus();
    };
    window.addEventListener("resize", close);
    document.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [pos]);

  const toggle = () => {
    if (pos) return setPos(null);
    const r = buttonRef.current!.getBoundingClientRect();
    const below = r.bottom + GAP;
    const top = below + MENU_HEIGHT > window.innerHeight ? r.top - GAP - MENU_HEIGHT : below;
    const left = Math.min(r.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - GAP);
    setPos({ left: Math.max(GAP, left), top: Math.max(GAP, top) });
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        onClick={toggle}
        title="Ekran necha Hz da yuborilsin"
        aria-haspopup="menu"
        aria-expanded={pos !== null}
      >
        <Monitor size="13" variant="Linear" color="currentColor" />
        {rate} Hz
        {isLive && fps !== null && <span className="sr-live">hozir {Math.round(fps)}</span>}
        <ArrowDown2 size="10" variant="Linear" color="currentColor" />
      </button>
      {pos &&
        createPortal(
          <FadeOut className="sr-backdrop" onPointerDown={() => setPos(null)}>
            <div
              className="sr-menu"
              role="menu"
              style={{ ...pos, width: MENU_WIDTH }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="sr-title">Ekran ulashish tezligi</div>
              {SCREEN_RATES.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="menuitemradio"
                  aria-checked={r === rate}
                  className={`sr-item${r === rate ? " on" : ""}`}
                  onClick={() => {
                    onChange(r);
                    setPos(null);
                  }}
                >
                  {r} Hz
                  {r === rate && <TickCircle size="16" variant="Linear" color="currentColor" />}
                </button>
              ))}
              <div className="sr-note">Bu eng yuqori chegara. Kompyuter yoki internet yetmasa, kamroq ketadi.</div>
            </div>
          </FadeOut>,
          document.querySelector(".layout") ?? document.body,
        )}
    </>
  );
}
