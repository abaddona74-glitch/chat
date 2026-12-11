import React, { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import html2canvas from "html2canvas";
import { api } from "../../lib/api";
import { DevElementPicker, type InspectedElement } from "./DevElementPicker";
import { DevPromptModal, type AttachedFile } from "./DevPromptModal";
import "./devBridge.css";

export const DevBridge: React.FC = () => {
  const [isPickerActive, setIsPickerActive] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedElements, setSelectedElements] = useState<InspectedElement[]>([]);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [files, setFiles] = useState<AttachedFile[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Capture Screenshot helper
  const captureScreenshot = useCallback(async (): Promise<string | null> => {
    try {
      const canvas = await html2canvas(document.body, {
        ignoreElements: (element) => element.classList.contains("dev-ui"),
        logging: false,
        useCORS: true,
      });
      return canvas.toDataURL("image/png");
    } catch (err) {
      console.warn("[DevBridge] html2canvas screenshot failed:", err);
      return null;
    }
  }, []);

  // Global shortcut listener: Ctrl + Shift + D or Alt + Shift + D
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const key = e.key ? e.key.toLowerCase() : "";
      // KeyD, or "d" in latin, or "в" in cyrillic/russian layout
      const isD = code === "KeyD" || key === "d" || key === "в";

      // Precise combinations:
      const isCtrlOrMetaShiftD = isD && (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey;
      const isAltShiftD = isD && e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey;

      if (isCtrlOrMetaShiftD || isAltShiftD) {
        e.preventDefault();
        e.stopPropagation();

        const isDevUnlocked =
          localStorage.getItem("dev_unlocked") === "true" ||
          import.meta.env.DEV;

        if (!isDevUnlocked) {
          toast(
            "Developer mode faollashmagan. Avval Sozlamalar (Settings) > 'I am developer' ni 3 marta bosing.",
            {
              icon: "🔒",
              duration: 4000,
            }
          );
          return;
        }

        // If prompt modal is currently open, close it cleanly
        if (isModalOpen) {
          setIsModalOpen(false);
          setIsPickerActive(false);
          return;
        }

        // Toggle Element Picker
        setIsPickerActive((prev) => {
          const next = !prev;
          if (next) {
            setIsModalOpen(false);
            toast.success(
              "🎯 Element Picker faol! Kerakli elementlarni bosing, yakunlash uchun Enter.",
              { duration: 3500 }
            );
          }
          return next;
        });
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleGlobalKeyDown, { capture: true });
  }, [isModalOpen]);

  // Toggle selection of an element
  const handleToggleSelect = useCallback((inspected: InspectedElement) => {
    setSelectedElements((prev) => {
      const existsIndex = prev.findIndex((item) => item.selector === inspected.selector);
      if (existsIndex >= 0) {
        // Remove
        const next = [...prev];
        next.splice(existsIndex, 1);
        return next;
      } else {
        // Add
        return [...prev, inspected];
      }
    });
  }, []);

  // Confirm picker selection & open prompt modal
  const handleConfirmPicker = useCallback(async () => {
    setIsPickerActive(false);

    // Auto capture screenshot of the UI
    const captured = await captureScreenshot();
    if (captured) {
      setScreenshot(captured);
    }

    setIsModalOpen(true);
  }, [captureScreenshot]);

  // Retake screenshot
  const handleRetakeScreenshot = useCallback(async () => {
    setIsModalOpen(false);
    // Short delay to let modal disappear from render tree
    await new Promise((r) => setTimeout(r, 120));
    const captured = await captureScreenshot();
    if (captured) setScreenshot(captured);
    setIsModalOpen(true);
  }, [captureScreenshot]);

  // File attachments handler
  const handleAddFiles = useCallback((fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    arr.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setFiles((prev) => [
            ...prev,
            {
              name: file.name,
              size: file.size,
              type: file.type,
              dataUrl: reader.result as string,
            },
          ]);
        }
      };
      reader.readAsDataURL(file);
    });
  }, []);

  // Submit Prompt & Elements to Server & Clipboard
  const handleSubmitPrompt = useCallback(
    async (prompt: string) => {
      setIsSubmitting(true);
      const payload = {
        prompt: prompt.trim(),
        elements: selectedElements.map(
          ({ selector, tagName, className, id, rect, text, html }) => ({
            selector,
            tagName,
            className,
            id,
            rect,
            text,
            html,
          })
        ),
        screenshot,
        files,
        timestamp: new Date().toISOString(),
        clientInfo: {
          url: window.location.href,
          userAgent: navigator.userAgent,
          screen: { width: window.innerWidth, height: window.innerHeight },
        },
      };

      // 1. Generate Markdown Report for Clipboard
      let mdReport = `# 🛠️ Developer Prompt & UI Inspector Request\n\n`;
      mdReport += `**Prompt:** ${payload.prompt || "(Vazifa ko'rsatilmadi)"}\n\n`;
      if (payload.elements.length > 0) {
        mdReport += `**Tanlangan elementlar (${payload.elements.length} ta):**\n`;
        payload.elements.forEach((el, i) => {
          mdReport += `- #${i + 1} \`<${el.tagName.toLowerCase()}>\` | selector: \`${el.selector}\` | matn: "${el.text.slice(0, 80)}"\n`;
        });
        mdReport += "\n";
      }
      if (screenshot) mdReport += `Screenshot: saqlandi (dev_screenshot.png)\n\n`;
      if (files.length > 0) {
        mdReport += `Fayllar: ${files.map((f) => f.name).join(", ")}\n`;
      }

      // Copy to OS Clipboard
      try {
        await navigator.clipboard.writeText(mdReport);
      } catch (err) {
        console.warn("[DevBridge] Clipboard write failed:", err);
      }

      // 2. Post to local watcher (http://127.0.0.1:4005)
      try {
        await fetch("http://127.0.0.1:4005/dev/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch {
        // Local watcher may not be listening right now, which is normal
      }

      // 3. Post to Wails Go bridge if available
      try {
        const win = window as any;
        if (win?.go?.main?.App?.SaveDevFeedbackLocally) {
          await win.go.main.App.SaveDevFeedbackLocally(JSON.stringify(payload));
        }
      } catch (err) {
        console.warn("[DevBridge] Go local save failed:", err);
      }

      // 4. Post to backend server
      try {
        await api.post("/dev/feedback", payload);
      } catch (err) {
        console.warn("[DevBridge] Failed to post feedback to backend:", err);
      } finally {
        toast.success(
          "So'rov agentga yuborildi va buferga nusxalandi! Chatga Ctrl+V qilishingiz ham mumkin.",
          { duration: 5000 }
        );
        setIsSubmitting(false);
        setIsModalOpen(false);
        setSelectedElements([]);
        setScreenshot(null);
        setFiles([]);
      }
    },
    [selectedElements, screenshot, files]
  );

  return (
    <>
      <DevElementPicker
        isActive={isPickerActive}
        selectedElements={selectedElements}
        onToggleSelect={handleToggleSelect}
        onClear={() => setSelectedElements([])}
        onConfirm={handleConfirmPicker}
        onCancel={() => setIsPickerActive(false)}
      />

      <DevPromptModal
        isOpen={isModalOpen}
        selectedElements={selectedElements}
        onRemoveElement={(idx) =>
          setSelectedElements((prev) => prev.filter((_, i) => i !== idx))
        }
        onAddMoreElements={() => {
          setIsModalOpen(false);
          setIsPickerActive(true);
        }}
        screenshot={screenshot}
        onRetakeScreenshot={handleRetakeScreenshot}
        onSetScreenshot={setScreenshot}
        files={files}
        onAddFiles={handleAddFiles}
        onRemoveFile={(idx) => setFiles((prev) => prev.filter((_, i) => i !== idx))}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSubmitPrompt}
        isSubmitting={isSubmitting}
      />
    </>
  );
};
