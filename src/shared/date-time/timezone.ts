/**
 * IANA timezone engine using standard Intl.DateTimeFormat.
 * Computes local calendar dates, Jalali equivalents, and exact UTC day bounds
 * across DST transitions and historical offset shifts without hardcoded offsets.
 */

import {
  addDaysToIsoDate,
  compareIsoDates,
  formatIsoDate,
  getGregorianDayOfWeek,
  parseIsoDate,
  toJalali,
} from "./jalali";

export const DEFAULT_TIMEZONE = "Asia/Tehran";

export type InstantInput = Date | string | number;

export interface LocalDateParts {
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number; // 1..31
  readonly hour: number; // 0..23
  readonly minute: number; // 0..59
  readonly second: number; // 0..59
  readonly dayOfWeek: number; // 0 (Sunday) .. 6 (Saturday)
  readonly jalaliYear: number;
  readonly jalaliMonth: number; // 1..12
  readonly jalaliDay: number; // 1..31
  readonly isoDate: string; // YYYY-MM-DD (Gregorian local date)
  readonly timeZone: string;
}

export interface LocalDayBoundsUtc {
  readonly startUtc: Date;
  readonly endUtc: Date;
}

const OFFSET_OR_ALIAS_RE = /^(?:[+-]\d|(?:UTC|GMT)[+-])/i;
const LOCAL_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  if (formatterCache.size >= 64) {
    const oldestKey = formatterCache.keys().next().value;
    if (oldestKey !== undefined) {
      formatterCache.delete(oldestKey);
    }
  }
  formatterCache.set(timeZone, formatter);
  return formatter;
}

