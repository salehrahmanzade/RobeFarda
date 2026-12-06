import { InvariantViolationError } from "../errors";

export function elapsedTimeEntrySeconds(start: Date, end: Date): number {
  return Math.min(2_147_483_647, Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000)));
}

export function manualTimeEntryRange(end: Date, durationSeconds: number, now: Date) {
  const start = new Date(end.getTime() - durationSeconds * 1000);
  if (end > now || start.getUTCFullYear() < 1) {
    throw new InvariantViolationError("Manual time must be in the past", { code: "INVALID_TIME_RANGE" });
  }
  return { startedAt: start, endedAt: end };
}
