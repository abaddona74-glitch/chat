import { useState } from "react";
import type { CSSProperties } from "react";
import { PlayIcon, formatClock } from "./MediaControls";
import { openMediaViewer } from "./mediaViewerStore";

/** Remembered so a re-rendered chat reserves the right space straight away. */
const knownRatios = new Map<string, number>();

/** Video in a chat: a still in the video's own proportions that opens the viewer. */
export function VideoMessagePlayer({
  src,
  fileName,
  poster,
  caption,
  durationSec,
}: {
  src: string;
  fileName?: string | null;
  poster?: string;
  caption?: string;
  durationSec?: number | null;
}) {
  const [ratio, setRatio] = useState(knownRatios.get(src));
  const [duration, setDuration] = useState(durationSec ?? 0);

  return (
    <button
      type="button"
      className="video-thumb"
      aria-label={`Ijro etish: ${fileName ?? "video"}`}
      // Very wide or tall clips are cropped here; the viewer shows them whole.
      style={{ "--ratio": Math.max(0.5, Math.min(2.2, ratio ?? 16 / 9)) } as CSSProperties}
      onClick={() =>
        openMediaViewer({ kind: "video", src, fileName, title: fileName, caption, poster, ratio })
      }
    >
      <video
        src={`${src}#t=0.1`}
        poster={poster}
        muted
        playsInline
        preload="metadata"
        tabIndex={-1}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth && v.videoHeight) {
            knownRatios.set(src, v.videoWidth / v.videoHeight);
            setRatio(v.videoWidth / v.videoHeight);
          }
          if (Number.isFinite(v.duration)) setDuration(v.duration);
        }}
      />
      <span className="mp-play-circle">
        <PlayIcon playing={false} size={24} />
      </span>
      {duration > 0 && <span className="video-thumb-time">{formatClock(duration)}</span>}
    </button>
  );
}
