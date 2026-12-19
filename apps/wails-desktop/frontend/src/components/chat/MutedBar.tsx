import { useEffect, useReducer, type ReactNode } from "react";
import { mutedUntilLabel } from "../../utils/formatters";

/** The longest a timer can wait. */
const MAX_TIMER_MS = 2 ** 31 - 1;

type MutedBarProps = { mutedUntil?: string | null; children: ReactNode };

/** Stands where the composer is while a member may only read, and gives it back by itself. */
export function MutedBar({ mutedUntil, children }: MutedBarProps) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const label = mutedUntilLabel(mutedUntil);

  useEffect(() => {
    if (!mutedUntil) return;
    const left = new Date(mutedUntil).getTime() - Date.now();
    if (left <= 0) return;
    const timer = window.setTimeout(refresh, Math.min(left + 500, MAX_TIMER_MS));
    return () => window.clearTimeout(timer);
  }, [mutedUntil]);

  if (label === null) return <>{children}</>;
  return (
    <section className="composer muted-bar" role="status">
      Bu guruhda yozishingiz cheklangan{label && `: ${label}`}
    </section>
  );
}
