import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import type { InlineResult } from "../types";

/** Typing is let settle, so the bot isn't asked about every letter. */
const PAUSE_MS = 300;
/** Usernames of bots always end like this. Anything typed after the space is for the bot. */
const INLINE_TEXT = /^@(\w{1,29}bot)\s([\s\S]*)$/i;

type Answer = { answerId: string | null; nextOffset: string | null; results: InlineResult[] };
/** Pages come from separate answers, and a result is sent by naming its answer. */
export type InlineItem = InlineResult & { answerId: string };

export type InlineState = {
  bot: string;
  status: "loading" | "ready" | "silent";
  items: InlineItem[];
  nextOffset: string | null;
};

const toItems = ({ answerId, results }: Answer) =>
  answerId ? results.map((result) => ({ ...result, answerId })) : [];

/** What an inline bot offers for "@some_bot words" in the composer. Null: nothing of the kind is typed. */
export function useInlineBot(text: string) {
  const [state, setState] = useState<InlineState | null>(null);
  const [, bot = "", words = ""] = INLINE_TEXT.exec(text) ?? [];
  const query = words.trim().slice(0, 256);
  const loadingMore = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!bot) return setState(null);
    const request = new AbortController();
    // Known only for a bot that has answered before: others may be no inline bots at all.
    setState((prev) => (prev?.bot === bot ? { ...prev, status: "loading" } : null));
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await api.post<Answer>("/bots/inline", { username: bot, query }, { signal: request.signal });
        setState({
          bot,
          status: data.answerId ? "ready" : "silent",
          items: toItems(data),
          nextOffset: data.nextOffset,
        });
      } catch (error) {
        if (request.signal.aborted) return;
        const status = (error as { response?: { status?: number } }).response?.status;
        // 404: not an inline bot, the text is an ordinary message.
        setState((prev) =>
          status === 404 || !prev ? null : { bot, status: "silent", items: [], nextOffset: null },
        );
      }
    }, PAUSE_MS);
    return () => {
      window.clearTimeout(timer);
      request.abort();
      loadingMore.current?.abort();
      loadingMore.current = null;
    };
  }, [bot, query]);

  const loadMore = async () => {
    if (state?.status !== "ready" || !state.nextOffset || loadingMore.current) return;
    const request = new AbortController();
    loadingMore.current = request;
    try {
      const { data } = await api.post<Answer>(
        "/bots/inline",
        { username: bot, query, offset: state.nextOffset },
        { signal: request.signal },
      );
      setState((prev) => prev && { ...prev, items: [...prev.items, ...toItems(data)], nextOffset: data.nextOffset });
    } catch {
      // Scrolling again asks again.
    } finally {
      if (loadingMore.current === request) loadingMore.current = null;
    }
  };

  return { inline: state, loadMore };
}
