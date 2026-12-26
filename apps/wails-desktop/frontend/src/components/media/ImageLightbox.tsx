import { App as CapacitorApp } from "@capacitor/app";
import { ArrowLeft2, ArrowRight2, CloseCircle, Copy } from "iconsax-react";
import { Dispatch, SetStateAction, useEffect } from "react";
import { isNativeMobileRuntime } from "../../platform/bridge";
import { copyImageToClipboard } from "../../utils/clipboard";
import { FadeOut } from "../window/FadeOut";
import { useImageZoom } from "./useImageZoom";

type ImageLightboxProps = {
  setLightboxUrl: Dispatch<SetStateAction<string | null>>;
  lightboxUrl: string;
  /** Photos to step through; ignored when the open one is not among them (an avatar, say). */
  gallery: string[];
};

export function ImageLightbox({ setLightboxUrl, lightboxUrl, gallery }: ImageLightboxProps) {
  const { stageRef, imageRef, draggedRef } = useImageZoom(lightboxUrl, () =>
    setLightboxUrl(null),
  );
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

  // Android's back button closes the photo, not the app.
  useEffect(() => {
    if (!isNativeMobileRuntime) return;
    const handle = CapacitorApp.addListener("backButton", () => setLightboxUrl(null));
    return () => void handle.then((h) => h.remove());
  }, [setLightboxUrl]);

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
    <FadeOut
      ref={stageRef}
      className="lightbox-overlay lightbox-photo"
      onClick={() => {
        if (!draggedRef.current) setLightboxUrl(null);
      }}
    >
      {/* FadeOut animates its first child, which would undo the zoom if that were the image. */}
      <div className="lightbox-frame">
        <img
          ref={imageRef}
          src={lightboxUrl}
          alt="Ko'rish"
          className="lightbox-image"
          draggable={false}
          onClick={(e) => e.stopPropagation()}
        />
      </div>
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
