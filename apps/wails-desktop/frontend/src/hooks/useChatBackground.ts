import { useEffect, useState } from "react";

/**
 * Chat fon rasmi: `--chat-bg-image` CSS o'zgaruvchisini boshqaradi va
 * tanlangan rasmni `chat_bg_image` kalitida saqlaydi.
 */
export function useChatBackground() {
  const [chatBackgroundImage, setChatBackgroundImage] = useState(
    () => localStorage.getItem("chat_bg_image") ?? "",
  );

  useEffect(() => {
    const root = document.documentElement;
    if (chatBackgroundImage) {
      const escaped = chatBackgroundImage.replace(/"/g, '\\"');
      root.style.setProperty("--chat-bg-image", `url("${escaped}")`);
      localStorage.setItem("chat_bg_image", chatBackgroundImage);
    } else {
      root.style.removeProperty("--chat-bg-image");
      localStorage.removeItem("chat_bg_image");
    }
  }, [chatBackgroundImage]);

  return { chatBackgroundImage, setChatBackgroundImage };
}
