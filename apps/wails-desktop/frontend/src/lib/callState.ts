// ── Active-call persistence (auto-resume after restart/update) ──
const ACTIVE_CALL_LS_KEY = "active_call_state_v1";
export const ACTIVE_CALL_RESUME_WINDOW_MS = 180_000; // resume only if call was active in the last 3 minutes

export type ActiveCallState = {
  peerId: string; // userId for direct, groupId for group
  type: "direct" | "group";
  startedAt: number;
  lastTickAt: number; // updated periodically while in-call
};

export function loadActiveCallState(): ActiveCallState | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_CALL_LS_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as ActiveCallState;
    if (!v?.peerId || !v?.type) return null;
    return v;
  } catch {
    return null;
  }
}

export function saveActiveCallState(state: ActiveCallState): void {
  try {
    window.localStorage.setItem(ACTIVE_CALL_LS_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function clearActiveCallState(): void {
  try {
    window.localStorage.removeItem(ACTIVE_CALL_LS_KEY);
  } catch {
    /* ignore */
  }
}
