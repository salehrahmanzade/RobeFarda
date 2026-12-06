import { describe, expect, it } from "vitest";
import {
  blockInstant, jalaliDateInput, parseJalaliDateInput, placeTimelineEntries,
  type TimelineEntry,
} from "../planner-helpers";

describe("Planner calendar and timeline helpers", () => {
  it("accepts Persian digits, validates Jalali leap dates and round-trips a local day", () => {
    expect(parseJalaliDateInput("۱۴۰۳/۱۲/۳۰")).toBe("2025-03-20");
    expect(parseJalaliDateInput("۱۴۰۴/۱۲/۳۰")).toBeNull();
    expect(parseJalaliDateInput(jalaliDateInput("2026-11-01"))).toBe("2026-11-01");
  });

  it("rejects missing DST times and picks an unambiguous day boundary for all-day reservations", () => {
    expect(() => blockInstant("2026-03-08", "02:30", "America/New_York", false)).toThrow();
    expect(blockInstant("2026-11-01", "01:30", "America/New_York", false).toISOString()).toBe("2026-11-01T05:30:00.000Z");
    expect(blockInstant("2026-11-01", "", "America/New_York", true).toISOString()).toBe("2026-11-01T04:00:00.000Z");
  });

  it("keeps visually overlapping timed markers in separate lanes", () => {
    const makeEntry = (id: string, start: number, end: number): TimelineEntry => ({
      kind: "activity", start, end,
      activity: {
        id, title: id, isAllDay: false, dueAt: null, plannedForDate: null, recurringGroupId: null,
        scheduledAt: new Date(start).toISOString(), completionState: "open",
      },
    });
    expect(placeTimelineEntries([
      makeEntry("a", 0, 2_000),
      makeEntry("b", 1_000, 3_000),
      makeEntry("c", 1_800_000, 1_900_000),
    ]).map(({ lane }) => lane)).toEqual([0, 1, 0]);
  });
});
