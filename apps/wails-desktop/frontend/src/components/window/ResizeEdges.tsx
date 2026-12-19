import { useEffect, useState } from "react";
import { WindowIsMaximised } from "../../../wailsjs/runtime/runtime";

const EDGES = ["n", "e", "s", "w", "ne", "se", "sw", "nw"];

/**
 * Grab strips around the frameless window. Wails' own edge detection lets the press through to
 * whatever lies under it: a scrollbar or an embed on the edge then takes the mouse for itself.
 */
export function ResizeEdges() {
  const [maximised, setMaximised] = useState(false);

  useEffect(() => {
    const flags = (window as any).wails?.flags;
    if (flags) flags.borderThickness = 0;
    const sync = () => void WindowIsMaximised().then(setMaximised);
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  if (maximised) return null;
  return (
    <>
      {EDGES.map((edge) => (
        <div
          key={edge}
          className={`resize-edge ${edge}`}
          onMouseDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            (window as any).WailsInvoke?.(`resize:${edge}-resize`);
          }}
        />
      ))}
    </>
  );
}
