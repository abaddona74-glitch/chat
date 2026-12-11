import React, { useEffect, useState, useCallback, useRef } from "react";
import { Play, CloseCircle, RotateLeft, ScanBarcode } from "iconsax-react";

export interface InspectedElement {
  selector: string;
  tagName: string;
  className: string;
  id: string;
  rect: { x: number; y: number; width: number; height: number };
  text: string;
  html: string;
  domNode?: HTMLElement;
}

interface DevElementPickerProps {
  isActive: boolean;
  selectedElements: InspectedElement[];
  onToggleSelect: (el: InspectedElement) => void;
  onClear: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

function getCssSelector(el: HTMLElement): string {
  if (el.id) return `#${el.id}`;
  const parts: string[] = [];
  let curr: HTMLElement | null = el;

  while (curr && curr !== document.body && curr !== document.documentElement && parts.length < 4) {
    let part = curr.tagName.toLowerCase();
    if (curr.className && typeof curr.className === "string") {
      const classes = curr.className
        .split(/\s+/)
        .filter((c) => c && !c.startsWith("dev-") && !c.includes(":"))
        .slice(0, 2);
      if (classes.length > 0) {
        part += "." + classes.join(".");
      }
    }
    parts.unshift(part);
    curr = curr.parentElement;
  }
  return parts.join(" > ");
}

export const DevElementPicker: React.FC<DevElementPickerProps> = ({
  isActive,
  selectedElements,
  onToggleSelect,
  onClear,
  onConfirm,
  onCancel,
}) => {
  const [hoveredRect, setHoveredRect] = useState<DOMRect | null>(null);
  const [hoveredTag, setHoveredTag] = useState<string>("");
  const hoveredElementRef = useRef<HTMLElement | null>(null);

  // Global keydown (Enter to confirm, Escape to cancel)
  useEffect(() => {
    if (!isActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      } else if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        onConfirm();
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [isActive, onCancel, onConfirm]);

  // Global mousemove to track hovered element
  useEffect(() => {
    if (!isActive) {
      setHoveredRect(null);
      hoveredElementRef.current = null;
      return;
    }

    const handleMouseMove = (e: MouseEvent) => {
      const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (!target || target.closest(".dev-ui")) {
        setHoveredRect(null);
        hoveredElementRef.current = null;
        return;
      }

      hoveredElementRef.current = target;
      const rect = target.getBoundingClientRect();
      setHoveredRect(rect);

      const tag = target.tagName.toLowerCase();
      let classStr = "";
      if (target.className && typeof target.className === "string") {
        const cls = target.className.split(/\s+/).filter(Boolean).slice(0, 2);
        if (cls.length > 0) classStr = "." + cls.join(".");
      }
      setHoveredTag(`<${tag}${classStr}>`);
    };

    const handleClick = (e: MouseEvent) => {
      const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (!target || target.closest(".dev-ui")) return;

      e.preventDefault();
      e.stopPropagation();

      const rect = target.getBoundingClientRect();
      const inspected: InspectedElement = {
        selector: getCssSelector(target),
        tagName: target.tagName,
        className: typeof target.className === "string" ? target.className : "",
        id: target.id || "",
        rect: {
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        },
        text: (target.innerText || target.textContent || "").slice(0, 200).trim(),
        html: target.outerHTML ? target.outerHTML.slice(0, 600) : "",
        domNode: target,
      };

      onToggleSelect(inspected);
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("click", handleClick, { capture: true });

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("click", handleClick, { capture: true });
    };
  }, [isActive, onToggleSelect]);

  if (!isActive) return null;

  return (
    <div className="dev-ui">
      {/* ── Hover Highlight Box ── */}
      {hoveredRect && (
        <div
          className="dev-picker-hover-outline"
          style={{
            top: `${hoveredRect.top}px`,
            left: `${hoveredRect.left}px`,
            width: `${hoveredRect.width}px`,
            height: `${hoveredRect.height}px`,
          }}
        >
          <div className="dev-picker-hover-tag">
            <span>{hoveredTag}</span>
            <span className="size">
              {Math.round(hoveredRect.width)}×{Math.round(hoveredRect.height)}
            </span>
          </div>
        </div>
      )}

      {/* ── Selected Elements Highlight Boxes ── */}
      {selectedElements.map((el, idx) => {
        // Re-calculate rect from domNode if alive, or fallback to saved rect
        const rect = el.domNode ? el.domNode.getBoundingClientRect() : el.rect;
        return (
          <div
            key={idx}
            className="dev-picker-selected-outline"
            style={{
              top: `${rect.y !== undefined ? rect.y : (rect as any).top}px`,
              left: `${rect.x !== undefined ? rect.x : (rect as any).left}px`,
              width: `${rect.width}px`,
              height: `${rect.height}px`,
            }}
          >
            <div className="dev-picker-selected-badge">#{idx + 1}</div>
          </div>
        );
      })}

      {/* ── Floating Top Control Bar ── */}
      <div className="dev-picker-topbar dev-ui">
        <div className="dev-picker-topbar-info">
          <span className="dev-picker-badge">
            <ScanBarcode size={14} variant="Linear" /> ELEMENT PICKER
          </span>
          <span>Elementni bosing (Click)</span>
          <span className="dev-picker-counter">
            Tanlandi: {selectedElements.length}
          </span>
        </div>

        <div className="dev-picker-actions">
          {selectedElements.length > 0 && (
            <button
              type="button"
              className="dev-btn dev-btn-danger"
              onClick={onClear}
              title="Tanlovlarni tozalash"
            >
              <RotateLeft size={14} variant="Linear" /> Tozalash
            </button>
          )}

          <button
            type="button"
            className="dev-btn"
            onClick={onCancel}
            title="Bekor qilish (Esc)"
          >
            <CloseCircle size={14} variant="Linear" /> Bekor qilish <span className="dev-kbd">Esc</span>
          </button>

          <button
            type="button"
            className="dev-btn dev-btn-primary"
            onClick={onConfirm}
            title="Tasdiqlash & Prompt ochish (Enter)"
          >
            <Play size={14} variant="Linear" /> Davom etish <span className="dev-kbd">Enter ↵</span>
          </button>
        </div>
      </div>
    </div>
  );
};
