import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { FoundMessage } from "../types";

const MIN_LENGTH = 2;
const WAIT_MS = 300;

/** Messages of every chat that contain the words typed in the sidebar search. */
export function useMessageSearch(query: string) {
  const [found, setFound] = useState<{ query: string; results: FoundMessage[] }>({ query: "", results: [] });
  const wanted = query.trim();
  const enabled = wanted.length >= MIN_LENGTH;

  useEffect(() => {
    if (!enabled) return;
    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await api.get<{ results: FoundMessage[] }>("/messages/search", {
          params: { q: wanted },
          signal: request.signal,
        });
        setFound({ query: wanted, results: data.results });
      } catch {
        if (!request.signal.aborted) setFound({ query: wanted, results: [] });
      }
    }, WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [wanted, enabled]);

  return {
    foundMessages: enabled ? found.results : [],
    isSearchingMessages: enabled && found.query !== wanted,
  };
}
