/**
 * Jalali calendar formatting, digit conversion, and Saturday-first month grid helpers.
 */

import {
  formatIsoDate,
  getGregorianDayOfWeek,
  getJalaliMonthDays,
  isValidIsoDate,
  toGregorian,
  toJalaliFromIsoDate,
  type GregorianDate,
  type JalaliDate,
} from "./jalali";
import {
  DEFAULT_TIMEZONE,
  getLocalDateParts,
  type InstantInput,
} from "./timezone";

export const JALALI_MONTH_NAMES: readonly string[] = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

/** Indexed by JS Date dayOfWeek (0 = Sunday .. 6 = Saturday). */
export const JALALI_WEEKDAY_NAMES: readonly string[] = [
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنج‌شنبه",
  "جمعه",
  "شنبه",
];

/** Saturday-first 7-column calendar header labels matching DESIGN.md (`ش ی د س چ پ ج`). */
export const JALALI_WEEKDAY_SHORT_LABELS: readonly string[] = [
  "ش",
  "ی",
  "د",
  "س",
  "چ",
  "پ",
  "ج",
];

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_INDIC_DIGIT_OFFSET = 0x0660;
const PERSIAN_DIGIT_OFFSET = 0x06f0;

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/[0-9\u0660-\u0669]/g, (ch) => {
    const code = ch.charCodeAt(0);
    const digit =
      code >= ARABIC_INDIC_DIGIT_OFFSET
        ? code - ARABIC_INDIC_DIGIT_OFFSET
        : code - 48;
    return PERSIAN_DIGITS[digit] ?? ch;
  });
}

export function toLatinDigits(input: string): string {
  return input.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => {
    const code = ch.charCodeAt(0);
    const digit =
      code >= PERSIAN_DIGIT_OFFSET
        ? code - PERSIAN_DIGIT_OFFSET
        : code - ARABIC_INDIC_DIGIT_OFFSET;
    return String(digit);
  });
}

/**
 * Maps JS weekday (0 = Sunday .. 6 = Saturday) to Saturday-first column index (0 = ش .. 6 = ج).
 */
export function getJalaliWeekdayIndex(jsDayOfWeek: number): number {
  return (((jsDayOfWeek + 1) % 7) + 7) % 7;
}

export type JalaliDateFormatStyle =
  | "numeric"
  | "short"
  | "medium"
  | "long"
  | "full";

export interface FormatJalaliDateOptions {
  readonly style?: JalaliDateFormatStyle;
  readonly digits?: "persian" | "latin";
  readonly includeWeekday?: boolean;
  readonly includeTime?: boolean;
  readonly includeYear?: boolean;
}

export function formatJalaliDate(
  instantOrIso: InstantInput,
  timeZone: string = DEFAULT_TIMEZONE,
  opts: FormatJalaliDateOptions = {},
): string {
  const style = opts.style ?? "medium";
  const digits = opts.digits ?? "persian";
  const includeYear = opts.includeYear ?? style !== "short";

  let jalali: JalaliDate;
  let dayOfWeek: number;
  let hour: number | undefined;
  let minute: number | undefined;

  if (typeof instantOrIso === "string" && isValidIsoDate(instantOrIso)) {
    const [yStr, mStr, dStr] = instantOrIso.split("-");
    const gy = Number(yStr);
    const gm = Number(mStr);
    const gd = Number(dStr);
    jalali = toJalaliFromIsoDate(instantOrIso);
    dayOfWeek = getGregorianDayOfWeek(gy, gm, gd);
  } else {
    const parts = getLocalDateParts(instantOrIso, timeZone);
    jalali = {
      year: parts.jalaliYear,
      month: parts.jalaliMonth,
      day: parts.jalaliDay,
    };
    dayOfWeek = parts.dayOfWeek;
    hour = parts.hour;
    minute = parts.minute;
  }

  const monthName = JALALI_MONTH_NAMES[jalali.month - 1] ?? "";
  const weekdayName = JALALI_WEEKDAY_NAMES[dayOfWeek] ?? "";
  const showWeekday =
    opts.includeWeekday ?? (style === "long" || style === "full");

  let result: string;
  if (style === "numeric") {
    const y = String(jalali.year).padStart(4, "0");
    const m = String(jalali.month).padStart(2, "0");
    const d = String(jalali.day).padStart(2, "0");
    result = includeYear ? `${y}/${m}/${d}` : `${m}/${d}`;
  } else {
    const dateText = includeYear
      ? `${jalali.day} ${monthName} ${jalali.year}`
      : `${jalali.day} ${monthName}`;
    result = showWeekday ? `${weekdayName}، ${dateText}` : dateText;
  }

  if (opts.includeTime && hour !== undefined && minute !== undefined) {
    const hh = String(hour).padStart(2, "0");
    const mm = String(minute).padStart(2, "0");
    result = `${result}، ${hh}:${mm}`;
  }

  return digits === "persian" ? toPersianDigits(result) : result;
}

