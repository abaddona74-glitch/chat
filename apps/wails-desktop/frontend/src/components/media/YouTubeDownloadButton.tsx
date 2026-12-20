import { FolderOpen, ReceiveSquare } from "iconsax-react";
import { ShowInExplorer } from "../../platform/bridge";
import { downloadYouTube, useYouTubeDownload } from "../../lib/youtubeDownloads";
import { ProgressRing } from "./ProgressRing";

export function YouTubeDownloadButton({ videoId }: { videoId: string }) {
  const download = useYouTubeDownload(videoId);
  if (download && "percent" in download) {
    return (
      <div className="mv-download" title="Yuklab olinmoqda">
        <ProgressRing percent={download.percent} size={34} label />
      </div>
    );
  }
  const label = download ? "Papkada ko'rsatish" : "Yuklab olish";
  return (
    <button
      type="button"
      className="mp-btn"
      onClick={() => (download ? void ShowInExplorer(download.path) : void downloadYouTube(videoId))}
      aria-label={label}
      title={label}
    >
      {download ? (
        <FolderOpen size={20} variant="Linear" color="currentColor" />
      ) : (
        <ReceiveSquare size={20} variant="Linear" color="currentColor" />
      )}
    </button>
  );
}
