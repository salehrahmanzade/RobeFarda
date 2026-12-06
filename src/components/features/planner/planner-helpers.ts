import type { PlannerRecord } from "@/shared/api/client";
import {
  formatLocalIsoDate, getLocalDateParts, getLocalDayBoundsUtc, isValidJalaliDate,
  resolveLocalDateTimeUtc, toIsoDateFromJalali, toJalaliFromIsoDate, toLatinDigits, toPersianDigits,
} from "@/shared/date-time";

export type PlannerDay = PlannerRecord["days"][number];

export function jalaliDateInput(date: string): string {
  const { year, month, day } = toJalaliFromIsoDate(date);
  return toPersianDigits([year, month, day].map((n) => String(n).padStart(2, "0")).join("/"));
}

export function parseJalaliDateInput(value: string): string | null {
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(toLatinDigits(value.trim()));
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  return isValidJalaliDate(year!, month!, day!) ? toIsoDateFromJalali(year!, month!, day!) : null;
}

export function localTime(instant: string | Date, timezone: string): string {
  const { hour, minute } = getLocalDateParts(instant, timezone);
  return [hour, minute].map((n) => String(n).padStart(2, "0")).join(":");
}

export function blockInstant(date: string, time: string, timezone: string, allDay: boolean) {
  if (allDay) return getLocalDayBoundsUtc(date, timezone).startUtc;
  const instant = resolveLocalDateTimeUtc(date, time, timezone);
  if (formatLocalIsoDate(instant, timezone) !== date || localTime(instant, timezone) !== time) {
    throw new Error("این ساعت در منطقهٔ زمانی انتخاب‌شده وجود ندارد.");
  }
  return instant;
}

export type TimelineEntry =
  | { readonly kind: "activity"; readonly activity: PlannerDay["timedActivities"][number]; readonly start: number; readonly end: number }
  | { readonly kind: "block"; readonly block: PlannerDay["blocks"][number]; readonly start: number; readonly end: number };

export function timelineEntries(day: PlannerDay): TimelineEntry[] {
  const dayEnd = Date.parse(day.endsAt);
  return [
    ...day.timedActivities.flatMap((activity): TimelineEntry[] => {
      if (!activity.scheduledAt) return [];
      const start = Date.parse(activity.scheduledAt);
      // A scheduled activity marks an instant. Its marker height is visual only.
      return [{ kind: "activity", activity, start, end: Math.min(start + 30 * 60_000, dayEnd) }];
    }),
    ...day.blocks.filter((block) => !block.isAllDay && block.state === "planned").map((block): TimelineEntry => ({
      kind: "block", block,
      start: Math.max(Date.parse(block.startsAt), Date.parse(day.startsAt)),
      end: Math.min(Date.parse(block.endsAt), dayEnd),
    })),
  ].sort((left, right) => left.start - right.start || left.end - right.end);
}

export function placeTimelineEntries(entries: readonly TimelineEntry[]) {
  const laneEnds: number[] = [];
  return entries.map((entry) => {
    const visualEnd = Math.max(entry.end, entry.start + 30 * 60_000);
    const freeLane = laneEnds.findIndex((end) => end <= entry.start);
    const lane = freeLane === -1 ? laneEnds.length : freeLane;
    laneEnds[lane] = visualEnd;
    return { entry, lane };
  });
}
