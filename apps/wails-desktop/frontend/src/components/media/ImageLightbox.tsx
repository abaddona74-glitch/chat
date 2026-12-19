import { Copy, CloseCircle } from "iconsax-react";
import { Dispatch, SetStateAction } from "react";
import { copyImageToClipboard } from "../../utils/clipboard";

type ImageLightboxProps = {
  setLightboxUrl: Dispatch<SetStateAction<string | null>>;
  lightboxUrl: string;
};

export function ImageLightbox({
  setLightboxUrl,
  lightboxUrl,
}: ImageLightboxProps) {
  return (
    <div className="lightbox-overlay" onClick={() => setLightboxUrl(null)}>
      <img
        src={lightboxUrl}
        alt="Ko'rish"
        className="lightbox-image"
        onClick={(e) => e.stopPropagation()}
      />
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
    </div>
  );
}