export interface JalaliMonthGridCell {
  readonly jalali: JalaliDate;
  readonly gregorian: GregorianDate;
  readonly isoDate: string;
  readonly jalaliIsoDate: string;
  readonly columnIndex: number; // 0 (ش / Saturday) .. 6 (ج / Friday)
  readonly dayOfWeek: number; // 0 (Sunday) .. 6 (Saturday)
  readonly isCurrentMonth: boolean;
  readonly isWeekend: boolean;
}

export interface JalaliMonthGrid {
  readonly year: number;
  readonly month: number;
  readonly monthName: string;
  readonly daysInMonth: number;
  readonly firstWeekdayColumn: number;
  readonly weekdayHeaders: readonly string[];
  readonly weeks: readonly (readonly JalaliMonthGridCell[])[];
  readonly cells: readonly JalaliMonthGridCell[];
}

export interface GetJalaliMonthGridOptions {
  readonly fixedSixWeeks?: boolean;
}

function buildGridCell(
  jy: number,
  jm: number,
  jd: number,
  isCurrentMonth: boolean,
): JalaliMonthGridCell {
  const gregorian = toGregorian(jy, jm, jd);
  const isoDate = formatIsoDate(gregorian.year, gregorian.month, gregorian.day);
  const jalaliIsoDate = formatIsoDate(jy, jm, jd);
  const dayOfWeek = getGregorianDayOfWeek(
    gregorian.year,
    gregorian.month,
    gregorian.day,
  );
  const columnIndex = getJalaliWeekdayIndex(dayOfWeek);

  return {
    jalali: { year: jy, month: jm, day: jd },
    gregorian,
    isoDate,
    jalaliIsoDate,
    columnIndex,
    dayOfWeek,
    isCurrentMonth,
    isWeekend: columnIndex === 6,
  };
}

export function getJalaliMonthGrid(
  jy: number,
  jm: number,
  options: GetJalaliMonthGridOptions = {},
): JalaliMonthGrid {
  const daysInMonth = getJalaliMonthDays(jy, jm);
  const firstGregorian = toGregorian(jy, jm, 1);
  const firstDayOfWeek = getGregorianDayOfWeek(
    firstGregorian.year,
    firstGregorian.month,
    firstGregorian.day,
  );
  const firstWeekdayColumn = getJalaliWeekdayIndex(firstDayOfWeek);

  const prevYear = jm === 1 ? jy - 1 : jy;
  const prevMonth = jm === 1 ? 12 : jm - 1;
  const prevMonthDays = getJalaliMonthDays(prevYear, prevMonth);

  const nextYear = jm === 12 ? jy + 1 : jy;
  const nextMonth = jm === 12 ? 1 : jm + 1;

  const cells: JalaliMonthGridCell[] = [];

  for (let i = firstWeekdayColumn - 1; i >= 0; i -= 1) {
    cells.push(buildGridCell(prevYear, prevMonth, prevMonthDays - i, false));
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(buildGridCell(jy, jm, day, true));
  }

  const targetTotal = options.fixedSixWeeks
    ? 42
    : Math.ceil(cells.length / 7) * 7;

  let trailingDay = 1;
  while (cells.length < targetTotal) {
    cells.push(buildGridCell(nextYear, nextMonth, trailingDay, false));
    trailingDay += 1;
  }

  const weeks: JalaliMonthGridCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  return {
    year: jy,
    month: jm,
    monthName: JALALI_MONTH_NAMES[jm - 1] ?? "",
    daysInMonth,
    firstWeekdayColumn,
    weekdayHeaders: JALALI_WEEKDAY_SHORT_LABELS,
    weeks,
    cells,
  };
}
