import { describe, expect, it } from "vitest";
import {
  ApiClientError,
  type ActivityRecord,
  type HabitCheckinRecord,
  type HabitOverviewRecord,
} from "@/components/lib/api-client";
import {
  HABIT_DAY_STATUS_LABELS,
  getActivityTabCounts,
  getTodayProgressStats,
  isActivityInMyDay,
  parseHabitScheduleRule,
  resolveEffectiveHabitTimezone,
  resolveHabitTodayMutationTarget,
  translateTodayApiError,
} from "../today-helpers";

function makeActivity(overrides: Partial<ActivityRecord>): ActivityRecord {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    userId: "00000000-0000-4000-8000-000000000099",
    recurringGroupId: null,
    occurrenceKey: null,
    generatedByRuleVersion: null,
    isDetached: false,
    overriddenFields: [],
    type: "todo",
    title: "Test Activity",
    description: null,
    scheduledAt: null,
    dueAt: null,
    plannedForDate: null,
    isAllDay: false,
    isStarred: false,
    priority: 0,
    sortKey: "a0",
    estimatedDurationSeconds: null,
    completionState: "open",
    completedAt: null,
    habitScheduleRule: null,
    habitTimezone: null,
    habitMeasurement: null,
    habitTargetValue: null,
    habitTargetUnit: null,
    habitAdviceTime: null,
    archivedAt: null,
    deletedAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    clientModifiedAt: null,
    serverRevision: 1,
    ...overrides,
  };
}

function makeHabitOverview(
  habit: ActivityRecord,
  todayStatus: HabitOverviewRecord["todayStatus"],
): HabitOverviewRecord {
  return {
    habit,
    effectiveTimezone: habit.habitTimezone ?? "Asia/Tehran",
    todayIso: "2026-12-05",
    todayStatus,
    todayCheckin: null,
    days: [],
    currentStreak: todayStatus === "completed" ? 3 : 0,
    bestStreak: 5,
    completedCount: 3,
    missedCount: 1,
    periodProgress: 75,
  };
}

