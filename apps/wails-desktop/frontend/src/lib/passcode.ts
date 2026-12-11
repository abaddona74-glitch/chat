export const PASSCODE_MAX_LENGTH = 12;

export function sanitizePasscodeInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, PASSCODE_MAX_LENGTH);
}

export function sanitizeUnlockInput(
  value: string,
  mode: "numeric" | "text",
): string {
  if (mode === "numeric") {
    return sanitizePasscodeInput(value);
  }
  return value.slice(0, PASSCODE_MAX_LENGTH);
}
