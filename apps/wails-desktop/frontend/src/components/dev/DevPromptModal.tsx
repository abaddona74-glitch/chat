import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Code,
  CloseCircle,
  Image as ImageIcon,
  DocumentUpload,
  Trash,
  Add,
  Send2,
  Refresh,
} from "iconsax-react";
import type { InspectedElement } from "./DevElementPicker";

export interface AttachedFile {
  name: string;
  size: number;
  type: string;
  dataUrl: string;
}

interface DevPromptModalProps {
  isOpen: boolean;
  selectedElements: InspectedElement[];
  onRemoveElement: (index: number) => void;
  onAddMoreElements: () => void;
  screenshot: string | null;
  onRetakeScreenshot: () => Promise<void>;
  onSetScreenshot: (url: string | null) => void;
  files: AttachedFile[];
  onAddFiles: (fileList: FileList | File[]) => void;
  onRemoveFile: (index: number) => void;
  onClose: () => void;
  onSubmit: (prompt: string) => Promise<void>;
  isSubmitting: boolean;
}

export const DevPromptModal: React.FC<DevPromptModalProps> = ({
  isOpen,
  selectedElements,
  onRemoveElement,
  onAddMoreElements,
  screenshot,
  onRetakeScreenshot,
  onSetScreenshot,
  files,
  onAddFiles,
  onRemoveFile,
  onClose,
  onSubmit,
  isSubmitting,
}) => {
  const [promptText, setPromptText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => textareaRef.current?.focus(), 150);
    }
  }, [isOpen]);

  // Handle Ctrl+V to paste images from clipboard
  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          const file = items[i].getAsFile();
          if (file) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === "string") {
                onSetScreenshot(reader.result);
              }
            };
            reader.readAsDataURL(file);
            break;
          }
        }
      }
    },
    [onSetScreenshot]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (!isSubmitting) {
        onSubmit(promptText);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddFiles(e.target.files);
      e.target.value = "";
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          onSetScreenshot(reader.result);
        }
      };
      reader.readAsDataURL(file);
      e.target.value = "";
    }
  };

  if (!isOpen) return null;

  return (
    <div className="dev-modal-overlay dev-ui" onPaste={handlePaste}>
      <div className="dev-modal-card">
        {/* ── Header ── */}
        <div className="dev-modal-header">
          <div className="dev-modal-title-row">
            <span className="dev-picker-badge">
              <Code size={14} variant="Linear" /> DEV BRIDGE
            </span>
            <h3 className="dev-modal-title">Inspector & AI Prompt Bridge</h3>
          </div>
          <button
            type="button"
            className="dev-element-chip-remove"
            onClick={onClose}
            title="Yopish (Esc)"
          >
            <CloseCircle size={22} variant="Linear" />
          </button>
        </div>

        {/* ── Body ── */}
        <div className="dev-modal-body">
          {/* Section 1: Selected Elements */}
          <div>
            <div className="dev-section-label">
              <span>🎯 Tanlangan UI elementlar ({selectedElements.length})</span>
              <button
                type="button"
                className="dev-btn"
                style={{ padding: "2px 8px", fontSize: "11px" }}
                onClick={onAddMoreElements}
              >
                <Add size={12} variant="Linear" /> Yana tanlash
              </button>
            </div>

            {selectedElements.length === 0 ? (
              <div style={{ fontSize: "12px", color: "#71717a", fontStyle: "italic" }}>
                Hech qanday element tanlanmagan. ("Yana tanlash" tugmasini bosing).
              </div>
            ) : (
              <div className="dev-chips-container">
                {selectedElements.map((el, idx) => (
                  <div key={idx} className="dev-element-chip">
                    <span className="dev-element-chip-index">#{idx + 1}</span>
                    <span className="dev-element-chip-tag">
                      &lt;{el.tagName.toLowerCase()}&gt;
                    </span>
                    <span className="dev-element-chip-selector" title={el.selector}>
                      {el.selector}
                    </span>
                    <button
                      type="button"
                      className="dev-element-chip-remove"
                      onClick={() => onRemoveElement(idx)}
                      title="O'chirish"
                    >
                      <Trash size={14} variant="Linear" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 2: Screenshot & File Attachment Row */}
          <div className="dev-attachments-row">
            {/* Screenshot Box */}
            <div className="dev-screenshot-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "11px", fontWeight: 600, color: "#a1a1aa" }}>
                  📸 EKRAN RASMI (SCREENSHOT)
                </span>
                {screenshot && (
                  <div style={{ display: "flex", gap: "6px" }}>
                    <button
                      type="button"
                      className="dev-element-chip-remove"
                      onClick={onRetakeScreenshot}
                      title="Qayta rasm olish"
                    >
                      <Refresh size={14} variant="Linear" />
                    </button>
                    <button
                      type="button"
                      className="dev-element-chip-remove"
                      onClick={() => onSetScreenshot(null)}
                      title="Rasmni o'chirish"
                    >
                      <Trash size={14} variant="Linear" />
                    </button>
                  </div>
                )}
              </div>

              {screenshot ? (
                <img
                  src={screenshot}
                  alt="Captured UI screenshot"
                  className="dev-screenshot-preview"
                />
              ) : (
                <div
                  className="dev-screenshot-empty"
                  onClick={() => imageInputRef.current?.click()}
                  title="Rasm yuklash yoki Ctrl+V bosing"
                >
                  <ImageIcon size={22} variant="Linear" />
                  <span>Rasm yuklash (yoki Ctrl+V)</span>
                </div>
              )}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={handleImageChange}
              />
            </div>

            {/* Files Dropzone */}
            <div
              className="dev-files-dropzone"
              onClick={() => fileInputRef.current?.click()}
              title="Fayl qo'shish uchun bosing"
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "11px", fontWeight: 600, color: "#a1a1aa" }}>
                  📎 FAYLLAR ({files.length})
                </span>
                <span style={{ fontSize: "11px", color: "#3b82f6" }}>+ Qo'shish</span>
              </div>

              {files.length === 0 ? (
                <div className="dev-screenshot-empty">
                  <DocumentUpload size={22} variant="Linear" />
                  <span>Fayllarni yuklash (log, txt, json)</span>
                </div>
              ) : (
                <div className="dev-files-list" onClick={(e) => e.stopPropagation()}>
                  {files.map((f, i) => (
                    <div key={i} className="dev-file-item">
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "160px" }}>
                        {f.name} ({(f.size / 1024).toFixed(1)}KB)
                      </span>
                      <button
                        type="button"
                        className="dev-element-chip-remove"
                        onClick={() => onRemoveFile(i)}
                      >
                        <Trash size={12} variant="Linear" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                style={{ display: "none" }}
                onChange={handleFileChange}
              />
            </div>
          </div>

          {/* Section 3: Prompt Textarea */}
          <div>
            <div className="dev-section-label">
              <span>💬 Prompt (Vazifa tavsifi)</span>
              <span style={{ fontSize: "11px", color: "#71717a" }}>
                Ctrl + Enter yuborish
              </span>
            </div>
            <textarea
              ref={textareaRef}
              className="dev-prompt-textarea"
              rows={3}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Tanlangan elementlar bo'yicha nima o'zgartirish, tuzatish yoki qo'shish kerakligini yozing..."
            />
          </div>
        </div>

        {/* ── Footer ── */}
        <div className="dev-modal-footer">
          <span className="dev-modal-footer-hint">
            Prompt va ma'lumotlar agentga yuboriladi va clipboardga nusxalanadi
          </span>

          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="button"
              className="dev-btn"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Bekor qilish
            </button>

            <button
              type="button"
              className="dev-btn dev-btn-primary"
              onClick={() => onSubmit(promptText)}
              disabled={isSubmitting || (!promptText.trim() && selectedElements.length === 0)}
              style={{ minWidth: "160px", justifyContent: "center" }}
            >
              {isSubmitting ? (
                "Yuborilmoqda..."
              ) : (
                <>
                  <Send2 size={16} variant="Linear" /> Agentga yuborish ↵
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