describe("today-helpers habit integration", () => {
  const todayIso = "2026-12-05";

  it("includes active habits in my_day even when plannedForDate is null", () => {
    const activeHabit = makeActivity({
      id: "habit-1",
      type: "habit",
      plannedForDate: null,
      completionState: "open",
    });
    const cancelledHabit = makeActivity({
      id: "habit-2",
      type: "habit",
      plannedForDate: null,
      completionState: "cancelled",
    });
    const unplannedTodo = makeActivity({
      id: "todo-1",
      type: "todo",
      plannedForDate: null,
      completionState: "open",
    });
    const todayTask = makeActivity({
      id: "task-1",
      type: "task",
      plannedForDate: todayIso,
      completionState: "completed",
    });

    expect(isActivityInMyDay(activeHabit, todayIso)).toBe(true);
    expect(isActivityInMyDay(cancelledHabit, todayIso)).toBe(false);
    expect(isActivityInMyDay(unplannedTodo, todayIso)).toBe(false);
    expect(isActivityInMyDay(todayTask, todayIso)).toBe(true);

    const counts = getActivityTabCounts(
      [activeHabit, cancelledHabit, unplannedTodo, todayTask],
      todayIso,
    );
    expect(counts.my_day).toBe(2);
    expect(counts.all_open).toBe(2);
  });

  it("computes Today progress stats using HabitOverviewRecord.todayStatus for habits", () => {
    const completedHabit = makeActivity({
      id: "habit-done",
      type: "habit",
      completionState: "open",
    });
    const pendingHabit = makeActivity({
      id: "habit-pending",
      type: "habit",
      completionState: "open",
    });
    const legacyCompletedHabitNotCheckedInToday = makeActivity({
      id: "habit-legacy",
      type: "habit",
      completionState: "completed",
    });
    const todayTodo = makeActivity({
      id: "todo-today",
      type: "todo",
      plannedForDate: todayIso,
      completionState: "completed",
    });

    const stats = getTodayProgressStats(
      [
        completedHabit,
        pendingHabit,
        legacyCompletedHabitNotCheckedInToday,
        todayTodo,
      ],
      todayIso,
      {
        [completedHabit.id]: makeHabitOverview(completedHabit, "completed"),
        [pendingHabit.id]: makeHabitOverview(pendingHabit, "pending"),
        [legacyCompletedHabitNotCheckedInToday.id]: makeHabitOverview(
          legacyCompletedHabitNotCheckedInToday,
          "pending",
        ),
      },
    );

    expect(stats.completedCount).toBe(2);
    expect(stats.totalCount).toBe(4);
    expect(stats.percentage).toBe(50);
  });

  it("translates Phase 2 habit check-in and lifecycle error codes into Persian", () => {
    expect(
      translateTodayApiError(
        new ApiClientError({
          code: "FUTURE_CHECKIN_NOT_ALLOWED",
          message: "future",
          status: 422,
        }),
      ).title,
    ).toContain("آینده");

    expect(
      translateTodayApiError(
        new ApiClientError({
          code: "DUPLICATE_CHECKIN",
          message: "dup",
          status: 409,
        }),
      ).shouldRefresh,
    ).toBe(true);

    expect(
      translateTodayApiError(
        new ApiClientError({
          code: "INVALID_LIFECYCLE_TRANSITION",
          message: "invalid",
          status: 422,
        }),
      ).title,
    ).toContain("مجاز نیست");
  });

  it("includes unscheduled status label and parses daily/weekly schedule rules", () => {
    expect(HABIT_DAY_STATUS_LABELS.unscheduled).toBe("خارج از برنامه");

    expect(parseHabitScheduleRule(null)).toEqual({
      mode: "daily",
      weekdays: [],
    });
    expect(parseHabitScheduleRule({ frequency: "daily" })).toEqual({
      mode: "daily",
      weekdays: [],
    });
    expect(
      parseHabitScheduleRule({ frequency: "weekly", weekdays: [3, 6, 1] }),
    ).toEqual({
      mode: "weekly",
      weekdays: [6, 1, 3],
    });
  });

  it("resolves liveTodayIso accurately across midnight in different timezones", () => {
    // 2026-12-05T21:00:00Z -> 2026-12-06 00:30 in Asia/Tehran, 2026-12-05 16:00 in America/New_York
    const utcInstant = new Date("2026-12-05T21:00:00.000Z");

    const tehranHabit = makeActivity({
      id: "habit-tehran",
      type: "habit",
      habitTimezone: "Asia/Tehran",
    });
    const nyHabit = makeActivity({
      id: "habit-ny",
      type: "habit",
      habitTimezone: "America/New_York",
    });

    const tehranTarget = resolveHabitTodayMutationTarget(
      tehranHabit,
      null,
      utcInstant,
      "UTC",
    );
    const nyTarget = resolveHabitTodayMutationTarget(
      nyHabit,
      null,
      utcInstant,
      "UTC",
    );

    expect(tehranTarget.effectiveTimezone).toBe("Asia/Tehran");
    expect(tehranTarget.liveTodayIso).toBe("2026-12-06");
    expect(nyTarget.effectiveTimezone).toBe("America/New_York");
    expect(nyTarget.liveTodayIso).toBe("2026-12-05");

    expect(
      resolveEffectiveHabitTimezone(
        makeActivity({ type: "habit", habitTimezone: null }),
        null,
        "Europe/Berlin",
      ),
    ).toBe("Europe/Berlin");
  });

  it("never targets yesterday's check-in when habit overview is stale across midnight", () => {
    const habit = makeActivity({
      id: "habit-midnight",
      type: "habit",
      habitTimezone: "Asia/Tehran",
    });
    const yesterdayCheckin: HabitCheckinRecord = {
      id: "00000000-0000-4000-8000-000000000777",
      userId: habit.userId,
      activityId: habit.id,
      occurrenceDate: "2026-12-05",
      isCompleted: true,
      recordedValue: 1,
      note: "دیروز انجام شد",
      recordedAt: "2026-12-05T18:00:00.000Z",
      clientRecordedAt: "2026-12-05T18:00:00.000Z",
      deletedAt: null,
      updatedAt: "2026-12-05T18:00:00.000Z",
      serverRevision: 9,
    };
    const staleOverview: HabitOverviewRecord = {
      ...makeHabitOverview(habit, "completed"),
      todayIso: "2026-12-05",
      todayStatus: "completed",
      todayCheckin: yesterdayCheckin,
      days: [
        {
          occurrenceDate: "2026-12-05",
          status: "completed",
          checkin: yesterdayCheckin,
        },
      ],
    };

    // After midnight in Asia/Tehran (2026-12-06 00:30 local)
    const afterMidnight = new Date("2026-12-05T21:00:00.000Z");
    const target = resolveHabitTodayMutationTarget(
      habit,
      staleOverview,
      afterMidnight,
    );

    expect(target.liveTodayIso).toBe("2026-12-06");
    expect(target.hasStaleOverview).toBe(true);
    expect(target.existingTodayCheckin).toBeNull();
    expect(target.liveTodayStatus).toBeNull();
  });
});