export function isValidIanaTimeZone(tz: string): boolean {
  if (typeof tz !== "string") return false;
  const trimmed = tz.trim();
  if (trimmed.length === 0 || trimmed !== tz || OFFSET_OR_ALIAS_RE.test(trimmed)) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function assertValidIanaTimeZone(tz: string): string {
  if (!isValidIanaTimeZone(tz)) {
    throw new RangeError(`Invalid IANA timezone: "${String(tz)}"`);
  }
  return tz;
}

export function toInstantDate(instant: InstantInput): Date {
  if (instant instanceof Date) {
    if (Number.isNaN(instant.getTime())) {
      throw new RangeError("Invalid Date instance");
    }
    return instant;
  }
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid instant: "${String(instant)}"`);
  }
  return date;
}

interface RawWallClock {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly isoDate: string;
}

function getRawLocalWallClock(date: Date, timeZone: string): RawWallClock {
  const parts = getFormatter(timeZone).formatToParts(date);
  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const part of parts) {
    switch (part.type) {
      case "year":
        year = Number(part.value);
        break;
      case "month":
        month = Number(part.value);
        break;
      case "day":
        day = Number(part.value);
        break;
      case "hour":
        hour = Number(part.value);
        if (hour === 24) hour = 0;
        break;
      case "minute":
        minute = Number(part.value);
        break;
      case "second":
        second = Number(part.value);
        break;
      default:
        break;
    }
  }

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    isoDate: formatIsoDate(year, month, day),
  };
}

function getTimeZoneOffsetMs(epochMs: number, timeZone: string): number {
  const truncatedMs = Math.floor(epochMs / 1000) * 1000;
  const wall = getRawLocalWallClock(new Date(truncatedMs), timeZone);
  const wallUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
    0,
  );
  return wallUtc - truncatedMs;
}

export function getLocalDateParts(
  instant: InstantInput,
  timeZone: string = DEFAULT_TIMEZONE,
): LocalDateParts {
  assertValidIanaTimeZone(timeZone);
  const date = toInstantDate(instant);
  const wall = getRawLocalWallClock(date, timeZone);
  const jalali = toJalali(wall.year, wall.month, wall.day);
  const dayOfWeek = getGregorianDayOfWeek(wall.year, wall.month, wall.day);

  return {
    year: wall.year,
    month: wall.month,
    day: wall.day,
    hour: wall.hour,
    minute: wall.minute,
    second: wall.second,
    dayOfWeek,
    jalaliYear: jalali.year,
    jalaliMonth: jalali.month,
    jalaliDay: jalali.day,
    isoDate: wall.isoDate,
    timeZone,
  };
}

export function formatLocalIsoDate(
  instant: InstantInput,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  return getLocalDateParts(instant, timeZone).isoDate;
}

function resolveLocalDayStartUtc(isoDate: string, timeZone: string): Date {
  const { year, month, day } = parseIsoDate(isoDate);
  const utcRef = new Date(0);
  utcRef.setUTCFullYear(year, month - 1, day);
  const utcMidnightMs = utcRef.getTime();

  // Two-pass fixed-point iteration resolves almost all dates without searching.
  const guess1 = utcMidnightMs - getTimeZoneOffsetMs(utcMidnightMs, timeZone);
  const guess2 = utcMidnightMs - getTimeZoneOffsetMs(guess1, timeZone);

  const wallAtGuess2 = getRawLocalWallClock(new Date(guess2), timeZone);
  const prevIso = getRawLocalWallClock(new Date(guess2 - 1), timeZone).isoDate;

  if (
    wallAtGuess2.isoDate === isoDate &&
    wallAtGuess2.hour === 0 &&
    wallAtGuess2.minute === 0 &&
    wallAtGuess2.second === 0 &&
    compareIsoDates(prevIso, isoDate) < 0
  ) {
    return new Date(guess2);
  }

  // Fallback for midnight DST transitions (e.g., historical Asia/Tehran 00:00 -> 01:00
  // or fall-back across midnight): binary search exact transition second in +-26h.
  let sLo = Math.floor((utcMidnightMs - 26 * 3_600_000) / 1000);
  let sHi = Math.floor((utcMidnightMs + 26 * 3_600_000) / 1000);

  while (sLo < sHi) {
    const sMid = Math.floor((sLo + sHi) / 2);
    const midIso = getRawLocalWallClock(new Date(sMid * 1000), timeZone).isoDate;
    if (compareIsoDates(midIso, isoDate) >= 0) {
      sHi = sMid;
    } else {
      sLo = sMid + 1;
    }
  }

  const candidateMs = sLo * 1000;
  const resolvedIso = getRawLocalWallClock(new Date(candidateMs), timeZone).isoDate;
  if (resolvedIso !== isoDate) {
    throw new RangeError(
      `Local date "${isoDate}" does not exist in timezone "${timeZone}"`,
    );
  }
  return new Date(candidateMs);
}

/**
 * Returns exact half-open [startUtc, endUtc) UTC bounds for a local calendar day
 * (`YYYY-MM-DD`) in `timeZone`. On standard days `endUtc - startUtc === 24h`,
 * while spring-forward / fall-back DST days yield 23h / 25h respectively.
 */
export function getLocalDayBoundsUtc(
  isoDate: string,
  timeZone: string = DEFAULT_TIMEZONE,
): LocalDayBoundsUtc {
  assertValidIanaTimeZone(timeZone);
  parseIsoDate(isoDate);
  const nextIsoDate = addDaysToIsoDate(isoDate, 1);
  return {
    startUtc: resolveLocalDayStartUtc(isoDate, timeZone),
    endUtc: resolveLocalDayStartUtc(nextIsoDate, timeZone),
  };
}

function wallClockPartsToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): number {
  const ref = new Date(0);
  ref.setUTCFullYear(year, month - 1, day);
  ref.setUTCHours(hour, minute, second, 0);
  return ref.getTime();
}

function getWallClockUtcMs(epochMs: number, timeZone: string): number {
  const wall = getRawLocalWallClock(new Date(epochMs), timeZone);
  return wallClockPartsToUtcMs(
    wall.year,
    wall.month,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
}

/**
 * Resolves a local wall-clock date (`YYYY-MM-DD`) + time (`HH:mm` or `HH:mm:ss`)
 * in `timeZone` to an exact UTC `Date`:
 * - Spring-forward DST gaps shift forward to the first valid instant on/after the target wall clock.
 * - Fall-back ambiguous wall-clock times deterministically pick the earlier UTC instant.
 */
export function resolveLocalDateTimeUtc(
  isoDate: string,
  localTime: string,
  timeZone: string = DEFAULT_TIMEZONE,
): Date {
  assertValidIanaTimeZone(timeZone);
  const { year, month, day } = parseIsoDate(isoDate);

  if (typeof localTime !== "string") {
    throw new RangeError(`Invalid local time: "${String(localTime)}"`);
  }
  const match = LOCAL_TIME_RE.exec(localTime);
  if (!match) {
    throw new RangeError(
      `Invalid local time: "${localTime}" (expected HH:mm or HH:mm:ss)`,
    );
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = match[3] !== undefined ? Number(match[3]) : 0;

  const targetWallUtcMs = wallClockPartsToUtcMs(
    year,
    month,
    day,
    hour,
    minute,
    second,
  );

  const approxMs =
    targetWallUtcMs - getTimeZoneOffsetMs(targetWallUtcMs, timeZone);
  const samplePoints = [
    approxMs - 12 * 3_600_000,
    approxMs - 6 * 3_600_000,
    approxMs,
    approxMs + 6 * 3_600_000,
    approxMs + 12 * 3_600_000,
  ];

  let earliestExactMs: number | null = null;
  for (const sampleMs of samplePoints) {
    const candidateMs =
      targetWallUtcMs - getTimeZoneOffsetMs(sampleMs, timeZone);
    if (getWallClockUtcMs(candidateMs, timeZone) === targetWallUtcMs) {
      if (earliestExactMs === null || candidateMs < earliestExactMs) {
        earliestExactMs = candidateMs;
      }
    }
  }

  if (earliestExactMs !== null) {
    return new Date(earliestExactMs);
  }

  // Spring-forward gap (or multi-hour jump): find earliest valid instant whose wall clock >= target.
  let sLo = Math.floor((targetWallUtcMs - 26 * 3_600_000) / 1000);
  let sHi = Math.floor((targetWallUtcMs + 26 * 3_600_000) / 1000);

  while (sLo < sHi) {
    const sMid = Math.floor((sLo + sHi) / 2);
    if (getWallClockUtcMs(sMid * 1000, timeZone) >= targetWallUtcMs) {
      sHi = sMid;
    } else {
      sLo = sMid + 1;
    }
  }

  return new Date(sLo * 1000);
}
