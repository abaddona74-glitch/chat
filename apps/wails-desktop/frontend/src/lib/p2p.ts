export interface P2PTransferItem {
  id: string;
  peerUserId: string;
  peerName: string;
  fileName: string;
  fileSize: number;
  filePath?: string;
  status:
    | "offered"
    | "incoming"
    | "saving"
    | "transferring"
    | "completed"
    | "declined"
    | "cancelled"
    | "failed";
  isReceiver: boolean;
  bytes: number;
  speed: string;
  percent: number;
  receiverIp?: string;
  error?: string;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024)),
  );
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
