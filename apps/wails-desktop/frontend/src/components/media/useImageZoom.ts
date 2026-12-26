import { useEffect, useLayoutEffect, useRef } from "react";

type Point = { x: number; y: number };

const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 350;
const KEY_STEP = 1.5;
/** How far, or how fast, a photo is swiped before letting go closes it. */
const SWIPE_CLOSE_PX = 110;
const SWIPE_CLOSE_SPEED = 0.6;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Zoom and pan for a photo centred in a full-window stage: wheel, drag, pinch, double tap and
 * the + / - / 0 keys. A photo at its normal size is swiped up or down to close it. The transform is written straight to the image, so a gesture never
 * re-renders React.
 */
export function useImageZoom(url: string, onClose: () => void) {
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  /** The last press turned into a drag or a pinch, so its click must not close the viewer. */
  const draggedRef = useRef(false);
  const resetRef = useRef<() => void>(() => {});
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const stage = stageRef.current;
    const image = imageRef.current;
    if (!stage || !image) return;

    // Offset of the image's centre from the middle of the stage, and its scale.
    let scale = 1;
    let x = 0;
    let y = 0;
    const pointers = new Map<number, Point>();
    let pressed: Point = { x: 0, y: 0 };
    let lastTap: (Point & { time: number }) | null = null;
    /** A swipe to close: how far it has gone, its speed (px/ms) and the backdrop's own opacity. */
    let swipe: { y: number; speed: number; time: number; dim: number } | null = null;

    const apply = (smooth: boolean) => {
      if (scale === 1) {
        x = y = 0;
      } else {
        // Up to the edge of the photo and no further. The title bar covers the top of the stage.
        const spareX = Math.max(0, (image.offsetWidth * scale - stage.clientWidth) / 2);
        const spareY = (image.offsetHeight * scale - stage.clientHeight) / 2;
        const titlebar = parseFloat(getComputedStyle(stage).getPropertyValue("--titlebar-h")) || 0;
        x = clamp(x, -spareX, spareX);
        y = clamp(y, -Math.max(0, spareY), Math.max(0, spareY + titlebar));
      }
      image.classList.toggle("smooth", smooth);
      image.style.transform = scale === 1 ? "" : `translate(${x}px, ${y}px) scale(${scale})`;
      stage.classList.toggle("zoomed", scale > 1);
    };

    const showSwipe = () => {
      if (!swipe) return;
      const faded = Math.min(1, Math.abs(swipe.y) / stage.clientHeight);
      image.classList.remove("smooth");
      image.style.transform = `translate(0px, ${swipe.y}px)`;
      stage.style.backgroundColor = `rgba(0, 0, 0, ${swipe.dim * (1 - faded)})`;
    };

    /** Puts the photo and the backdrop back. */
    const dropSwipe = (smooth: boolean) => {
      if (!swipe) return;
      swipe = null;
      stage.classList.remove("swiping");
      stage.style.backgroundColor = "";
      apply(smooth);
    };

    /** Scales around `at` (client coordinates), which stays where it is on the screen. */
    const zoomTo = (next: number, at?: Point) => {
      // Large photos can be opened past their real size, small ones at least four times.
      const max = Math.max(4, (2 * image.naturalWidth) / (image.offsetWidth || 1));
      const target = clamp(next, 1, max);
      const anchorX = at ? at.x - stage.clientWidth / 2 : 0;
      const anchorY = at ? at.y - stage.clientHeight / 2 : 0;
      x = anchorX - ((anchorX - x) * target) / scale;
      y = anchorY - ((anchorY - y) * target) / scale;
      scale = target;
    };

    resetRef.current = () => {
      scale = 1;
      lastTap = null;
      pointers.clear();
      stage.classList.remove("dragging");
      dropSwipe(false);
      apply(false);
    };

    const onWheel = (e: WheelEvent) => {
      // Also keeps the web view from zooming the whole page on a touchpad pinch.
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 33 : 1);
      if (!delta) return;
      // A touchpad pinch arrives as small wheel steps with ctrlKey set.
      const notch = Math.abs(delta) >= 50;
      const speed = e.ctrlKey && !notch ? 0.01 : 0.002;
      zoomTo(scale * Math.exp(-clamp(delta, -200, 200) * speed), { x: e.clientX, y: e.clientY });
      apply(notch);
    };

    /** Middle of the fingers and the distance between them (0 for a single one). */
    const grip = () => {
      const [a, b = a] = [...pointers.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) };
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.isPrimary) {
        pointers.clear();
        dropSwipe(false);
        draggedRef.current = false;
      }
      if (e.button !== 0 || pointers.size === 2) return;
      // A finger of a pinch may well land on an arrow, but the mouse only presses it.
      if (e.pointerType === "mouse" && (e.target as Element).closest("button")) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) pressed = { x: e.clientX, y: e.clientY };
      else {
        draggedRef.current = true;
        dropSwipe(false);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      const slack = e.pointerType === "mouse" ? 4 : 10;
      if (!draggedRef.current) {
        if (Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < slack) return;
        // Start from here, so the photo does not jump by the slack.
        draggedRef.current = true;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const upright = Math.abs(e.clientY - pressed.y) > Math.abs(e.clientX - pressed.x);
        if (e.pointerType !== "mouse" && scale === 1 && upright) {
          const dim = Number(getComputedStyle(stage).backgroundColor.match(/[\d.]+(?=\))/)?.[0]);
          swipe = { y: 0, speed: 0, time: e.timeStamp, dim };
          stage.classList.add("swiping");
        }
        return;
      }
      if (swipe) {
        const step = e.clientY - pointers.get(e.pointerId)!.y;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        swipe.y += step;
        swipe.speed = step / Math.max(1, e.timeStamp - swipe.time);
        swipe.time = e.timeStamp;
        showSwipe();
        return;
      }
      const before = grip();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const after = grip();
      x += after.x - before.x;
      y += after.y - before.y;
      if (before.spread && after.spread) zoomTo((scale * after.spread) / before.spread, after);
      apply(false);
      stage.classList.toggle("dragging", scale > 1);
    };

    const onPointerEnd = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      if (!pointers.size) stage.classList.remove("dragging");
      if (swipe) {
        // A finger that rested before letting go was not flicking.
        const speed = e.timeStamp - swipe.time < 60 ? swipe.speed * Math.sign(swipe.y) : 0;
        const far = Math.abs(swipe.y) > SWIPE_CLOSE_PX && speed > -SWIPE_CLOSE_SPEED;
        // Closing leaves the photo where it is; it fades from there.
        if (e.type === "pointerup" && (far || speed > SWIPE_CLOSE_SPEED)) onCloseRef.current();
        else dropSwipe(true);
      }
      if (draggedRef.current || e.type === "pointercancel" || e.target !== image) {
        lastTap = null;
        return;
      }
      const tap = { x: e.clientX, y: e.clientY, time: e.timeStamp };
      const isDouble =
        lastTap !== null &&
        tap.time - lastTap.time < DOUBLE_TAP_MS &&
        Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 30;
      lastTap = isDouble ? null : tap;
      if (!isDouble) return;
      zoomTo(scale > 1 ? 1 : DOUBLE_TAP_SCALE, tap);
      apply(true);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "+" || e.key === "=") zoomTo(scale * KEY_STEP);
      else if (e.key === "-") zoomTo(scale / KEY_STEP);
      else if (e.key === "0") zoomTo(1);
      else return;
      e.preventDefault();
      e.stopPropagation();
      apply(true);
    };

    const refit = () => apply(false);

    stage.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", refit);
    image.addEventListener("load", refit);
    return () => {
      stage.removeEventListener("wheel", onWheel);
      stage.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", refit);
      image.removeEventListener("load", refit);
    };
  }, []);

  // Another photo starts at its normal size.
  useLayoutEffect(() => resetRef.current(), [url]);

  return { stageRef, imageRef, draggedRef };
}
