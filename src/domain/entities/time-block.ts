import { getLocalDayBoundsUtc, formatLocalIsoDate } from "../../shared/date-time";
import { InvariantViolationError } from "../errors";

export interface TimeBlock {
  readonly id: string;
  readonly userId: string;
  readonly title: string | null;
  readonly activityId: string | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly timezone: string;
  readonly isAllDay: boolean;
  readonly state: "planned" | "cancelled";
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly deletedAt: Date | null;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export function assertTimeBlockSchedule(
  block: Pick<TimeBlock, "startsAt" | "endsAt" | "timezone" | "isAllDay" | "title" | "activityId">,
): void {
  if (block.endsAt.getTime() <= block.startsAt.getTime()) {
    throw new InvariantViolationError("Time block must end after it starts", { code: "INVALID_TIME_RANGE" });
  }
  if (!block.title?.trim() && block.activityId === null) {
    throw new InvariantViolationError("A title or linked activity is required");
  }
  if (block.isAllDay) {
    const isDayStart = (instant: Date) => {
      const localDate = formatLocalIsoDate(instant, block.timezone);
      return getLocalDayBoundsUtc(localDate, block.timezone).startUtc.getTime() === instant.getTime();
    };
    if (!isDayStart(block.startsAt) || !isDayStart(block.endsAt)) {
      throw new InvariantViolationError("All-day blocks must use local day boundaries", { code: "INVALID_TIME_RANGE" });
    }
  }
}
