import { useEffect, useState } from "react";

/** Minutes until the given time, rounded up; 0 when it has passed. Redraws when the number changes. */
export function useMinutesLeft(until: string): number {
  const [, redraw] = useState(0);
  const left = Date.parse(until) - Date.now();

  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => redraw((n) => n + 1), (left % 60_000) + 50);
    return () => window.clearTimeout(timer);
  });

  return Math.max(0, Math.ceil(left / 60_000));
}
