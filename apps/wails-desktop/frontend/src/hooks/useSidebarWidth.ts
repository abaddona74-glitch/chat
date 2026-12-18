import { useState, useRef, useCallback } from "react";

/** Resizable width of the chat list. */
export function useSidebarWidth() {
  // ── RESIZABLE SIDEBAR ──
  const [sidebarWidth, setSidebarWidth] = useState<number>(() =>
    parseInt(localStorage.getItem("sidebar_width") ?? "340", 10),
  );
  const sidebarDragging = useRef(false);

  // ── Sidebar resize handler ──
  const handleSidebarMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      sidebarDragging.current = true;
      const startX = e.clientX;
      const startW = sidebarWidth;
      let lastW = startW;
      const onMove = (ev: MouseEvent) => {
        if (!sidebarDragging.current) return;
        lastW = Math.max(200, Math.min(600, startW + (ev.clientX - startX)));
        setSidebarWidth(lastW);
      };
      const onUp = () => {
        sidebarDragging.current = false;
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        localStorage.setItem("sidebar_width", String(lastW));
      };
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    },
    [sidebarWidth],
  );

  return {
    sidebarWidth,
    handleSidebarMouseDown,
  };
}
