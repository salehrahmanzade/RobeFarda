import { beforeEach, describe, expect, it } from "vitest";
import { createActivityEntity } from "../../domain/entities";
import {
  ConflictError,
  InvariantViolationError,
  NotFoundError,
  ValidationError,
} from "../../domain/errors";
import {
  type UseCaseDeps,
  createActivity,
  deleteHabitCheckin,
  listHabitCheckins,
  listHabitsOverview,
  recordHabitCheckin,
  restoreHabitCheckin,
  updateActivity,
} from "../index";
import { InMemoryUnitOfWork } from "./in-memory-uow";

const USER_A = "00000000-0000-4000-8000-000000000001";
const USER_B = "00000000-0000-4000-8000-000000000002";

function makeDeterministicDeps(uow: InMemoryUnitOfWork): {
  deps: UseCaseDeps;
  setClock: (iso: string) => void;
  advanceClock: (ms: number) => void;
} {
  let idCounter = 1;
  let currentTime = new Date("2026-12-01T10:00:00.000Z").getTime();

  const deps: UseCaseDeps = {
    uow,
    idGenerator: () => {
      const hex = idCounter.toString(16).padStart(12, "0");
      idCounter += 1;
      return `22222222-2222-4222-8222-${hex}`;
    },
    now: () => new Date(currentTime),
  };

  return {
    deps,
    setClock: (iso: string) => {
      currentTime = new Date(iso).getTime();
    },
    advanceClock: (ms: number) => {
      currentTime += ms;
    },
  };
}

