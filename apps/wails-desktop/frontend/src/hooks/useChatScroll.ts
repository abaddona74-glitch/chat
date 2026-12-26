import { RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** Closer than this to the end counts as reading the newest messages. */
const NEAR_END = 120;
/** Older messages load before the reader reaches the top. */
const NEAR_TOP = 600;

type Item = { id: string; senderId: string };

type ChatScrollOptions = {
  /** Last element inside the scrolling box. */
  endRef: RefObject<HTMLDivElement>;
  messages: Item[];
  /** Changes with the open chat. */
  chatKey: string;
  currentUserId: string;
  hasOlder: boolean;
  loadOlder: () => Promise<boolean>;
  /** Shown under the messages while someone is typing. */
  isTyping: boolean;
};

/**
 * Keeps the reader's place: follows new messages only at the end of the chat or after
 * sending one, and loads older messages on the way up.
 */
export function useChatScroll({
  endRef,
  messages,
  chatKey,
  currentUserId,
  hasOlder,
  loadOlder,
  isTyping,
}: ChatScrollOptions) {
  const [isAway, setIsAway] = useState(false);
  const [newBelow, setNewBelow] = useState(0);
  const atEnd = useRef(true);
  const before = useRef<{ key: string; lastId?: string; count: number }>({ key: "", count: 0 });
  const older = useRef({ hasOlder, loadOlder });
  older.current = { hasOlder, loadOlder };

  const box = () => endRef.current?.parentElement ?? null;

  const toEnd = useCallback((smooth = false) => {
    const el = box();
    if (!el) return;
    atEnd.current = true;
    setIsAway(false);
    setNewBelow(0);
    // A long way is not worth watching: jump close, then glide.
    const start = el.scrollHeight - 2 * el.clientHeight;
    if (smooth && el.scrollTop < start) el.scrollTop = start;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  useLayoutEffect(() => {
    const prev = before.current;
    const last = messages[messages.length - 1];
    before.current = { key: chatKey, lastId: last?.id, count: messages.length };
    if (!last) {
      atEnd.current = true;
      setIsAway(false);
      setNewBelow(0);
      return;
    }
    if (prev.key !== chatKey || prev.count === 0) return toEnd();
    if (last.id === prev.lastId) {
      // Edited, read or older ones: only someone at the end stays there.
      if (atEnd.current) toEnd();
      return;
    }
    if (last.senderId === currentUserId || atEnd.current) return toEnd(true);
    const known = messages.findIndex((m) => m.id === prev.lastId);
    // The last one was deleted: nothing new came.
    if (known >= 0) setNewBelow((n) => n + messages.length - 1 - known);
  }, [messages, chatKey, currentUserId, toEnd]);

  useEffect(() => {
    const el = box();
    if (isTyping && el && atEnd.current) el.scrollTop = el.scrollHeight;
  }, [isTyping]);

  useEffect(() => {
    const el = box();
    if (!el) return;
    let lastTop = el.scrollTop;
    let lastSize = "";
    const onScroll = () => {
      const top = el.scrollTop;
      const left = el.scrollHeight - top - el.clientHeight;
      const size = `${el.clientWidth}x${el.clientHeight}/${el.scrollHeight}`;
      // Moving down towards the end is not leaving it: smooth scrolling passes here too.
      // Nor is a move the browser makes itself when the window or the messages change size.
      if (left < NEAR_END) atEnd.current = true;
      else if (top < lastTop && size === lastSize) atEnd.current = false;
      lastTop = top;
      lastSize = size;
      setIsAway(!atEnd.current && left > el.clientHeight / 2);
      if (atEnd.current) setNewBelow(0);
      if (top < NEAR_TOP && !atEnd.current && older.current.hasOlder) {
        // The browser holds the reader's place when messages appear above, except at the very top.
        if (top === 0) el.scrollTop = 1;
        void older.current.loadOlder();
      }
    };
    // A narrower chat wraps its messages into more lines, and pictures and fonts that
    // arrive late make them taller.
    const stayAtEnd = () => {
      if (atEnd.current) el.scrollTop = el.scrollHeight;
    };
    const observer = new ResizeObserver(stayAtEnd);
    observer.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("load", stayAtEnd, true);
    document.fonts.addEventListener("loadingdone", stayAtEnd);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("load", stayAtEnd, true);
      document.fonts.removeEventListener("loadingdone", stayAtEnd);
    };
  }, [chatKey, currentUserId]);

  /** Before showing an older message: nothing may pull the chat back to its end. */
  const leaveEnd = useCallback(() => {
    atEnd.current = false;
  }, []);

  return { isAway, newBelow, toEnd, leaveEnd };
}
