import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type HTMLAttributes } from "react";

const DURATION_MS = 150;

/** A picture of the element: a canvas or a video frame doesn't survive cloning by itself. */
function snapshot(node: HTMLElement) {
  const copy = node.cloneNode(true) as HTMLElement;
  const originals = node.querySelectorAll<HTMLElement>("*");
  const copies = copy.querySelectorAll<HTMLElement>("*");
  const scrolled: Array<[HTMLElement, number]> = [];
  originals.forEach((original, i) => {
    const twin = copies[i];
    if (original.scrollTop > 0) scrolled.push([twin, original.scrollTop]);
    if (original instanceof HTMLAudioElement || original instanceof HTMLIFrameElement) twin.remove();
    if (!(original instanceof HTMLCanvasElement || original instanceof HTMLVideoElement)) return;

    const still = document.createElement("canvas");
    const isVideo = original instanceof HTMLVideoElement;
    still.width = isVideo ? original.videoWidth : original.width;
    still.height = isVideo ? original.videoHeight : original.height;
    still.className = original.className;
    still.style.cssText = original.style.cssText;
    if (still.width && still.height) still.getContext("2d")?.drawImage(original, 0, 0);
    if (twin instanceof HTMLVideoElement) {
      // Otherwise the copy would start to load and play on its own.
      twin.autoplay = false;
      twin.removeAttribute("src");
      twin.load();
    }
    twin.replaceWith(still);
  });
  return { copy, scrolled };
}

/**
 * A div that fades away when it is taken off the page. React removes it at once, so nothing in it
 * can be pressed twice; what fades is a lifeless copy.
 */
export const FadeOut = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function FadeOut(props, ref) {
    const own = useRef<HTMLDivElement>(null);
    useImperativeHandle(ref, () => own.current as HTMLDivElement);

    useLayoutEffect(() => {
      const node = own.current;
      return () => {
        const parent = node?.parentElement;
        if (!node || !parent || node.getClientRects().length === 0) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const { copy, scrolled } = snapshot(node);
        copy.inert = true;
        copy.setAttribute("aria-hidden", "true");
        copy.setAttribute("data-leaving", "");
        // After React is done and before the next frame is drawn.
        queueMicrotask(() => {
          if (node.isConnected || !parent.isConnected) return;
          parent.append(copy);
          scrolled.forEach(([element, top]) => (element.scrollTop = top));
          const timing = { duration: DURATION_MS, easing: "ease-out", fill: "forwards" } as const;
          copy.animate([{ opacity: 1 }, { opacity: 0 }], timing);
          copy.firstElementChild?.animate([{ transform: "none" }, { transform: "scale(0.98)" }], timing);
          window.setTimeout(() => copy.remove(), DURATION_MS);
        });
      };
    }, []);

    return <div {...props} ref={own} />;
  },
);