describe("Habit Check-ins Application Use Cases", () => {
  let uow: InMemoryUnitOfWork;
  let deps: UseCaseDeps;
  let setClock: (iso: string) => void;
  let advanceClock: (ms: number) => void;

  beforeEach(() => {
    uow = new InMemoryUnitOfWork();
    const setup = makeDeterministicDeps(uow);
    deps = setup.deps;
    setClock = setup.setClock;
    advanceClock = setup.advanceClock;
  });

  it("rejects setting completionState: 'completed' on habits in createActivity & updateActivity, while allowing normalizing legacy completed habits", async () => {
    await expect(
      createActivity(deps, USER_A, {
        title: "Legacy attempt",
        type: "habit",
        completionState: "completed",
      }),
    ).rejects.toMatchObject({
      code: "INVALID_LIFECYCLE_TRANSITION",
      httpStatus: 422,
    });

    const habit = await createActivity(deps, USER_A, {
      title: "Morning Hydration",
      type: "habit",
      habitTimezone: "Asia/Tehran",
    });

    await expect(
      updateActivity(deps, USER_A, habit.id, {
        completionState: "completed",
        baseServerRevision: 1,
      }),
    ).rejects.toMatchObject({
      code: "INVALID_LIFECYCLE_TRANSITION",
      httpStatus: 422,
    });

    // Seed a legacy DB habit row that already has completionState: 'completed'
    const legacyId = "33333333-3333-4333-8333-000000000001";
    const baseEntity = createActivityEntity({
      id: legacyId,
      userId: USER_A,
      type: "habit",
      title: "Legacy Completed Habit",
      habitTimezone: "Asia/Tehran",
      now: new Date("2026-12-01T08:00:00Z"),
    });
    await uow.execute((repos) =>
      repos.activities.create({
        ...baseEntity,
        completionState: "completed",
        completedAt: new Date("2026-12-01T09:00:00Z"),
      }),
    );

    // Updating a legacy row to 'open' succeeds and clears completedAt
    const normalized = await updateActivity(deps, USER_A, legacyId, {
      completionState: "open",
      baseServerRevision: 1,
    });
    expect(normalized.completionState).toBe("open");
    expect(normalized.completedAt).toBeNull();

    // Still cannot set a legacy row back to 'completed'
    await expect(
      updateActivity(deps, USER_A, legacyId, {
        completionState: "completed",
        baseServerRevision: 2,
      }),
    ).rejects.toBeInstanceOf(InvariantViolationError);
  });

  it("supports recordHabitCheckin create, backfill (occurrenceDate != recordedAt), and upsert-update with change_log entries", async () => {
    const habit = await createActivity(deps, USER_A, {
      title: "Deep Work",
      type: "habit",
      habitTimezone: "Asia/Tehran",
      habitMeasurement: "duration",
      habitTargetValue: 60,
      habitTargetUnit: "minutes",
    });

    // Day 2: 2026-12-02 10:00Z (13:30 Asia/Tehran)
    setClock("2026-12-02T10:00:00.000Z");

    // Create today's check-in (omits occurrenceDate -> defaults to habit todayIso)
    const todayRes = await recordHabitCheckin(deps, USER_A, habit.id, {
      isCompleted: true,
      recordedValue: 45,
      note: "Focused session",
    });
    expect(todayRes.checkin.occurrenceDate).toBe("2026-12-02");
    expect(todayRes.checkin.isCompleted).toBe(true);
    expect(todayRes.checkin.recordedValue).toBe(45);
    expect(todayRes.checkin.serverRevision).toBe(1);
    expect(todayRes.overview.todayStatus).toBe("completed");
    expect(todayRes.overview.periodProgress).toBe(50); // Dec 1 missed, Dec 2 completed

    // Backfill Dec 1 while server clock is Dec 2 11:00Z
    advanceClock(3_600_000);
    const backfillRes = await recordHabitCheckin(deps, USER_A, habit.id, {
      occurrenceDate: "2026-12-01",
      isCompleted: true,
      recordedValue: 60,
      clientRecordedAt: "2026-12-02T10:59:00.000Z",
    });
    expect(backfillRes.checkin.occurrenceDate).toBe("2026-12-01");
    expect(backfillRes.checkin.recordedAt.toISOString()).toBe(
      "2026-12-02T11:00:00.000Z",
    );
    expect(backfillRes.checkin.clientRecordedAt?.toISOString()).toBe(
      "2026-12-02T10:59:00.000Z",
    );
    expect(backfillRes.overview.currentStreak).toBe(2);
    expect(backfillRes.overview.periodProgress).toBe(100);

    // Upsert-update Dec 2 check-in
    advanceClock(60_000);
    const updatedRes = await recordHabitCheckin(deps, USER_A, habit.id, {
      occurrenceDate: "2026-12-02",
      isCompleted: true,
      recordedValue: 75,
      baseServerRevision: 1,
      expectedCheckinId: todayRes.checkin.id,
    });
    expect(updatedRes.checkin.id).toBe(todayRes.checkin.id);
    expect(updatedRes.checkin.serverRevision).toBe(2);
    expect(updatedRes.checkin.recordedValue).toBe(75);
    expect(updatedRes.checkin.note).toBe("Focused session");

    // Future date rejected
    await expect(
      recordHabitCheckin(deps, USER_A, habit.id, {
        occurrenceDate: "2026-12-03",
        isCompleted: true,
      }),
    ).rejects.toMatchObject({
      code: "FUTURE_CHECKIN_NOT_ALLOWED",
      httpStatus: 422,
    });

    const checkinLogs = uow
      .getAllChangeLog()
      .filter((entry) => entry.entityType === "habit_checkin");
    expect(checkinLogs.map((e) => e.operationKind)).toEqual([
      "create",
      "create",
      "update",
    ]);
    expect(checkinLogs.every((e) => e.relatedEntityId === habit.id)).toBe(true);
  });

  it("supports deleteHabitCheckin, restoreHabitCheckin, and enforces DUPLICATE_CHECKIN on conflicting restore", async () => {
    const habit = await createActivity(deps, USER_A, {
      title: "Evening Walk",
      type: "habit",
      habitTimezone: "Asia/Tehran",
    });

    const created = await recordHabitCheckin(deps, USER_A, habit.id, {
      occurrenceDate: "2026-12-01",
      isCompleted: true,
    });

    advanceClock(5000);
    const deleted = await deleteHabitCheckin(
      deps,
      USER_A,
      habit.id,
      created.checkin.id,
      { baseServerRevision: 1 },
    );
    expect(deleted.deletedAt).not.toBeNull();
    expect(deleted.serverRevision).toBe(2);

    const listedAfterDelete = await listHabitCheckins(deps, USER_A, habit.id);
    expect(listedAfterDelete.checkins).toHaveLength(0);
    expect(listedAfterDelete.overview.todayStatus).toBe("pending");

    const listedWithDeleted = await listHabitCheckins(deps, USER_A, habit.id, {
      includeDeleted: true,
    });
    expect(listedWithDeleted.checkins).toHaveLength(1);

    // Restore succeeds when no active check-in exists for that date
    advanceClock(5000);
    const restored = await restoreHabitCheckin(
      deps,
      USER_A,
      habit.id,
      created.checkin.id,
      { baseServerRevision: 2 },
    );
    expect(restored.deletedAt).toBeNull();
    expect(restored.serverRevision).toBe(3);

    // Delete again, create replacement active check-in for same date, then restoring original fails with DUPLICATE_CHECKIN
    await deleteHabitCheckin(deps, USER_A, habit.id, restored.id, {
      baseServerRevision: 3,
    });
    const replacement = await recordHabitCheckin(deps, USER_A, habit.id, {
      occurrenceDate: "2026-12-01",
      isCompleted: false,
    });
    expect(replacement.checkin.id).not.toBe(restored.id);

    await expect(
      restoreHabitCheckin(deps, USER_A, habit.id, restored.id, {
        baseServerRevision: 4,
      }),
    ).rejects.toMatchObject({
      code: "DUPLICATE_CHECKIN",
      httpStatus: 409,
    });

    // Cross-tenant access rejected
    await expect(
      listHabitCheckins(deps, USER_B, habit.id),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("batch-loads active non-cancelled habits in listHabitsOverview and respects tenant isolation", async () => {
    const h1 = await createActivity(deps, USER_A, {
      title: "Meditate",
      type: "habit",
      habitTimezone: "Asia/Tehran",
    });
    const h2 = await createActivity(deps, USER_A, {
      title: "Journal",
      type: "habit",
      habitTimezone: "America/New_York",
    });
    const cancelledHabit = await createActivity(deps, USER_A, {
      title: "Stopped Habit",
      type: "habit",
      completionState: "cancelled",
    });
    await createActivity(deps, USER_A, {
      title: "Regular Todo",
      type: "todo",
    });
    await createActivity(deps, USER_B, {
      title: "User B Habit",
      type: "habit",
    });

    setClock("2026-12-02T02:00:00.000Z");
    await recordHabitCheckin(deps, USER_A, h1.id, { isCompleted: true });

    const overviews = await listHabitsOverview(deps, USER_A, { days: 7 });
    expect(overviews).toHaveLength(2);
    expect(overviews.map((o) => o.habit.id)).toEqual([h1.id, h2.id]);
    expect(overviews.find((o) => o.habit.id === cancelledHabit.id)).toBeUndefined();

    const h1Overview = overviews.find((o) => o.habit.id === h1.id)!;
    const h2Overview = overviews.find((o) => o.habit.id === h2.id)!;
    expect(h1Overview.todayIso).toBe("2026-12-02");
    expect(h1Overview.todayStatus).toBe("completed");
    expect(h1Overview.days).toHaveLength(7);

    expect(h2Overview.todayIso).toBe("2026-12-01");
    expect(h2Overview.todayStatus).toBe("pending");
    expect(h2Overview.days).toHaveLength(7);

    // Ensure ConflictError is used cleanly if repository create hits duplicate active check-in
    expect(new ConflictError("dup", { code: "DUPLICATE_CHECKIN" }).code).toBe(
      "DUPLICATE_CHECKIN",
    );
  });

  it("throws 409 REVISION_CONFLICT when saving with stale baseServerRevision after check-in was deleted (without recreating)", async () => {
    const habit = await createActivity(deps, USER_A, {
      title: "Morning Run",
      type: "habit",
      habitTimezone: "Asia/Tehran",
    });

    setClock("2026-12-02T10:00:00.000Z");
    const created = await recordHabitCheckin(deps, USER_A, habit.id, {
      occurrenceDate: "2026-12-02",
      isCompleted: true,
    });

    await deleteHabitCheckin(deps, USER_A, habit.id, created.checkin.id, {
      baseServerRevision: 1,
    });

    await expect(
      recordHabitCheckin(deps, USER_A, habit.id, {
        occurrenceDate: "2026-12-02",
        isCompleted: false,
        baseServerRevision: 1,
      }),
    ).rejects.toMatchObject({
      code: "REVISION_CONFLICT",
      httpStatus: 409,
    });

    const after = await listHabitCheckins(deps, USER_A, habit.id);
    expect(after.checkins).toHaveLength(0);
  });

  it("rejects >90-day windows and invalid numeric(12,3) recordedValue, and evaluates weekly habits cleanly", async () => {
    setClock("2026-11-28T10:00:00.000Z"); // Saturday
    const weeklyHabit = await createActivity(deps, USER_A, {
      title: "Gym 3x/week",
      type: "habit",
      habitTimezone: "Asia/Tehran",
      habitScheduleRule: {
        frequency: "weekly",
        daysOfWeek: ["sat", "mon", "wed"],
      },
    });

    // Reject invalid recordedValue pre-DB
    await expect(
      recordHabitCheckin(deps, USER_A, weeklyHabit.id, {
        isCompleted: true,
        recordedValue: 1000000000,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      recordHabitCheckin(deps, USER_A, weeklyHabit.id, {
        isCompleted: true,
        recordedValue: 1.2345,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Accept max boundary and 3 decimal places
    const valid = await recordHabitCheckin(deps, USER_A, weeklyHabit.id, {
      occurrenceDate: "2026-11-28",
      isCompleted: true,
      recordedValue: 999999999.999,
    });
    expect(valid.checkin.recordedValue).toBe(999999999.999);

    await recordHabitCheckin(deps, USER_A, weeklyHabit.id, {
      occurrenceDate: "2026-11-28",
      isCompleted: true,
      recordedValue: 12.345,
      baseServerRevision: 1,
      expectedCheckinId: valid.checkin.id,
    });

    setClock("2026-12-03T10:00:00.000Z"); // Thursday
    await recordHabitCheckin(deps, USER_A, weeklyHabit.id, {
      occurrenceDate: "2026-11-30",
      isCompleted: true,
    });
    const wedResult = await recordHabitCheckin(deps, USER_A, weeklyHabit.id, {
      occurrenceDate: "2026-12-02",
      isCompleted: true,
    });
    expect(wedResult.overview.todayStatus).toBe("unscheduled");
    expect(wedResult.overview.currentStreak).toBe(3);
    expect(wedResult.overview.periodProgress).toBe(100);

    // Reject >90-day explicit and single-sided fromDate
    await expect(
      listHabitCheckins(deps, USER_A, weeklyHabit.id, {
        fromDate: "2026-09-02",
        toDate: "2026-12-01",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      listHabitCheckins(deps, USER_A, weeklyHabit.id, {
        fromDate: "2026-09-01",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      listHabitsOverview(deps, USER_A, {
        fromDate: "2026-09-02",
        toDate: "2026-12-01",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      listHabitsOverview(deps, USER_A, {
        fromDate: "2026-09-01",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it.each([
    ["Asia/Tehran", "2026-12-02T20:29:00Z", "2026-12-02T20:31:00Z"],
    ["America/New_York", "2026-12-03T04:59:00Z", "2026-12-03T05:01:00Z"],
  ])("rejects a today mutation crossing midnight in %s and allows historical edits", async (timezone, before, after) => {
    const habit = await createActivity(deps, USER_A, { title: "Daily habit", type: "habit" });
    setClock(before);
    const entry = await recordHabitCheckin(deps, USER_A, habit.id, {
      expectedTodayDate: "2026-12-02", isCompleted: true,
    }, timezone);
    const revision = { baseServerRevision: entry.checkin.serverRevision };
    setClock(after);
    await expect(recordHabitCheckin(deps, USER_A, habit.id, {
      ...revision, expectedCheckinId: entry.checkin.id,
      expectedTodayDate: "2026-12-02", isCompleted: false,
    }, timezone)).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    await expect(deleteHabitCheckin(deps, USER_A, habit.id, entry.checkin.id, {
      ...revision, expectedTodayDate: "2026-12-02",
    }, timezone)).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    await expect(deleteHabitCheckin(deps, USER_A, habit.id, entry.checkin.id, {
      ...revision, expectedTodayDate: "2026-12-03",
    }, timezone)).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    const backfilled = await recordHabitCheckin(deps, USER_A, habit.id, {
      ...revision, expectedCheckinId: entry.checkin.id, occurrenceDate: "2026-12-02",
      isCompleted: false, recordedValue: 0.001,
    }, timezone);
    expect(backfilled.checkin).toMatchObject({ occurrenceDate: "2026-12-02", isCompleted: false });
  });

  it("bounds default and end-only history while allowing an exact historical date", async () => {
    const habit = await createActivity(deps, USER_A, { title: "History", type: "habit" });
    for (const occurrenceDate of ["2026-01-01", "2026-06-01", "2026-11-30"]) {
      await recordHabitCheckin(deps, USER_A, habit.id, { occurrenceDate, isCompleted: true });
    }
    const dates = async (query?: { fromDate?: string; toDate?: string }) =>
      (await listHabitCheckins(deps, USER_A, habit.id, query)).checkins.map((row) => row.occurrenceDate);
    await expect(dates()).resolves.toEqual(["2026-11-30"]);
    await expect(dates({ toDate: "2026-06-01" })).resolves.toEqual(["2026-06-01"]);
    await expect(dates({ fromDate: "2026-01-01", toDate: "2026-01-01" })).resolves.toEqual(["2026-01-01"]);
    await expect(dates({ fromDate: "2026-01-01" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(recordHabitCheckin(deps, USER_A, habit.id, {
      isCompleted: true, recordedValue: 0.0000000001,
    })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
