import { describe, expect, it } from "vitest";
import {
  type HabitCheckin,
  createActivityEntity,
  createHabitCheckinEntity,
} from "../entities";
import { InvariantViolationError, ValidationError } from "../errors";
import {
  MAX_HABIT_WINDOW_DAYS,
  assertCanRecordHabitCheckin,
  evaluateHabitDayStatus,
  evaluateHabitSummary,
  getHabitTodayIso,
  isHabitExpectedOnDate,
  isHabitScheduledOnDate,
  resolveHabitTimezone,
} from "../policies";

const USER_ID = "00000000-0000-4000-8000-000000000001";

function makeHabit(overrides: {
  id?: string;
  habitScheduleRule?: Record<string, unknown> | null;
  habitTimezone?: string | null;
  createdAt?: Date;
  completionState?: "open" | "completed" | "cancelled";
  archivedAt?: Date | null;
  deletedAt?: Date | null;
}) {
  const base = createActivityEntity({
    id: overrides.id ?? "habit-1",
    userId: USER_ID,
    type: "habit",
    title: "Daily Reading",
    habitScheduleRule: overrides.habitScheduleRule ?? null,
    habitTimezone: overrides.habitTimezone ?? null,
    now: overrides.createdAt ?? new Date("2026-12-01T08:00:00Z"),
  });
  return {
    ...base,
    completionState: overrides.completionState ?? base.completionState,
    archivedAt: overrides.archivedAt ?? null,
    deletedAt: overrides.deletedAt ?? null,
  };
}

function makeCheckin(
  occurrenceDate: string,
  isCompleted: boolean,
  overrides: Partial<HabitCheckin> = {},
): HabitCheckin {
  return {
    ...createHabitCheckinEntity({
      id: overrides.id ?? `chk-${occurrenceDate}`,
      userId: USER_ID,
      activityId: overrides.activityId ?? "habit-1",
      occurrenceDate,
      isCompleted,
      recordedValue: overrides.recordedValue ?? null,
      note: overrides.note ?? null,
      recordedAt: overrides.recordedAt ?? new Date("2026-12-10T10:00:00Z"),
      now: overrides.updatedAt ?? new Date("2026-12-10T10:00:00Z"),
    }),
    ...overrides,
  };
}

