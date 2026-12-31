export type DetectedActivity = { name: string; text: string; emoji?: string };

export type PresenceStatus = { statusText: string | null; statusEmoji: string | null };

/** The server cuts the status here, and the AFK part comes last. */
const MAX_STATUS = 100;

const afkLabel = (minutes: number) =>
  minutes >= 60 ? `AFK ${Math.floor(minutes / 60)} soat` : `AFK ${minutes} daq`;

/** The status somebody typed, without the AFK part added to it earlier. */
export const withoutAfk = (text: string | null | undefined) =>
  (text ?? "").replace(/(^| • )AFK \d+ (daq|soat)$/, "") || null;

/**
 * What the others see. `shown` is the status without AFK: the detected app's, or one the user
 * typed. While away a game is only "ochiq", as nobody is playing it.
 */
export function presenceStatus(
  shown: PresenceStatus,
  activity: DetectedActivity | null,
  afkMinutes: number,
): PresenceStatus {
  if (!afkMinutes) return shown;

  const { statusText, statusEmoji } = shown;
  const afk = afkLabel(afkMinutes);
  const base = activity && statusText === activity.text ? `${activity.name} ochiq` : statusText;
  if (!base) return { statusText: afk, statusEmoji };
  const room = MAX_STATUS - afk.length - 3;
  const short = base.length > room ? `${base.slice(0, room - 1)}…` : base;
  return { statusText: `${short} • ${afk}`, statusEmoji };
}
