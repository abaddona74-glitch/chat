import { ArrowLeft2, ArrowRight2, CloseCircle, Copy } from "iconsax-react";
import { Dispatch, SetStateAction, useEffect } from "react";
import { copyImageToClipboard } from "../../utils/clipboard";
import { FadeOut } from "../window/FadeOut";

type ImageLightboxProps = {
  setLightboxUrl: Dispatch<SetStateAction<string | null>>;
  lightboxUrl: string;
  /** Photos to step through; ignored when the open one is not among them (an avatar, say). */
  gallery: string[];
};

export function ImageLightbox({ setLightboxUrl, lightboxUrl, gallery }: ImageLightboxProps) {
  const index = gallery.indexOf(lightboxUrl);
  const prev = index > 0 ? gallery[index - 1] : undefined;
  const next = index >= 0 ? gallery[index + 1] : undefined;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = { ArrowLeft: prev, ArrowRight: next, Escape: null }[e.key];
      if (target === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      setLightboxUrl(target);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [prev, next, setLightboxUrl]);

  const arrow = (side: "prev" | "next", url: string | undefined) =>
    url && (
      <button
        type="button"
        className={`lightbox-arrow ${side}`}
        onClick={(e) => {
          e.stopPropagation();
          setLightboxUrl(url);
        }}
        aria-label={side === "prev" ? "Oldingi rasm" : "Keyingi rasm"}
      >
        {side === "prev" ? (
          <ArrowLeft2 size={24} variant="Linear" color="currentColor" />
        ) : (
          <ArrowRight2 size={24} variant="Linear" color="currentColor" />
        )}
      </button>
    );

  return (
    <FadeOut className="lightbox-overlay" onClick={() => setLightboxUrl(null)}>
      <img
        src={lightboxUrl}
        alt="Ko'rish"
        className="lightbox-image"
        onClick={(e) => e.stopPropagation()}
      />
      {arrow("prev", prev)}
      {arrow("next", next)}
      <button
        className="lightbox-copy"
        onClick={(e) => {
          e.stopPropagation();
          copyImageToClipboard(lightboxUrl);
        }}
        title="Rasmni nusxalash"
        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}
      >
        <Copy size={18} variant="Linear" />
      </button>
      <button
        className="lightbox-close"
        onClick={() => setLightboxUrl(null)}
        title="Yopish"
        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}
      >
        <CloseCircle size={22} variant="Linear" />
      </button>
    </FadeOut>
  );
}