describe("Domain Habit Check-in Policy", () => {
  it("resolves habit_timezone with fallback & DEFAULT_TIMEZONE and shifts local day boundaries accurately", () => {
    const tehranHabit = makeHabit({ habitTimezone: "Asia/Tehran" });
    const nyHabit = makeHabit({ habitTimezone: "America/New_York" });
    const fallbackHabit = makeHabit({ habitTimezone: null });

    expect(resolveHabitTimezone(tehranHabit)).toBe("Asia/Tehran");
    expect(resolveHabitTimezone(fallbackHabit, "Europe/Berlin")).toBe(
      "Europe/Berlin",
    );
    expect(resolveHabitTimezone(fallbackHabit)).toBe("Asia/Tehran");

    expect(() =>
      resolveHabitTimezone(makeHabit({}), "Invalid/Zone"),
    ).toThrow(ValidationError);

    // At 2026-12-02T02:00:00Z:
    // - Asia/Tehran (+03:30) is 2026-12-02 05:30 -> 2026-12-02
    // - America/New_York (-05:00) is 2026-12-01 21:00 -> 2026-12-01
    const instant = new Date("2026-12-02T02:00:00Z");
    expect(getHabitTodayIso(tehranHabit, undefined, instant)).toBe(
      "2026-12-02",
    );
    expect(getHabitTodayIso(nyHabit, undefined, instant)).toBe("2026-12-01");
  });

  it("evaluates day statuses strictly as completed, missed, pending, or future (never skipped)", () => {
    const todayIso = "2026-12-10";

    expect(evaluateHabitDayStatus("2026-12-11", todayIso, null)).toBe("future");
    expect(evaluateHabitDayStatus("2026-12-10", todayIso, null)).toBe(
      "pending",
    );
    expect(evaluateHabitDayStatus("2026-12-09", todayIso, null)).toBe("missed");

    expect(
      evaluateHabitDayStatus(
        "2026-12-10",
        todayIso,
        makeCheckin("2026-12-10", true),
      ),
    ).toBe("completed");
    expect(
      evaluateHabitDayStatus(
        "2026-12-10",
        todayIso,
        makeCheckin("2026-12-10", false),
      ),
    ).toBe("missed");

    // Soft-deleted check-in is ignored
    expect(
      evaluateHabitDayStatus(
        "2026-12-10",
        todayIso,
        makeCheckin("2026-12-10", true, { deletedAt: new Date() }),
      ),
    ).toBe("pending");
  });

  it("validates habit eligibility, rejects future check-ins with FUTURE_CHECKIN_NOT_ALLOWED, and allows backfill + legacy completed rows", () => {
    const habit = makeHabit({ habitTimezone: "Asia/Tehran" });
    const todayIso = "2026-12-10";

    // Today & Backfill allowed
    expect(() =>
      assertCanRecordHabitCheckin(habit, "2026-12-10", todayIso, 20),
    ).not.toThrow();
    expect(() =>
      assertCanRecordHabitCheckin(habit, "2026-12-08", todayIso, 0),
    ).not.toThrow();

    // Legacy completed habit row still treated as active for check-ins
    const legacyHabit = makeHabit({ completionState: "completed" });
    expect(() =>
      assertCanRecordHabitCheckin(legacyHabit, "2026-12-10", todayIso),
    ).not.toThrow();

    // Future date rejected
    try {
      assertCanRecordHabitCheckin(habit, "2026-12-11", todayIso);
      expect.unreachable("Should throw FUTURE_CHECKIN_NOT_ALLOWED");
    } catch (err) {
      expect(err).toBeInstanceOf(InvariantViolationError);
      expect((err as InvariantViolationError).code).toBe(
        "FUTURE_CHECKIN_NOT_ALLOWED",
      );
    }

    // Negative / non-finite recordedValue rejected
    expect(() =>
      assertCanRecordHabitCheckin(habit, "2026-12-10", todayIso, -1),
    ).toThrow(ValidationError);
    expect(() =>
      assertCanRecordHabitCheckin(habit, "2026-12-10", todayIso, Number.NaN),
    ).toThrow(ValidationError);

    // Non-habit, cancelled, archived, soft-deleted rejected
    const todo = createActivityEntity({
      id: "todo-1",
      userId: USER_ID,
      type: "todo",
      title: "Todo",
      now: new Date("2026-12-01T08:00:00Z"),
    });
    expect(() =>
      assertCanRecordHabitCheckin(todo, "2026-12-10", todayIso),
    ).toThrow(InvariantViolationError);

    expect(() =>
      assertCanRecordHabitCheckin(
        makeHabit({ completionState: "cancelled" }),
        "2026-12-10",
        todayIso,
      ),
    ).toThrow(InvariantViolationError);
    expect(() =>
      assertCanRecordHabitCheckin(
        makeHabit({ archivedAt: new Date("2026-12-05T00:00:00Z") }),
        "2026-12-10",
        todayIso,
      ),
    ).toThrow(InvariantViolationError);
    expect(() =>
      assertCanRecordHabitCheckin(
        makeHabit({ deletedAt: new Date("2026-12-05T00:00:00Z") }),
        "2026-12-10",
        todayIso,
      ),
    ).toThrow(InvariantViolationError);
  });

  it("computes periodProgress accurately: new pending=0, completed today=100, missed yesterday + completed today=50, backfill fixes to 100", () => {
    const createdAt = new Date("2026-12-01T06:00:00Z"); // 2026-12-01 in Asia/Tehran
    const habit = makeHabit({ habitTimezone: "Asia/Tehran", createdAt });

    // Day 1 (2026-12-01): pending -> 0 (not penalized)
    const day1Pending = evaluateHabitSummary({
      habit,
      checkins: [],
      now: new Date("2026-12-01T12:00:00Z"),
    });
    expect(day1Pending.todayIso).toBe("2026-12-01");
    expect(day1Pending.todayStatus).toBe("pending");
    expect(day1Pending.periodProgress).toBe(0);
    expect(day1Pending.days).toHaveLength(14);

    // Day 1: completed today -> 100
    const day1Completed = evaluateHabitSummary({
      habit,
      checkins: [makeCheckin("2026-12-01", true)],
      now: new Date("2026-12-01T12:00:00Z"),
    });
    expect(day1Completed.todayStatus).toBe("completed");
    expect(day1Completed.periodProgress).toBe(100);
    expect(day1Completed.currentStreak).toBe(1);
    expect(day1Completed.bestStreak).toBe(1);

    // Day 2 (2026-12-02): missed yesterday + completed today -> 50
    const day2MissedYesterday = evaluateHabitSummary({
      habit,
      checkins: [makeCheckin("2026-12-02", true)],
      now: new Date("2026-12-02T12:00:00Z"),
    });
    expect(day2MissedYesterday.todayStatus).toBe("completed");
    expect(day2MissedYesterday.periodProgress).toBe(50);
    expect(day2MissedYesterday.currentStreak).toBe(1);

    // Backfill 2026-12-01 (recordedAt is Dec 2, occurrenceDate is Dec 1) -> fixes to 100!
    const day2Backfilled = evaluateHabitSummary({
      habit,
      checkins: [
        makeCheckin("2026-12-01", true, {
          recordedAt: new Date("2026-12-02T13:00:00Z"),
        }),
        makeCheckin("2026-12-02", true),
      ],
      now: new Date("2026-12-02T14:00:00Z"),
    });
    expect(day2Backfilled.periodProgress).toBe(100);
    expect(day2Backfilled.currentStreak).toBe(2);
    expect(day2Backfilled.bestStreak).toBe(2);
  });

  it("computes currentStreak (keeping active streak while today is pending) and bestStreak across >14 days", () => {
    const habit = makeHabit({
      habitTimezone: "Asia/Tehran",
      createdAt: new Date("2026-11-01T06:00:00Z"),
    });

    // Historical best streak of 5 days (Nov 10..14), plus ongoing streak of 3 days ending yesterday (Nov 27..29), today Nov 30 pending
    const checkins: HabitCheckin[] = [
      makeCheckin("2026-11-10", true),
      makeCheckin("2026-11-11", true),
      makeCheckin("2026-11-12", true),
      makeCheckin("2026-11-13", true),
      makeCheckin("2026-11-14", true),
      makeCheckin("2026-11-15", false),
      makeCheckin("2026-11-27", true),
      makeCheckin("2026-11-28", true),
      makeCheckin("2026-11-29", true),
    ];

    const pendingSummary = evaluateHabitSummary({
      habit,
      checkins,
      now: new Date("2026-11-30T10:00:00Z"),
      windowDays: 7,
    });

    expect(pendingSummary.todayStatus).toBe("pending");
    expect(pendingSummary.currentStreak).toBe(3);
    expect(pendingSummary.bestStreak).toBe(5);
    expect(pendingSummary.days).toHaveLength(7);
    expect(pendingSummary.completedCount).toBe(3);
    expect(pendingSummary.missedCount).toBe(3); // Nov 24, 25, 26 (Nov 30 is pending)

    // Marking today explicitly missed resets currentStreak to 0
    const missedTodaySummary = evaluateHabitSummary({
      habit,
      checkins: [...checkins, makeCheckin("2026-11-30", false)],
      now: new Date("2026-11-30T10:00:00Z"),
      windowDays: 7,
    });
    expect(missedTodaySummary.todayStatus).toBe("missed");
    expect(missedTodaySummary.currentStreak).toBe(0);
    expect(missedTodaySummary.bestStreak).toBe(5);
  });

  it("evaluates weekly & interval habitScheduleRule and pre-creation days as unscheduled (never missed)", () => {
    // 2026-11-28 is Saturday (6), 2026-11-29 Sun (0), 2026-11-30 Mon (1), 2026-12-01 Tue (2), 2026-12-02 Wed (3)
    const weeklyHabit = makeHabit({
      habitTimezone: "Asia/Tehran",
      createdAt: new Date("2026-11-28T06:00:00Z"),
      habitScheduleRule: {
        frequency: "weekly",
        daysOfWeek: ["sat", "mon", "wed"],
      },
    });

    expect(isHabitScheduledOnDate(weeklyHabit, "2026-11-28", "Asia/Tehran")).toBe(true);
    expect(isHabitScheduledOnDate(weeklyHabit, "2026-11-29", "Asia/Tehran")).toBe(false);
    expect(isHabitExpectedOnDate(weeklyHabit, "2026-11-27", "Asia/Tehran")).toBe(false); // pre-creation
    expect(isHabitExpectedOnDate(weeklyHabit, "2026-11-28", "Asia/Tehran")).toBe(true);

    // Support full names, numeric 0..6, and interval rules
    const numericWeekly = makeHabit({
      habitTimezone: "UTC",
      habitScheduleRule: { frequency: "weekdays", byWeekday: [0, "Wednesday"] },
    });
    expect(isHabitScheduledOnDate(numericWeekly, "2026-11-29", "UTC")).toBe(true); // Sun=0
    expect(isHabitScheduledOnDate(numericWeekly, "2026-12-02", "UTC")).toBe(true); // Wed
    expect(isHabitScheduledOnDate(numericWeekly, "2026-12-01", "UTC")).toBe(false); // Tue

    const intervalHabit = makeHabit({
      habitTimezone: "UTC",
      createdAt: new Date("2026-12-01T08:00:00Z"),
      habitScheduleRule: { frequency: "every_n_days", intervalDays: 3 },
    });
    expect(isHabitExpectedOnDate(intervalHabit, "2026-12-01", "UTC")).toBe(true);
    expect(isHabitExpectedOnDate(intervalHabit, "2026-12-02", "UTC")).toBe(false);
    expect(isHabitExpectedOnDate(intervalHabit, "2026-12-04", "UTC")).toBe(true);

    // Evaluate day statuses with habit context
    expect(
      evaluateHabitDayStatus("2026-11-27", "2026-12-03", null, {
        habit: weeklyHabit,
        effectiveTimezone: "Asia/Tehran",
      }),
    ).toBe("unscheduled"); // pre-creation
    expect(
      evaluateHabitDayStatus("2026-11-29", "2026-12-03", null, {
        habit: weeklyHabit,
        effectiveTimezone: "Asia/Tehran",
      }),
    ).toBe("unscheduled"); // off-day Sunday
    expect(
      evaluateHabitDayStatus(
        "2026-11-29",
        "2026-12-03",
        makeCheckin("2026-11-29", true),
        { habit: weeklyHabit, effectiveTimezone: "Asia/Tehran" },
      ),
    ).toBe("completed"); // explicit check-in takes precedence on off-day

    // 3-day-per-week habit: Sat Nov 28, Mon Nov 30, Wed Dec 2 completed; today Thu Dec 3 (off-day)
    const completedWeeklySummary = evaluateHabitSummary({
      habit: weeklyHabit,
      checkins: [
        makeCheckin("2026-11-28", true),
        makeCheckin("2026-11-30", true),
        makeCheckin("2026-12-02", true),
      ],
      now: new Date("2026-12-03T10:00:00Z"),
      windowDays: 10,
    });
    expect(completedWeeklySummary.todayStatus).toBe("unscheduled");
    expect(completedWeeklySummary.missedCount).toBe(0); // pre-creation & off-days are unscheduled, never missed!
    expect(completedWeeklySummary.completedCount).toBe(3);
    expect(completedWeeklySummary.currentStreak).toBe(3); // off-days preserve streak without inflating
    expect(completedWeeklySummary.bestStreak).toBe(3);
    expect(completedWeeklySummary.periodProgress).toBe(100);

    // Missing one scheduled day (Mon Nov 30) drops progress to 2/3 = 66.67% and resets streak to 1
    const missedMondaySummary = evaluateHabitSummary({
      habit: weeklyHabit,
      checkins: [
        makeCheckin("2026-11-28", true),
        makeCheckin("2026-12-02", true),
      ],
      now: new Date("2026-12-03T10:00:00Z"),
      windowDays: 10,
    });
    expect(missedMondaySummary.missedCount).toBe(1);
    expect(missedMondaySummary.currentStreak).toBe(1);
    expect(missedMondaySummary.bestStreak).toBe(1);
    expect(missedMondaySummary.periodProgress).toBe(66.67);

    // Bonus completion on off-day (Sun Nov 29) extends streak cleanly without breaking
    const bonusOffDaySummary = evaluateHabitSummary({
      habit: weeklyHabit,
      checkins: [
        makeCheckin("2026-11-28", true),
        makeCheckin("2026-11-29", true),
        makeCheckin("2026-11-30", true),
        makeCheckin("2026-12-02", true),
      ],
      now: new Date("2026-12-03T10:00:00Z"),
    });
    expect(bonusOffDaySummary.currentStreak).toBe(4);
    expect(bonusOffDaySummary.periodProgress).toBe(100);
  });

  it("enforces MAX_HABIT_WINDOW_DAYS = 90 and numeric(12,3) recordedValue bounds", () => {
    expect(MAX_HABIT_WINDOW_DAYS).toBe(90);
    const habit = makeHabit({
      habitTimezone: "Asia/Tehran",
      createdAt: new Date("2026-01-01T06:00:00Z"),
    });

    // numeric(12,3) accepted vs rejected in assertCanRecordHabitCheckin
    expect(() =>
      assertCanRecordHabitCheckin(habit, "2026-12-01", "2026-12-01", 999999999.999),
    ).not.toThrow();
    expect(() =>
      assertCanRecordHabitCheckin(habit, "2026-12-01", "2026-12-01", 12.345),
    ).not.toThrow();
    expect(() =>
      assertCanRecordHabitCheckin(habit, "2026-12-01", "2026-12-01", 1000000000),
    ).toThrow(ValidationError);
    expect(() =>
      assertCanRecordHabitCheckin(habit, "2026-12-01", "2026-12-01", 1.2345),
    ).toThrow(ValidationError);

    // 90 inclusive days accepted; 91 days rejected (explicit and single-sided fromDate)
    expect(() =>
      evaluateHabitSummary({
        habit,
        checkins: [],
        now: new Date("2026-12-01T10:00:00Z"),
        fromDate: "2026-09-03",
        toDate: "2026-12-01",
      }),
    ).not.toThrow();

    expect(() =>
      evaluateHabitSummary({
        habit,
        checkins: [],
        now: new Date("2026-12-01T10:00:00Z"),
        fromDate: "2026-09-02",
        toDate: "2026-12-01",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      evaluateHabitSummary({
        habit,
        checkins: [],
        now: new Date("2026-12-01T10:00:00Z"),
        fromDate: "2026-09-02", // single-sided fromDate > 90 days ago
      }),
    ).toThrow(ValidationError);

    expect(() =>
      evaluateHabitSummary({
        habit,
        checkins: [],
        now: new Date("2026-12-01T10:00:00Z"),
        windowDays: 91,
      }),
    ).toThrow(ValidationError);
  });
});
