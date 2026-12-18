import { MutableRefObject, useState, useCallback } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { P2PTransferItem } from "../lib/p2p";
import { SelectFileForP2P, GetZeroTierNetworks, SelectSaveFileForP2P, StartP2PReceiver, CancelP2PTransfer, OpenFolderAndSelect } from "../platform/bridge";
import { ChatMode, PublicUser } from "../types";

type P2PTransfersOptions = {
  chatMode: ChatMode;
  selectedUserId: string;
  users: PublicUser[];
  socketRef: MutableRefObject<Socket | null>;
  currentUser: PublicUser | null;
};

/** Direct file transfers over ZeroTier. */
export function useP2PTransfers({
  chatMode,
  selectedUserId,
  users,
  socketRef,
  currentUser,
}: P2PTransfersOptions) {
  const [p2pTransfers, setP2pTransfers] = useState<Record<string, P2PTransferItem>>({});

  // ── P2P ZeroTier File Transfer Handlers ──
  const handleStartP2PTransfer = useCallback(async () => {
    if (chatMode !== "user" || !selectedUserId) {
      toast.error("Iltimos, avval shaxsiy chatni tanlang.");
      return;
    }
    const targetUser = users.find((u) => u.id === selectedUserId);
    if (!targetUser) {
      toast.error("Foydalanuvchi topilmadi.");
      return;
    }

    const file = await SelectFileForP2P();
    if (!file || !file.filePath) return;

    const transferId = "p2p_" + Date.now() + "_" + Math.random().toString(36).substring(2, 8);
    const item: P2PTransferItem = {
      id: transferId,
      peerUserId: targetUser.id,
      peerName: targetUser.displayName || targetUser.username || "Foydalanuvchi",
      fileName: file.fileName,
      fileSize: file.fileSize,
      filePath: file.filePath,
      status: "offered",
      isReceiver: false,
      bytes: 0,
      speed: "0 MB/s",
      percent: 0,
    };
    setP2pTransfers((prev) => ({ ...prev, [transferId]: item }));

    socketRef.current?.emit("p2p:transfer-request", {
      toUserId: targetUser.id,
      transferId,
      fileName: file.fileName,
      fileSize: file.fileSize,
      senderName: currentUser?.displayName || currentUser?.username || "Men",
    });
    toast.success("ZeroTier P2P: Fayl taklifi yuborildi!");
  }, [chatMode, selectedUserId, users, currentUser]);

  const handleAcceptP2P = useCallback(async (transfer: P2PTransferItem) => {
    const myZeroTierNets = await GetZeroTierNetworks();
    const myZtIp = myZeroTierNets?.find((n) => n.ip && n.status === "OK")?.ip || myZeroTierNets?.[0]?.ip;
    if (!myZtIp) {
      toast.error("ZeroTier IP topilmadi! ZeroTier tarmog'iga ulanganingizni tekshiring.");
      return;
    }

    const savePath = await SelectSaveFileForP2P(transfer.fileName);
    if (!savePath) return;

    setP2pTransfers((prev) => ({
      ...prev,
      [transfer.id]: { ...prev[transfer.id], status: "saving", filePath: savePath },
    }));

    const res = await StartP2PReceiver(transfer.id, savePath);
    if (!res || !res.port) {
      toast.error("Qabul qiluvchi portini ochib bo'lmadi.");
      setP2pTransfers((prev) => ({
        ...prev,
        [transfer.id]: { ...prev[transfer.id], status: "failed", error: "Port ochib bo'lmadi" },
      }));
      return;
    }

    socketRef.current?.emit("p2p:transfer-accept", {
      toUserId: transfer.peerUserId,
      transferId: transfer.id,
      receiverIp: myZtIp,
      port: res.port,
      secretToken: res.secretToken,
    });

    setP2pTransfers((prev) => ({
      ...prev,
      [transfer.id]: { ...prev[transfer.id], status: "transferring", receiverIp: myZtIp },
    }));
  }, []);

  const handleDeclineP2P = useCallback((transferId: string, peerUserId: string) => {
    socketRef.current?.emit("p2p:transfer-decline", { toUserId: peerUserId, transferId });
    setP2pTransfers((prev) => {
      const copy = { ...prev };
      delete copy[transferId];
      return copy;
    });
  }, []);

  const handleCancelP2P = useCallback(async (transferId: string, peerUserId: string) => {
    await CancelP2PTransfer(transferId);
    socketRef.current?.emit("p2p:transfer-cancel", { toUserId: peerUserId, transferId });
    setP2pTransfers((prev) => {
      const copy = { ...prev };
      delete copy[transferId];
      return copy;
    });
    toast("P2P uzatish bekor qilindi.", { icon: "ℹ️" });
  }, []);

  const handleOpenP2PFolder = useCallback(async (filePath?: string) => {
    if (!filePath) return;
    await OpenFolderAndSelect(filePath);
  }, []);

  return {
    p2pTransfers,
    setP2pTransfers,
    handleStartP2PTransfer,
    handleAcceptP2P,
    handleDeclineP2P,
    handleCancelP2P,
    handleOpenP2PFolder,
  };
}
