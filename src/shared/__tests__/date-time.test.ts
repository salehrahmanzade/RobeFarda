import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  JALALI_WEEKDAY_SHORT_LABELS,
  addDaysToIsoDate,
  dominantDir,
  formatIsoDate,
  formatJalaliDate,
  formatLocalIsoDate,
  getJalaliMonthDays,
  getJalaliMonthGrid,
  getLocalDateParts,
  getLocalDayBoundsUtc,
  inputDir,
  isJalaliLeapYear,
  isRtlText,
  isValidIanaTimeZone,
  toGregorian,
  toJalali,
  toLatinDigits,
  toPersianDigits,
} from "../date-time";

function getIntlPersianParts(
  gy: number,
  gm: number,
  gd: number,
): { year: number; month: number; day: number } {
  const fmt = new Intl.DateTimeFormat("en-US-u-ca-persian", {
    timeZone: "UTC",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const parts = fmt.formatToParts(new Date(Date.UTC(gy, gm - 1, gd)));
  let year = 0;
  let month = 0;
  let day = 0;
  for (const part of parts) {
    if (part.type === "year") year = Number(part.value);
    if (part.type === "month") month = Number(part.value);
    if (part.type === "day") day = Number(part.value);
  }
  return { year, month, day };
}

describe("Jalali <-> Gregorian calendar conversion", () => {
  it("matches Intl Persian calendar and round-trips across 2,560 consecutive days (2020..2027)", () => {
    const startMs = Date.UTC(2020, 0, 1);
    const totalDays = 2560;

    for (let offset = 0; offset < totalDays; offset += 1) {
      const dt = new Date(startMs + offset * 86_400_000);
      const gy = dt.getUTCFullYear();
      const gm = dt.getUTCMonth() + 1;
      const gd = dt.getUTCDate();

      const jalali = toJalali(gy, gm, gd);
      const intlJalali = getIntlPersianParts(gy, gm, gd);
      expect(jalali).toEqual(intlJalali);

      const roundTrip = toGregorian(jalali.year, jalali.month, jalali.day);
      expect(roundTrip).toEqual({ year: gy, month: gm, day: gd });
    }
  });

  it("handles critical Jalali leap years (1399 leap, 1403 leap, 1404 common, 1408 leap)", () => {
    expect(isJalaliLeapYear(1399)).toBe(true);
    expect(isJalaliLeapYear(1400)).toBe(false);
    expect(isJalaliLeapYear(1402)).toBe(false);
    expect(isJalaliLeapYear(1403)).toBe(true);
    expect(isJalaliLeapYear(1404)).toBe(false);
    expect(isJalaliLeapYear(1408)).toBe(true);

    expect(getJalaliMonthDays(1399, 12)).toBe(30);
    expect(getJalaliMonthDays(1403, 1)).toBe(31);
    expect(getJalaliMonthDays(1403, 7)).toBe(30);
    expect(getJalaliMonthDays(1403, 12)).toBe(30);
    expect(getJalaliMonthDays(1404, 12)).toBe(29);
    expect(getJalaliMonthDays(1408, 12)).toBe(30);

    // 1403-12-30 <-> 2025-03-20, 1404-01-01 <-> 2025-03-21
    expect(toGregorian(1403, 12, 30)).toEqual({ year: 2025, month: 3, day: 20 });
    expect(toGregorian(1404, 1, 1)).toEqual({ year: 2025, month: 3, day: 21 });
    expect(toGregorian(1408, 12, 30)).toEqual({ year: 2030, month: 3, day: 20 });

    // 30 Esfand does not exist in common year 1404
    expect(() => toGregorian(1404, 12, 30)).toThrow(RangeError);
    // Non-existent Gregorian leap day
    expect(() => toJalali(2025, 2, 29)).toThrow(RangeError);
  });
});

describe("IANA timezone engine (Asia/Tehran & America/New_York)", () => {
  it("validates IANA timezones and exposes Asia/Tehran default", () => {
    expect(DEFAULT_TIMEZONE).toBe("Asia/Tehran");
    expect(isValidIanaTimeZone("Asia/Tehran")).toBe(true);
    expect(isValidIanaTimeZone("America/New_York")).toBe(true);
    expect(isValidIanaTimeZone("UTC")).toBe(true);

    expect(isValidIanaTimeZone("")).toBe(false);
    expect(isValidIanaTimeZone("Invalid/Zone")).toBe(false);
    expect(isValidIanaTimeZone("+03:30")).toBe(false);
    expect(isValidIanaTimeZone("GMT+3")).toBe(false);
  });

  it("computes local Gregorian and Jalali date parts across timezone boundaries", () => {
    // 2024-03-19T20:30:00Z is 2024-03-20 00:00:00 (Nowruz 1403-01-01) in Asia/Tehran (+03:30),
    // but still 2024-03-19 16:30:00 in America/New_York (-04:00).
    const nowruzInstant = new Date("2024-03-19T20:30:00.000Z");

    const tehranParts = getLocalDateParts(nowruzInstant, "Asia/Tehran");
    expect(tehranParts).toMatchObject({
      year: 2024,
      month: 3,
      day: 20,
      hour: 0,
      minute: 0,
      second: 0,
      dayOfWeek: 3, // Wednesday
      jalaliYear: 1403,
      jalaliMonth: 1,
      jalaliDay: 1,
      isoDate: "2024-03-20",
      timeZone: "Asia/Tehran",
    });
    expect(formatLocalIsoDate("2024-03-19T20:29:59.000Z", "Asia/Tehran")).toBe(
      "2024-03-19",
    );

    const nyParts = getLocalDateParts(nowruzInstant, "America/New_York");
    expect(nyParts).toMatchObject({
      year: 2024,
      month: 3,
      day: 19,
      hour: 16,
      minute: 30,
      second: 0,
      isoDate: "2024-03-19",
      jalaliYear: 1402,
      jalaliMonth: 12,
      jalaliDay: 29,
    });
  });

  it("calculates exact UTC day bounds including historical Tehran midnight DST and NY DST", () => {
    // Modern Asia/Tehran (+03:30)
    const tehranNormal = getLocalDayBoundsUtc("2024-06-15", "Asia/Tehran");
    expect(tehranNormal.startUtc.toISOString()).toBe("2024-06-14T20:30:00.000Z");
    expect(tehranNormal.endUtc.toISOString()).toBe("2024-06-15T20:30:00.000Z");
    expect(
      tehranNormal.endUtc.getTime() - tehranNormal.startUtc.getTime(),
    ).toBe(24 * 3_600_000);

    // Historical Asia/Tehran spring-forward at midnight on 2022-03-22 (23h day)
    const tehranDstStart = getLocalDayBoundsUtc("2022-03-22", "Asia/Tehran");
    expect(tehranDstStart.startUtc.toISOString()).toBe("2022-03-21T20:30:00.000Z");
    expect(tehranDstStart.endUtc.toISOString()).toBe("2022-03-22T19:30:00.000Z");
    expect(
      tehranDstStart.endUtc.getTime() - tehranDstStart.startUtc.getTime(),
    ).toBe(23 * 3_600_000);

    // Historical Asia/Tehran fall-back at midnight ending 2022-09-21 (25h day)
    const tehranDstEnd = getLocalDayBoundsUtc("2022-09-21", "Asia/Tehran");
    expect(tehranDstEnd.startUtc.toISOString()).toBe("2022-09-20T19:30:00.000Z");
    expect(tehranDstEnd.endUtc.toISOString()).toBe("2022-09-21T20:30:00.000Z");
    expect(
      tehranDstEnd.endUtc.getTime() - tehranDstEnd.startUtc.getTime(),
    ).toBe(25 * 3_600_000);

    // America/New_York spring forward 2024-03-10 (23h day)
    const nySpring = getLocalDayBoundsUtc("2024-03-10", "America/New_York");
    expect(nySpring.startUtc.toISOString()).toBe("2024-03-10T05:00:00.000Z");
    expect(nySpring.endUtc.toISOString()).toBe("2024-03-11T04:00:00.000Z");
    expect(nySpring.endUtc.getTime() - nySpring.startUtc.getTime()).toBe(
      23 * 3_600_000,
    );

    // America/New_York fall back 2024-11-03 (25h day)
    const nyFall = getLocalDayBoundsUtc("2024-11-03", "America/New_York");
    expect(nyFall.startUtc.toISOString()).toBe("2024-11-03T04:00:00.000Z");
    expect(nyFall.endUtc.toISOString()).toBe("2024-11-04T05:00:00.000Z");
    expect(nyFall.endUtc.getTime() - nyFall.startUtc.getTime()).toBe(
      25 * 3_600_000,
    );
  });
});

describe("Jalali UI formatting, Saturday-first month grid, digits, and RTL helpers", () => {
  it("builds Saturday-first 7-column Jalali month grid across year & leap boundaries", () => {
    const grid = getJalaliMonthGrid(1403, 1);
    expect(grid.weekdayHeaders).toEqual(JALALI_WEEKDAY_SHORT_LABELS);
    expect(grid.weekdayHeaders).toEqual(["ش", "ی", "د", "س", "چ", "پ", "ج"]);
    expect(grid.monthName).toBe("فروردین");
    expect(grid.daysInMonth).toBe(31);
    // 1403-01-01 = 2024-03-20 (Wednesday -> index 4 in [ش, ی, د, س, چ, پ, ج])
    expect(grid.firstWeekdayColumn).toBe(4);
    expect(grid.weeks.every((week) => week.length === 7)).toBe(true);

    const currentMonthCells = grid.cells.filter((cell) => cell.isCurrentMonth);
    expect(currentMonthCells).toHaveLength(31);
    expect(currentMonthCells[0]).toMatchObject({
      jalali: { year: 1403, month: 1, day: 1 },
      isoDate: "2024-03-20",
      columnIndex: 4,
    });
    // Leading padding comes from Esfand 1402 (common year, 29 days)
    expect(grid.cells[0]?.jalali).toEqual({ year: 1402, month: 12, day: 26 });

    // Every consecutive cell advances by exactly 1 Gregorian day
    for (let i = 1; i < grid.cells.length; i += 1) {
      expect(grid.cells[i]?.isoDate).toBe(
        addDaysToIsoDate(grid.cells[i - 1]!.isoDate, 1),
      );
    }

    // Esfand 1403 (leap) has 30 days and rolls into 1404-01-01; fixedSixWeeks pads to 42
    const esfand1403 = getJalaliMonthGrid(1403, 12, { fixedSixWeeks: true });
    expect(esfand1403.weeks).toHaveLength(6);
    expect(esfand1403.cells).toHaveLength(42);
    expect(esfand1403.cells.filter((c) => c.isCurrentMonth)).toHaveLength(30);

    // Farvardin 1404 rolls back into Esfand 1403 (30 days!)
    const farvardin1404 = getJalaliMonthGrid(1404, 1);
    expect(farvardin1404.cells.find((c) => c.isCurrentMonth)?.columnIndex).toBe(
      6, // Friday 2025-03-21
    );
    expect(farvardin1404.cells[5]?.jalali).toEqual({
      year: 1403,
      month: 12,
      day: 30,
    });
    expect(formatIsoDate(2025, 3, 20)).toBe("2025-03-20");
  });

  it("formats Jalali dates in Persian/Latin digits without shifting calendar ISO dates", () => {
    expect(formatJalaliDate("2024-03-20", "America/New_York")).toBe(
      "۱ فروردین ۱۴۰۳",
    );
    expect(
      formatJalaliDate("2024-03-20", "Asia/Tehran", {
        style: "numeric",
        digits: "latin",
      }),
    ).toBe("1403/01/01");
    expect(
      formatJalaliDate("2024-03-20", "Asia/Tehran", { style: "short" }),
    ).toBe("۱ فروردین");
    expect(
      formatJalaliDate("2024-03-20T20:45:00Z", "Asia/Tehran", {
        style: "long",
        includeTime: true,
      }),
    ).toBe("پنج‌شنبه، ۲ فروردین ۱۴۰۳، ۰۰:۱۵");
  });

  it("converts Persian/Arabic-Indic and Latin digits cleanly", () => {
    expect(toPersianDigits("1403/01/09 - ١٢")).toBe("۱۴۰۳/۰۱/۰۹ - ۱۲");
    expect(toLatinDigits("۱۴۰۳/۰۱/۰۹ - ١٢٣")).toBe("1403/01/09 - 123");
  });

  it("detects RTL text and dominant direction cleanly", () => {
    expect(isRtlText("سلام")).toBe(true);
    expect(isRtlText("LifeOS")).toBe(false);
    expect(dominantDir("LifeOS برنامه مدیریت زندگی شخصی")).toBe("rtl");
    expect(dominantDir("LifeOS Goal Engine سلام")).toBe("ltr");
    expect(dominantDir("1403/01/01")).toBeNull();
    expect(dominantDir("سلام hello")).toBe("ltr"); // 4 rtl vs 5 ltr
    expect(dominantDir("ابج def")).toBeNull(); // 3 vs 3 tie
    expect(inputDir("", "fa")).toBe("rtl");
    expect(inputDir("", "en")).toBe("ltr");
    expect(inputDir("test", "fa")).toBe("auto");
  });
});
