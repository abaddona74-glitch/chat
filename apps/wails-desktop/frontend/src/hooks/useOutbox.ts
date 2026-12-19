import { MutableRefObject, Dispatch, SetStateAction, useRef, useCallback } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { Message, GroupMessage } from "../types";

type OutboxOptions = {
  socketRef: MutableRefObject<Socket | null>;
  withSocketAck: <T>(event: string, payload: unknown) => Promise<T>;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  setGroupMessages: Dispatch<SetStateAction<GroupMessage[]>>;
};

/** Messages waiting for the connection to come back. */
export function useOutbox({
  socketRef,
  withSocketAck,
  setMessages,
  setGroupMessages,
}: OutboxOptions) {
  const pendingOutboxQueueRef = useRef<
    Array<{
      id: string;
      chatMode: "user" | "group";
      targetId: string;
      event: string;
      payload: any;
    }>
  >([]);
  const isFlushingOutboxRef = useRef(false);

  const flushOutboxQueue = useCallback(async () => {
    if (!socketRef.current?.connected || isFlushingOutboxRef.current) return;
    if (pendingOutboxQueueRef.current.length === 0) return;
    isFlushingOutboxRef.current = true;
    try {
      while (
        pendingOutboxQueueRef.current.length > 0 &&
        socketRef.current?.connected
      ) {
        const item = pendingOutboxQueueRef.current[0];
        try {
          const ack = await withSocketAck<any>(item.event, item.payload);
          pendingOutboxQueueRef.current.shift();
          if (item.chatMode === "user") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === item.id ? { ...ack, isPending: false } : m,
              ),
            );
          } else {
            setGroupMessages((prev) =>
              prev.map((m) =>
                m.id === item.id ? { ...ack, isPending: false } : m,
              ),
            );
          }
        } catch (err) {
          if (socketRef.current) {
            // The server has refused it, and would again: waiting would only hold up the others.
            pendingOutboxQueueRef.current.shift();
            const drop = <T extends { id: string }>(prev: T[]) => prev.filter((m) => m.id !== item.id);
            if (item.chatMode === "user") setMessages(drop);
            else setGroupMessages(drop);
            toast.error(err instanceof Error ? err.message : "Xabar yuborilmadi.");
            continue;
          }
          console.warn(
            "[Outbox] Send failed, will retry on next reconnect:",
            err,
          );
          break;
        }
      }
    } finally {
      isFlushingOutboxRef.current = false;
    }
  }, [withSocketAck]);

  return {
    flushOutboxQueue,
    pendingOutboxQueueRef,
  };
}
