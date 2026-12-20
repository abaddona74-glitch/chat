import { useEffect, useRef, useState } from "react";

/** How long the date stays after the last movement. */
const LINGER_MS = 900;
const TOP = 8;

/** The day being read, over the top of the chat while it is scrolled. Goes first inside the scrolling box. */
export function FloatingDate() {
  const ref = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState("");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const anchor = ref.current;
    const box = anchor?.parentElement;
    if (!anchor || !box) return;
    let lastTop = box.scrollTop;
    let lastInput = 0;
    let shown = false;
    let frame = 0;
    let timer = 0;

    const hide = () => {
      shown = false;
      setVisible(false);
    };
    const update = () => {
      frame = 0;
      const edge = box.getBoundingClientRect().top + TOP;
      let current: string | null = null;
      let next = Infinity;
      for (const day of box.querySelectorAll(".day-separator")) {
        const { top } = day.getBoundingClientRect();
        if (top > edge) {
          next = top - edge;
          break;
        }
        current = day.textContent;
      }
      // Above the first day there is nothing to name.
      if (current === null) return hide();
      setLabel(current);
      shown = true;
      setVisible(true);
      // The next day pushes this one out.
      const pill = anchor.firstElementChild as HTMLElement;
      pill.style.translate = `-50% ${Math.min(0, next - pill.offsetHeight)}px`;
    };

    const onInput = () => (lastInput = Date.now());
    const onScroll = () => {
      const up = box.scrollTop < lastTop;
      lastTop = box.scrollTop;
      // The chat scrolls down by itself when a message comes; that is nobody looking for a date.
      if (!up && !shown && Date.now() - lastInput > 600) return;
      frame ||= requestAnimationFrame(update);
      window.clearTimeout(timer);
      timer = window.setTimeout(hide, LINGER_MS);
    };

    box.addEventListener("scroll", onScroll, { passive: true });
    box.addEventListener("wheel", onInput, { passive: true });
    box.addEventListener("touchmove", onInput, { passive: true });
    return () => {
      box.removeEventListener("scroll", onScroll);
      box.removeEventListener("wheel", onInput);
      box.removeEventListener("touchmove", onInput);
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, []);

  return (
    // The days themselves are in the chat for those who don't see this.
    <div ref={ref} className={`floating-date${visible ? " visible" : ""}`} aria-hidden="true">
      <span>{label}</span>
    </div>
  );
}
