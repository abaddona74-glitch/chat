import { EyeSlash, QuoteUp, Trash } from "iconsax-react";
import { Dispatch, SetStateAction } from "react";

type FormatToolbarProps = {
  showLinkPrompt: boolean;
  linkInputUrl: string;
  setLinkInputUrl: Dispatch<SetStateAction<string>>;
  applyLinkFormatting: (url: string) => void;
  setShowLinkPrompt: Dispatch<SetStateAction<boolean>>;
  setShowFormatDropdown: Dispatch<SetStateAction<boolean>>;
  applyFormatting: (type: "bold" | "strike" | "italic" | "mono" | "spoiler" | "underline" | "quote" | "clear") => void;
  showFormatDropdown: boolean;
};

export function FormatToolbar({
  showLinkPrompt,
  linkInputUrl,
  setLinkInputUrl,
  applyLinkFormatting,
  setShowLinkPrompt,
  setShowFormatDropdown,
  applyFormatting,
  showFormatDropdown,
}: FormatToolbarProps) {
  return (
    <div
      className="formatting-bubble-toolbar"
      onMouseDown={(e) => e.preventDefault()}
    >
      {showLinkPrompt ? (
        <div className="format-link-box">
          <input
            type="text"
            className="format-link-input"
            placeholder="https://..."
            value={linkInputUrl}
            autoFocus
            onChange={(e) => setLinkInputUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLinkFormatting(linkInputUrl);
              } else if (e.key === "Escape") {
                setShowLinkPrompt(false);
              }
            }}
          />
          <button
            type="button"
            className="format-link-btn"
            onClick={() => applyLinkFormatting(linkInputUrl)}
          >
            OK
          </button>
          <button
            type="button"
            className="format-btn"
            style={{ fontSize: 11 }}
            onClick={() => setShowLinkPrompt(false)}
          >
            ✕
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="format-btn"
            title="Havola qo'shish (Ctrl+K)"
            onClick={() => {
              setShowLinkPrompt(true);
              setShowFormatDropdown(false);
            }}
          >
            <span style={{ fontSize: 13 }}>🔗</span>
          </button>
          <button
            type="button"
            className="format-btn bold"
            title="Qalin / Bold (Ctrl+B)"
            onClick={() => applyFormatting("bold")}
          >
            B
          </button>
          <button
            type="button"
            className="format-btn italic"
            title="Qiya / Italic (Ctrl+I)"
            onClick={() => applyFormatting("italic")}
          >
            I
          </button>
          <div className="format-divider" />
          <div style={{ position: "relative" }}>
            <button
              type="button"
              className="format-btn"
              style={{ gap: 2, fontSize: 12, fontWeight: 500 }}
              title="Boshqa formatlar"
              onClick={() => setShowFormatDropdown((prev) => !prev)}
            >
              Text <span style={{ fontSize: 9 }}>▼</span>
            </button>
            {showFormatDropdown && (
              <div className="format-dropdown-menu">
                <button
                  type="button"
                  className="format-dropdown-item"
                  onClick={() => applyFormatting("strike")}
                >
                  <span style={{ textDecoration: "line-through" }}>
                    Chizilgan (Strike)
                  </span>
                  <small
                    style={{ marginLeft: "auto", opacity: 0.6 }}
                  >
                    Ctrl+Shift+X
                  </small>
                </button>
                <button
                  type="button"
                  className="format-dropdown-item"
                  onClick={() => applyFormatting("mono")}
                >
                  <code style={{ fontFamily: "monospace" }}>
                    Monospace
                  </code>
                  <small
                    style={{ marginLeft: "auto", opacity: 0.6 }}
                  >
                    Ctrl+Shift+M
                  </small>
                </button>
                <button
                  type="button"
                  className="format-dropdown-item"
                  onClick={() => applyFormatting("spoiler")}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <EyeSlash size={14} variant="Linear" /> Spoiler
                  </span>
                  <small
                    style={{ marginLeft: "auto", opacity: 0.6 }}
                  >
                    Ctrl+Shift+P
                  </small>
                </button>
                <button
                  type="button"
                  className="format-dropdown-item"
                  onClick={() => applyFormatting("underline")}
                >
                  <span style={{ textDecoration: "underline" }}>
                    Tagiga chizilgan
                  </span>
                  <small
                    style={{ marginLeft: "auto", opacity: 0.6 }}
                  >
                    Ctrl+U
                  </small>
                </button>
                <button
                  type="button"
                  className="format-dropdown-item"
                  onClick={() => applyFormatting("quote")}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <QuoteUp size={14} variant="Linear" /> Iqtibos (Quote)
                  </span>
                </button>
                <div
                  style={{
                    height: 1,
                    background: "rgba(255,255,255,0.1)",
                    margin: "2px 0",
                  }}
                />
                <button
                  type="button"
                  className="format-dropdown-item"
                  style={{ color: "var(--danger, #f44336)" }}
                  onClick={() => applyFormatting("clear")}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Trash size={14} variant="Linear" /> Tozalash
                  </span>
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
