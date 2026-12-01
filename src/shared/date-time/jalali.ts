/**
 * Pure TypeScript Jalali (Solar Hijri) <-> Gregorian calendar arithmetic.
 * Uses Kazimierz M. Borkowski's solar-cycle break table (zero external deps,
 * exact match with ICU Persian calendar across 1250..1502 SH, zero hardcoded offsets).
 */

export interface JalaliDate {
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number; // 1..31
}

export interface GregorianDate {
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number; // 1..31
}

export const JALALI_MIN_YEAR = -61;
export const JALALI_MAX_YEAR = 3177;

const JALALI_BREAKS: readonly number[] = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
  2192, 2262, 2324, 2394, 2456, 3178,
];

const GREGORIAN_MONTH_DAYS: readonly number[] = [
  31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31,
];

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function intDiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

function intMod(a: number, b: number): number {
  return a - Math.trunc(a / b) * b;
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

interface JalCalResult {
  readonly leap: number;
  readonly gy: number;
  readonly march: number;
}

function jalCal(jy: number): JalCalResult {
  assertIntegerInRange(jy, JALALI_MIN_YEAR, JALALI_MAX_YEAR, "Jalali year");

  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0] ?? -61;
  let jump = 0;

  for (let i = 1; i < JALALI_BREAKS.length; i += 1) {
    const jm = JALALI_BREAKS[i]!;
    jump = jm - jp;
    if (jy < jm) {
      break;
    }
    leapJ = leapJ + intDiv(jump, 33) * 8 + intDiv(intMod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + intDiv(n, 33) * 8 + intDiv(intMod(n, 33) + 3, 4);
  if (intMod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = intDiv(gy, 4) - intDiv((intDiv(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + intDiv(jump + 4, 33) * 33;
  }

  let leap = intMod(intMod(n + 1, 33) - 1, 4);
  if (leap === -1) {
    leap = 4;
  }

  return { leap, gy, march };
}

export function gregorianToJdn(gy: number, gm: number, gd: number): number {
  let d =
    intDiv((gy + intDiv(gm - 8, 6) + 100100) * 1461, 4) +
    intDiv(153 * intMod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - intDiv(intDiv(gy + 100100 + intDiv(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

export function jdnToGregorian(jdn: number): GregorianDate {
  let j = 4 * jdn + 139361631;
  j = j + intDiv(intDiv(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = intDiv(intMod(j, 1461), 4) * 5 + 308;
  const day = intDiv(intMod(i, 153), 5) + 1;
  const month = intMod(intDiv(i, 153), 12) + 1;
  const year = intDiv(j, 1461) - 100100 + intDiv(8 - month, 6);
  return { year, month, day };
}

function jalaliToJdn(jy: number, jm: number, jd: number): number {
  const { gy, march } = jalCal(jy);
  return (
    gregorianToJdn(gy, 3, march) +
    (jm - 1) * 31 -
    intDiv(jm, 7) * (jm - 7) +
    jd -
    1
  );
}

function jdnToJalali(jdn: number): JalaliDate {
  const { year: gy } = jdnToGregorian(jdn);
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = gregorianToJdn(gy, 3, r.march);
  let k = jdn - jdn1f;

  if (k >= 0) {
    if (k <= 185) {
      const month = 1 + intDiv(k, 31);
      const day = intMod(k, 31) + 1;
      return { year: jy, month, day };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) {
      k += 1;
    }
  }

  const month = 7 + intDiv(k, 30);
  const day = intMod(k, 30) + 1;
  return { year: jy, month, day };
}

export function isGregorianLeapYear(gy: number): boolean {
  assertIntegerInRange(gy, 1, 9999, "Gregorian year");
  return (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
}

export function getGregorianMonthDays(gy: number, gm: number): number {
  assertIntegerInRange(gy, 1, 9999, "Gregorian year");
  assertIntegerInRange(gm, 1, 12, "Gregorian month");
  if (gm === 2 && isGregorianLeapYear(gy)) {
    return 29;
  }
  return GREGORIAN_MONTH_DAYS[gm - 1] ?? 30;
}

export function isValidGregorianDate(
  gy: number,
  gm: number,
  gd: number,
): boolean {
  if (
    !Number.isInteger(gy) ||
    !Number.isInteger(gm) ||
    !Number.isInteger(gd) ||
    gy < 1 ||
    gy > 9999 ||
    gm < 1 ||
    gm > 12 ||
    gd < 1
  ) {
    return false;
  }
  return gd <= getGregorianMonthDays(gy, gm);
}

export function isJalaliLeapYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function getJalaliMonthDays(jy: number, jm: number): number {
  assertIntegerInRange(jy, JALALI_MIN_YEAR, JALALI_MAX_YEAR, "Jalali year");
  assertIntegerInRange(jm, 1, 12, "Jalali month");
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function isValidJalaliDate(jy: number, jm: number, jd: number): boolean {
  if (
    !Number.isInteger(jy) ||
    !Number.isInteger(jm) ||
    !Number.isInteger(jd) ||
    jy < JALALI_MIN_YEAR ||
    jy > JALALI_MAX_YEAR ||
    jm < 1 ||
    jm > 12 ||
    jd < 1
  ) {
    return false;
  }
  return jd <= getJalaliMonthDays(jy, jm);
}

export function toJalali(gy: number, gm: number, gd: number): JalaliDate {
  assertIntegerInRange(gy, 560, 3798, "Gregorian year");
  assertIntegerInRange(gm, 1, 12, "Gregorian month");
  assertIntegerInRange(gd, 1, getGregorianMonthDays(gy, gm), "Gregorian day");
  return jdnToJalali(gregorianToJdn(gy, gm, gd));
}

export function toGregorian(jy: number, jm: number, jd: number): GregorianDate {
  assertIntegerInRange(jy, JALALI_MIN_YEAR, JALALI_MAX_YEAR, "Jalali year");
  assertIntegerInRange(jm, 1, 12, "Jalali month");
  assertIntegerInRange(jd, 1, getJalaliMonthDays(jy, jm), "Jalali day");
  return jdnToGregorian(jalaliToJdn(jy, jm, jd));
}

/**
 * Returns JS day of week (0 = Sunday .. 6 = Saturday) for a valid Gregorian date.
 */
export function getGregorianDayOfWeek(
  gy: number,
  gm: number,
  gd: number,
): number {
  const jdn = gregorianToJdn(gy, gm, gd);
  return (((jdn + 1) % 7) + 7) % 7;
}

export function formatIsoDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, "0");
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(isoDate: string): GregorianDate {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) {
    throw new RangeError(`Invalid ISO date string: "${isoDate}" (expected YYYY-MM-DD)`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidGregorianDate(year, month, day)) {
    throw new RangeError(`Non-existent Gregorian date: "${isoDate}"`);
  }
  return { year, month, day };
}

export function isValidIsoDate(isoDate: string): boolean {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) return false;
  return isValidGregorianDate(
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  );
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  if (!Number.isInteger(days)) {
    throw new RangeError(`Expected integer days offset, got: ${String(days)}`);
  }
  const { year, month, day } = parseIsoDate(isoDate);
  const next = jdnToGregorian(gregorianToJdn(year, month, day) + days);
  return formatIsoDate(next.year, next.month, next.day);
}

export function compareIsoDates(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function toJalaliFromIsoDate(isoDate: string): JalaliDate {
  const { year, month, day } = parseIsoDate(isoDate);
  return toJalali(year, month, day);
}

export function toIsoDateFromJalali(
  jy: number,
  jm: number,
  jd: number,
): string {
  const { year, month, day } = toGregorian(jy, jm, jd);
  return formatIsoDate(year, month, day);
}
