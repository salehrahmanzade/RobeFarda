import { describe, expect, it } from "vitest";
import { createActivityEntity } from "../entities";
import { InvariantViolationError } from "../errors";
import {
  assertActivityTypeImmutable,
  buildConvertedActivityDraft,
} from "../policies";

const t0 = new Date("2026-12-01T08:00:00Z");
const t1 = new Date("2026-12-01T12:00:00Z");

describe("Activity type immutability & controlled conversion", () => {
  it("allows undefined or matching requestedType and rejects mismatched type with IMMUTABLE_TYPE_VIOLATION", () => {
    expect(() => assertActivityTypeImmutable("task", undefined)).not.toThrow();
    expect(() => assertActivityTypeImmutable("task", "task")).not.toThrow();
    expect(() => assertActivityTypeImmutable("habit", "habit")).not.toThrow();

    try {
      assertActivityTypeImmutable("habit", "task");
      expect.unreachable("Should throw IMMUTABLE_TYPE_VIOLATION");
    } catch (err) {
      expect(err).toBeInstanceOf(InvariantViolationError);
      expect((err as InvariantViolationError).code).toBe(
        "IMMUTABLE_TYPE_VIOLATION",
      );
      expect((err as InvariantViolationError).httpStatus).toBe(422);
      expect((err as InvariantViolationError).details).toEqual({
        existingType: "habit",
        requestedType: "task",
      });
    }
  });

  it("converts a recurring task into a habit while resetting recurringGroupId = null and preserving safe fields", () => {
    const recurringTask = createActivityEntity({
      id: "act-task-1",
      userId: "user-1",
      type: "task",
      title: "Morning run",
      description: "5km outdoor run",
      recurringGroupId: "grp-1",
      occurrenceKey: "2026-12-01T07:00",
      generatedByRuleVersion: 2,
      isDetached: true,
      overriddenFields: ["title"],
      plannedForDate: "2026-12-01",
      isStarred: true,
      priority: 2,
      estimatedDurationSeconds: 1800,
      now: t0,
    });

    const converted = buildConvertedActivityDraft(
      recurringTask,
      "habit",
      "act-habit-2",
      t1,
    );

    expect(converted.id).toBe("act-habit-2");
    expect(converted.type).toBe("habit");
    expect(converted.userId).toBe("user-1");
    expect(converted.title).toBe("Morning run");
    expect(converted.description).toBe("5km outdoor run");
    expect(converted.plannedForDate).toBe("2026-12-01");
    expect(converted.isStarred).toBe(true);
    expect(converted.priority).toBe(2);
    expect(converted.estimatedDurationSeconds).toBe(1800);

    // Recurrence linkage MUST be reset for habits
    expect(converted.recurringGroupId).toBeNull();
    expect(converted.occurrenceKey).toBeNull();
    expect(converted.generatedByRuleVersion).toBeNull();
    expect(converted.isDetached).toBe(false);
    expect(converted.overriddenFields).toEqual([]);
    expect(converted.completionState).toBe("open");
    expect(converted.completedAt).toBeNull();
    expect(converted.serverRevision).toBe(1);
    expect(converted.createdAt).toBe(t1);
    expect(converted.updatedAt).toBe(t1);
  });

  it("resets completionState='open' and completedAt=null when converting a completed task to a habit", () => {
    const completedTask = createActivityEntity({
      id: "act-done-task",
      userId: "user-1",
      type: "task",
      title: "Meditate",
      completionState: "completed",
      completedAt: t0,
      now: t0,
    });

    const converted = buildConvertedActivityDraft(
      completedTask,
      "habit",
      "act-habit-3",
      t1,
    );

    expect(converted.type).toBe("habit");
    expect(converted.completionState).toBe("open");
    expect(converted.completedAt).toBeNull();
  });

  it("clears incompatible habit-only fields when converting away from habit", () => {
    const habit = createActivityEntity({
      id: "act-habit-1",
      userId: "user-1",
      type: "habit",
      title: "Read 20 pages",
      habitScheduleRule: { frequency: "daily" },
      habitTimezone: "Asia/Tehran",
      habitMeasurement: "quantity",
      habitTargetValue: 20,
      habitTargetUnit: "pages",
      habitAdviceTime: "21:00:00",
      now: t0,
    });

    const converted = buildConvertedActivityDraft(
      habit,
      "todo",
      "act-todo-2",
      t1,
    );

    expect(converted.type).toBe("todo");
    expect(converted.title).toBe("Read 20 pages");
    expect(converted.recurringGroupId).toBeNull();
    expect(converted.habitScheduleRule).toBeNull();
    expect(converted.habitTimezone).toBeNull();
    expect(converted.habitMeasurement).toBeNull();
    expect(converted.habitTargetValue).toBeNull();
    expect(converted.habitTargetUnit).toBeNull();
    expect(converted.habitAdviceTime).toBeNull();
  });

  it("rejects converting a soft-deleted activity", () => {
    const deleted = {
      ...createActivityEntity({
        id: "act-del-1",
        userId: "user-1",
        type: "todo",
        title: "Deleted",
        now: t0,
      }),
      deletedAt: t0,
    };

    expect(() =>
      buildConvertedActivityDraft(deleted, "task", "act-new", t1),
    ).toThrow(InvariantViolationError);
  });
});
