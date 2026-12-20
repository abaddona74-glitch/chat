import { RefObject, useEffect, useLayoutEffect, useRef } from "react";

/** Phones keep their own caret: it comes with the handle for dragging it. */
export const canGlideCaret = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/** What decides where the text of a field wraps. */
const COPIED = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "fontFeatureSettings",
  "fontKerning",
  "letterSpacing",
  "wordSpacing",
  "lineHeight",
  "textIndent",
  "tabSize",
  "wordBreak",
  "overflowWrap",
  "direction",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
] as const;

/** Caret that glides to its next place, as in VS Code. The field's own caret has to be hidden. */
export function SmoothCaret({
  fieldRef,
  text,
  blink,
}: {
  fieldRef: RefObject<HTMLTextAreaElement>;
  text: string;
  blink: boolean;
}) {
  const caretRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const placeRef = useRef(() => {});

  useEffect(() => {
    const field = fieldRef.current;
    const caret = caretRef.current;
    const copy = copyRef.current;
    if (!field || !caret || !copy) return;
    let last = "";

    const hide = () => {
      caret.style.display = "none";
      last = "";
    };

    const place = () => {
      const at = field.selectionEnd;
      if (document.activeElement !== field || field.selectionStart !== at) return hide();

      const style = getComputedStyle(field);
      for (const key of COPIED) copy.style[key] = style[key];
      copy.style.width = `${field.clientWidth}px`;
      // The invisible last character gives the end of the text a place too.
      copy.textContent = `${field.value}\u200b`;
      const range = document.createRange();
      range.setStart(copy.firstChild!, at);
      range.setEnd(copy.firstChild!, at + 1);
      const rects = range.getClientRects();
      const rect = rects[rects.length - 1];
      if (!rect) return hide();

      const from = copy.getBoundingClientRect();
      const top = rect.top - from.top - field.scrollTop;
      if (top + rect.height / 2 < 0 || top + rect.height / 2 > field.clientHeight) return hide();
      const x = field.offsetLeft + field.clientLeft + rect.left - from.left;
      const y = field.offsetTop + field.clientTop + top;
      const next = `translate(${x}px, ${y}px)`;
      if (next === last) return;

      caret.style.height = `${rect.height}px`;
      // It appears in its place and glides only from there on.
      caret.style.transition = last ? "" : "none";
      caret.style.transform = next;
      caret.style.display = "block";
      last = next;
      // A moving caret stays lit.
      for (const animation of caret.getAnimations()) {
        if (animation instanceof CSSAnimation) animation.currentTime = 0;
      }
    };
    placeRef.current = place;

    const resize = new ResizeObserver(place);
    resize.observe(field);
    document.addEventListener("selectionchange", place);
    field.addEventListener("select", place);
    field.addEventListener("focus", place);
    field.addEventListener("blur", hide);
    field.addEventListener("scroll", place);
    document.fonts.addEventListener("loadingdone", place);
    place();
    return () => {
      resize.disconnect();
      document.removeEventListener("selectionchange", place);
      field.removeEventListener("select", place);
      field.removeEventListener("focus", place);
      field.removeEventListener("blur", hide);
      field.removeEventListener("scroll", place);
      document.fonts.removeEventListener("loadingdone", place);
    };
  }, [fieldRef]);

  useLayoutEffect(() => placeRef.current(), [text]);

  return (
    <>
      <div ref={copyRef} className="caret-copy" aria-hidden="true" />
      <div ref={caretRef} className={`glide-caret${blink ? " blink" : ""}`} aria-hidden="true" />
    </>
  );
}
