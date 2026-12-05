import { describe, expect, it } from "vitest";
import type {
  HabitCheckinRecord,
  HabitDaySummaryRecord,
} from "@/components/lib/api-client";
import { MAX_HABIT_RECORDED_VALUE } from "@/shared/contracts";
import {
  getBackfillFormStateForDate,
  validateHabitRecordedValueInput,
} from "../habit-backfill-form";

function makeCheckin(
  overrides: Partial<HabitCheckinRecord>,
): HabitCheckinRecord {
  return {
    id: "00000000-0000-4000-8000-000000000101",
    userId: "00000000-0000-4000-8000-000000000099",
    activityId: "00000000-0000-4000-8000-000000000001",
    occurrenceDate: "2026-12-04",
    isCompleted: true,
    recordedValue: null,
    note: null,
    recordedAt: "2026-12-04T12:00:00.000Z",
    clientRecordedAt: "2026-12-04T12:00:00.000Z",
    deletedAt: null,
    updatedAt: "2026-12-04T12:00:00.000Z",
    serverRevision: 1,
    ...overrides,
  };
}

describe("habit-backfill-form", () => {
  it("resets stale recordedValue, note, and isCompleted when switching from a populated date to an empty date", () => {
    const populatedDay1 = makeCheckin({
      id: "00000000-0000-4000-8000-000000000101",
      occurrenceDate: "2026-12-04",
      isCompleted: false,
      recordedValue: 15.5,
      note: "تمرین نصفه‌کاره",
    });
    const populatedDay2 = makeCheckin({
      id: "00000000-0000-4000-8000-000000000102",
      occurrenceDate: "2026-12-02",
      isCompleted: true,
      recordedValue: 42,
      note: "کامل انجام شد",
    });

    const days: readonly HabitDaySummaryRecord[] = [
      {
        occurrenceDate: "2026-12-02",
        status: "completed",
        checkin: populatedDay2,
      },
      {
        occurrenceDate: "2026-12-03",
        status: "missed",
        checkin: null,
      },
      {
        occurrenceDate: "2026-12-04",
        status: "missed",
        checkin: populatedDay1,
      },
    ];

    const stateForDay1 = getBackfillFormStateForDate(days, "2026-12-04");
    expect(stateForDay1).toEqual({
      occurrenceDate: "2026-12-04",
      isCompleted: false,
      recordedValue: "15.5",
      note: "تمرین نصفه‌کاره",
    });

    const stateForEmptyDay = getBackfillFormStateForDate(days, "2026-12-03");
    expect(stateForEmptyDay).toEqual({
      occurrenceDate: "2026-12-03",
      isCompleted: true,
      recordedValue: "",
      note: "",
    });

    const stateForDay2 = getBackfillFormStateForDate(days, "2026-12-02");
    expect(stateForDay2).toEqual({
      occurrenceDate: "2026-12-02",
      isCompleted: true,
      recordedValue: "42",
      note: "کامل انجام شد",
    });
  });

  it("validates recordedValue against numeric(12,3) bounds and decimal precision", () => {
    expect(validateHabitRecordedValueInput("")).toEqual({
      ok: true,
      value: null,
    });
    expect(validateHabitRecordedValueInput("   ")).toEqual({
      ok: true,
      value: null,
    });
    expect(validateHabitRecordedValueInput("0")).toEqual({
      ok: true,
      value: 0,
    });
    expect(validateHabitRecordedValueInput("12.345")).toEqual({
      ok: true,
      value: 12.345,
    });
    expect(
      validateHabitRecordedValueInput(String(MAX_HABIT_RECORDED_VALUE)),
    ).toEqual({
      ok: true,
      value: MAX_HABIT_RECORDED_VALUE,
    });

    const negResult = validateHabitRecordedValueInput("-0.001");
    expect(negResult.ok).toBe(false);

    const tooLargeResult = validateHabitRecordedValueInput("1000000000");
    expect(tooLargeResult.ok).toBe(false);

    const tooManyDecimals = validateHabitRecordedValueInput("12.3456");
    expect(tooManyDecimals.ok).toBe(false);

    const tinyDecimal = validateHabitRecordedValueInput("0.0001");
    expect(tinyDecimal.ok).toBe(false);

    const nonNumeric = validateHabitRecordedValueInput("abc");
    expect(nonNumeric.ok).toBe(false);

    const nonFinite = validateHabitRecordedValueInput("Infinity");
    expect(nonFinite.ok).toBe(false);
  });
});
