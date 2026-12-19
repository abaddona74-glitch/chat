import { DocumentText, Location, Microphone2, MusicCircle, VideoPlay } from "iconsax-react";
import type { InlineItem, InlineState } from "../../hooks/useInlineBot";
import { getInitialLetter, normalizeFileUrl } from "../../utils/formatters";

const ICONS = {
  document: DocumentText,
  location: Location,
  voice: Microphone2,
  audio: MusicCircle,
  video: VideoPlay,
};

type InlineResultsProps = {
  inline: InlineState;
  selectedIdx: number;
  onSelect: (idx: number) => void;
  onPick: (item: InlineItem) => void;
  onEnd: () => void;
};

/** What an inline bot offers, above the composer. Pictures alone make a grid. */
export function InlineResults({ inline, selectedIdx, onSelect, onPick, onEnd }: InlineResultsProps) {
  const { bot, status, items } = inline;
  const grid = items.length > 0 && items.every((item) => item.imageUrl && item.kind !== "article");
  const note =
    status === "loading"
      ? "Qidirilmoqda..."
      : status === "silent"
        ? "Bot javob bermadi"
        : items.length === 0
          ? "Hech narsa topilmadi"
          : null;

  return (
    <div className="mention-dropdown inline-results" aria-busy={status === "loading"}>
      <div className="inline-results-head" role="status">
        <strong>@{bot}</strong>
        <span>{note}</span>
      </div>
      <div
        className={`inline-results-list${grid ? " grid" : ""}`}
        role="listbox"
        aria-label={`@${bot} natijalari`}
        onScroll={(e) => {
          const { scrollHeight, scrollTop, clientHeight } = e.currentTarget;
          if (scrollHeight - scrollTop - clientHeight < 120) onEnd();
        }}
      >
        {items.map((item, idx) => {
          const Icon = ICONS[item.kind as keyof typeof ICONS];
          const image = normalizeFileUrl(item.imageUrl);
          return (
            <div
              key={`${item.answerId}:${item.id}`}
              role="option"
              aria-selected={idx === selectedIdx}
              aria-label={item.title ?? "Rasm"}
              ref={(el) => {
                if (idx === selectedIdx) el?.scrollIntoView({ block: "nearest" });
              }}
              className={`mention-dropdown-item inline-result${idx === selectedIdx ? " selected" : ""}`}
              // The cursor stays in the composer.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(item)}
              onMouseMove={() => idx !== selectedIdx && onSelect(idx)}
            >
              <span className="inline-result-image">
                {image ? (
                  <img src={image} alt="" loading="lazy" />
                ) : Icon ? (
                  <Icon size={20} variant="Linear" color="currentColor" />
                ) : (
                  getInitialLetter(item.title ?? "?")
                )}
              </span>
              {!grid && (
                <span className="inline-result-text">
                  <strong>{item.title}</strong>
                  {item.description && <span>{item.description}</span>}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
