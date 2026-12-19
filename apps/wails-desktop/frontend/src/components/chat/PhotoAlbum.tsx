import { normalizeFileUrl } from "../../utils/formatters";
import { albumLines } from "../../utils/albums";
import type { ChatMessage, MessageRowActions } from "./MessageRow";

type PhotoAlbumProps = {
  photos: ChatMessage[];
  actions: MessageRowActions;
};

/** Photos sent together, as one block. Each one has its own menu. */
export function PhotoAlbum({ photos, actions }: PhotoAlbumProps) {
  return (
    <div className="album">
      {albumLines(photos).map((line) => (
        <div key={line[0].id} className={`album-line n${line.length}`}>
          {line.map((photo) => {
            const url = normalizeFileUrl(photo.fileUrl) ?? "";
            return (
              <button
                key={photo.id}
                id={`msg-${photo.id}`}
                type="button"
                className="album-photo"
                aria-label="Rasmni ochish"
                onClick={() => actions.openImage(url)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  actions.openMenu(photo, e.clientX, e.clientY);
                }}
              >
                <img src={url} alt="" loading="lazy" draggable={false} />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
