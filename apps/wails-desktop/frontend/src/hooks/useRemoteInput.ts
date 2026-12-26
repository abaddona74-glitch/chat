import { RefObject, useEffect } from "react";
import { RemoteInput, pointOnPicture, queueInput } from "../lib/remoteControl";

/** While on, everything done with the mouse on the picture and with the keyboard goes to the other computer. */
export function useRemoteInput(
  videoRef: RefObject<HTMLVideoElement>,
  on: boolean,
  send: (events: RemoteInput[]) => void,
) {
  useEffect(() => {
    const video = videoRef.current;
    if (!on || !video) return;

    let queue: RemoteInput[] = [];
    let frame = 0;
    const held = new Set<number>();

    const flush = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      if (queue.length === 0) return;
      send(queue);
      queue = [];
    };
    const add = (event: RemoteInput, now: boolean) => {
      queueInput(queue, event);
      if (now) flush();
      else if (!frame) frame = requestAnimationFrame(flush);
    };
    const at = (e: MouseEvent) =>
      pointOnPicture(e.clientX, e.clientY, video.getBoundingClientRect(), video.videoWidth, video.videoHeight);

    const onMove = (e: MouseEvent) => {
      const point = at(e);
      // A drag goes on past the edge of the picture; otherwise the buttons around it are ours.
      if (!point || (held.size === 0 && (e.target !== video || !point.inside))) return;
      add({ t: "move", x: point.x, y: point.y }, false);
    };
    const onDown = (e: MouseEvent) => {
      if (e.target !== video) return;
      e.preventDefault();
      const point = at(e);
      if (!point?.inside) return;
      held.add(e.button);
      add({ t: "button", b: e.button, d: true, x: point.x, y: point.y }, true);
    };
    const onUp = (e: MouseEvent) => {
      if (!held.delete(e.button)) return;
      e.preventDefault(); // the side buttons would go back a page
      const point = at(e);
      if (point) add({ t: "button", b: e.button, d: false, x: point.x, y: point.y }, true);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.target !== video) return;
      e.preventDefault();
      const point = at(e);
      if (!point?.inside) return;
      // Chromium counts these in the units of Windows, 120 a notch; sideways it counts the other way.
      const { wheelDeltaX = 0, wheelDeltaY = 0 } = e as WheelEvent & { wheelDeltaX?: number; wheelDeltaY?: number };
      add({ t: "wheel", wx: -wheelDeltaX, wy: wheelDeltaY, x: point.x, y: point.y }, false);
    };
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code) add({ t: "key", c: e.code, d: e.type === "keydown" }, true);
    };
    const onMenu = (e: Event) => {
      if (e.target === video) e.preventDefault();
    };
    // Releases that happen in another window are not seen here.
    const letGo = () => {
      held.clear();
      add({ t: "release" }, true);
    };

    (document.activeElement as HTMLElement | null)?.blur?.();
    window.addEventListener("mousemove", onMove, true);
    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("mouseup", onUp, true);
    window.addEventListener("wheel", onWheel, { capture: true, passive: false });
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("contextmenu", onMenu, true);
    window.addEventListener("blur", letGo);
    return () => {
      window.removeEventListener("mousemove", onMove, true);
      window.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("mouseup", onUp, true);
      window.removeEventListener("wheel", onWheel, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("contextmenu", onMenu, true);
      window.removeEventListener("blur", letGo);
      letGo();
    };
  }, [on, send]);
}
