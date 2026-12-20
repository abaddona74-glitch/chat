import toast from "react-hot-toast";

export const copyText = (text: string) =>
  navigator.clipboard.writeText(text).then(
    () => toast.success(`${text} nusxalandi!`),
    () => toast.error("Nusxalab bo'lmadi"),
  );

export const copyImageToClipboard = async (url: string) => {
  try {
    const res = await fetch(url);
    const blob = await res.blob();

    let pngBlob: Blob = blob;
    if (blob.type !== "image/png") {
      const img = new Image();
      img.crossOrigin = "anonymous";
      const loadPromise = new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = reject;
      });
      img.src = URL.createObjectURL(blob);
      await loadPromise;

      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0);
      URL.revokeObjectURL(img.src);

      pngBlob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b || blob), "image/png")
      );
    }

    if (window.ClipboardItem) {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": pngBlob }),
      ]);
      toast.success("Rasm nusxalandi", { icon: "📋" });
      return;
    }
    throw new Error("ClipboardItem not supported");
  } catch {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Rasm havolasi nusxalandi", { icon: "📋" });
    } catch {
      toast.error("Nusxalash amalga oshmadi");
    }
  }
};
