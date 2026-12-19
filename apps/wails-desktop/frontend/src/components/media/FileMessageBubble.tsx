import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { DocumentText, ArrowDown2, FolderOpen } from "iconsax-react";
import { Message } from "../../types";
import { normalizeFileUrl } from "../../utils/formatters";
import {
  FileExistsInDownloads,
  SaveFileFromURL,
  GetDownloadPath,
  ShowInExplorer,
  isWailsRuntime,
} from "../../platform/bridge";

/** File message bubble with Download + Show in Explorer buttons */
export function FileMessageBubble({ message }: { message: Message }) {
  const [downloaded, setDownloaded] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const fileName = message.fileName ?? "file";
  const canRevealDownloadedFile = isWailsRuntime;

  useEffect(() => {
    FileExistsInDownloads(fileName)
      .then(setDownloaded)
      .catch(() => {});
  }, [fileName]);

  const handleDownload = async () => {
    try {
      setDownloading(true);
      const rawUrl = message.fileUrl ?? "";
      const url = normalizeFileUrl(rawUrl) ?? rawUrl;
      await SaveFileFromURL(url, fileName);
      if (canRevealDownloadedFile) {
        setDownloaded(true);
      }
      toast.success("Fayl yuklab olindi!");
    } catch {
      toast.error("Faylni yuklab bo'lmadi");
    } finally {
      setDownloading(false);
    }
  };

  const handleShowInExplorer = async () => {
    try {
      const path = await GetDownloadPath(fileName);
      if (path) await ShowInExplorer(path);
    } catch {
      toast.error("Faylni ochib bo'lmadi");
    }
  };

  return (
    <div className="file-msg-bubble">
      <div className="file-msg-name" style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <DocumentText size={16} variant="Linear" />
        <span>{fileName}</span>
      </div>
      <div className="file-msg-actions">
        {!downloaded || !canRevealDownloadedFile ? (
          <button
            className="file-msg-btn file-download-btn"
            onClick={handleDownload}
            disabled={downloading}
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <ArrowDown2 size={14} variant="Linear" />
            <span>{downloading ? "Yuklanmoqda..." : "Yuklab olish"}</span>
          </button>
        ) : (
          <button
            className="file-msg-btn file-explorer-btn"
            onClick={handleShowInExplorer}
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <FolderOpen size={14} variant="Linear" />
            <span>Papkada ko'rsatish</span>
          </button>
        )}
      </div>
    </div>
  );
}
