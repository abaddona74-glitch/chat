import { randomInt } from "node:crypto";

export function generateSixDigitCode() {
  return randomInt(100000, 1000000).toString();
}

export function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}
