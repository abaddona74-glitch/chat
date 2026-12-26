import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

type PastedImage = { path: string; mimeType: string };

/** Android only: a web view passes no pictures from the clipboard or the keyboard to the page. */
interface ClipboardImagePlugin {
  /** `copiedAt` is 0 where Android doesn't tell it. */
  check(): Promise<{ available: boolean; copiedAt: number }>;
  read(): Promise<PastedImage>;
  addListener(name: "image", handler: (image: PastedImage) => void): Promise<PluginListenerHandle>;
  addListener(name: "failed", handler: () => void): Promise<PluginListenerHandle>;
}

export const ClipboardImage = registerPlugin<ClipboardImagePlugin>("ClipboardImage");

/** Apps installed before 2.3.81 have no such plugin. */
export const hasClipboardImages = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("ClipboardImage");

export async function toImageFile({ path, mimeType }: PastedImage): Promise<File> {
  const response = await fetch(Capacitor.convertFileSrc(path));
  if (!response.ok) throw new Error("The copied image is gone");
  const extension = mimeType.split("/")[1]?.split("+")[0] || "png";
  return new File([await response.blob()], `clipboard_${Date.now()}.${extension}`, { type: mimeType });
}
