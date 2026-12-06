/**
 * Pure Gregorian & Jalali calendar recurrence math helpers.
 * Zero external dependencies and zero hardcoded timezone offsets.
 */

import {
  JALALI_MAX_YEAR,
  JALALI_MIN_YEAR,
  formatIsoDate,
  getGregorianMonthDays,
  getJalaliMonthDays,
  gregorianToJdn,
  isValidGregorianDate,
  parseIsoDate,
  toIsoDateFromJalali,
  toJalaliFromIsoDate,
} from "./jalali";

export type RecurrenceCalendarSystem = "gregorian" | "jalali";
export type RecurrenceMonthDayOverflowPolicy = "skip" | "clamp_last_day";

export interface CalendarDateParts {
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number; // 1..31
}

export interface ResolveMonthlyOccurrenceParams {
  readonly calendarSystem: RecurrenceCalendarSystem;
  readonly anchorYear: number;
  readonly anchorMonth: number;
  readonly monthOffset: number;
  readonly targetDay: number;
  readonly monthDayOverflowPolicy: RecurrenceMonthDayOverflowPolicy;
}

export interface ResolveYearlyOccurrenceParams {
  readonly calendarSystem: RecurrenceCalendarSystem;
  readonly anchorYear: number;
  readonly yearOffset: number;
  readonly targetMonth: number;
  readonly targetDay: number;
  readonly monthDayOverflowPolicy: RecurrenceMonthDayOverflowPolicy;
}

function assertIntegerInRange(
  value: number,
  min: number,
  max: number,
  label: string,
): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(
      `Invalid ${label}: ${String(value)} (expected integer in ${min}..${max})`,
    );
  }
}

export function getMonthLengthInCalendar(
  calendarSystem: RecurrenceCalendarSystem,
  year: number,
  month: number,
): number {
  if (calendarSystem === "jalali") {
    return getJalaliMonthDays(year, month);
  }
  return getGregorianMonthDays(year, month);
}

export function toCalendarDateParts(
  isoDate: string,
  calendarSystem: RecurrenceCalendarSystem,
): CalendarDateParts {
  if (calendarSystem === "jalali") {
    return toJalaliFromIsoDate(isoDate);
  }
  return parseIsoDate(isoDate);
}

export function fromCalendarDateParts(
  calendarSystem: RecurrenceCalendarSystem,
  year: number,
  month: number,
  day: number,
): string {
  if (calendarSystem === "jalali") {
    return toIsoDateFromJalali(year, month, day);
  }
  if (!isValidGregorianDate(year, month, day)) {
    throw new RangeError(
      `Invalid Gregorian date: ${String(year)}-${String(month)}-${String(day)}`,
    );
  }
  return formatIsoDate(year, month, day);
}

export function resolveMonthlyOccurrenceIsoDate(
  params: ResolveMonthlyOccurrenceParams,
): string | null {
  const {
    calendarSystem,
    anchorYear,
    anchorMonth,
    monthOffset,
    targetDay,
    monthDayOverflowPolicy,
  } = params;

  const minYear = calendarSystem === "jalali" ? JALALI_MIN_YEAR : 1;
  const maxYear = calendarSystem === "jalali" ? JALALI_MAX_YEAR : 9999;
  assertIntegerInRange(anchorYear, minYear, maxYear, "anchorYear");
  assertIntegerInRange(anchorMonth, 1, 12, "anchorMonth");
  assertIntegerInRange(monthOffset, -120_000, 120_000, "monthOffset");
  assertIntegerInRange(targetDay, 1, 31, "targetDay");

  const zeroBasedTotalMonths = anchorYear * 12 + (anchorMonth - 1) + monthOffset;
  const targetYear = Math.floor(zeroBasedTotalMonths / 12);
  const targetMonth = (((zeroBasedTotalMonths % 12) + 12) % 12) + 1;

  const monthLength = getMonthLengthInCalendar(
    calendarSystem,
    targetYear,
    targetMonth,
  );

  if (targetDay > monthLength) {
    if (monthDayOverflowPolicy === "skip") {
      return null;
    }
    return fromCalendarDateParts(
      calendarSystem,
      targetYear,
      targetMonth,
      monthLength,
    );
  }

  return fromCalendarDateParts(
    calendarSystem,
    targetYear,
    targetMonth,
    targetDay,
  );
}

export function resolveYearlyOccurrenceIsoDate(
  params: ResolveYearlyOccurrenceParams,
): string | null {
  const {
    calendarSystem,
    anchorYear,
    yearOffset,
    targetMonth,
    targetDay,
    monthDayOverflowPolicy,
  } = params;

  const minYear = calendarSystem === "jalali" ? JALALI_MIN_YEAR : 1;
  const maxYear = calendarSystem === "jalali" ? JALALI_MAX_YEAR : 9999;
  assertIntegerInRange(anchorYear, minYear, maxYear, "anchorYear");
  assertIntegerInRange(yearOffset, -10_000, 10_000, "yearOffset");
  assertIntegerInRange(targetMonth, 1, 12, "targetMonth");
  assertIntegerInRange(targetDay, 1, 31, "targetDay");

  const targetYear = anchorYear + yearOffset;
  const monthLength = getMonthLengthInCalendar(
    calendarSystem,
    targetYear,
    targetMonth,
  );

  if (targetDay > monthLength) {
    if (monthDayOverflowPolicy === "skip") {
      return null;
    }
    return fromCalendarDateParts(
      calendarSystem,
      targetYear,
      targetMonth,
      monthLength,
    );
  }

  return fromCalendarDateParts(
    calendarSystem,
    targetYear,
    targetMonth,
    targetDay,
  );
}

/**
 * Returns a monotonic integer week index for multi-week interval alignment:
 * - `"jalali"`: Saturday-first weeks (Sat..Fri share the same index)
 * - `"gregorian"`: Monday-first ISO weeks (Mon..Sun share the same index)
 */
export function getWeekIndexForCalendar(
  isoDate: string,
  calendarSystem: RecurrenceCalendarSystem,
): number {
  const { year, month, day } = parseIsoDate(isoDate);
  const jdn = gregorianToJdn(year, month, day);
  if (calendarSystem === "jalali") {
    return Math.floor((jdn + 2) / 7);
  }
  return Math.floor(jdn / 7);
}
