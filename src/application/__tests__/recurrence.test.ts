import { beforeEach, describe, expect, it } from "vitest";
import {
  ConflictError,
  InvariantViolationError,
  NotFoundError,
  ValidationError,
} from "../../domain/errors";
import { generateKeyBetween } from "../../shared/sort-key";
import {
  type UseCaseDeps,
  archiveActivity,
  cancelRecurringFollowing,
  createRecurringGroup,
  editRecurringFollowing,
  generateRecurringOccurrences,
  getRecurringGroup,
  listRecurringGroups,
  restoreRecurringGroup,
  softDeleteActivity,
  softDeleteRecurringGroup,
  stopRecurringGroup,
  updateActivity,
} from "../index";
import { InMemoryUnitOfWork } from "./in-memory-uow";

const USER_A = "00000000-0000-4000-8000-000000000001";
const USER_B = "00000000-0000-4000-8000-000000000002";

function makeDeterministicDeps(uow: InMemoryUnitOfWork): {
  deps: UseCaseDeps;
  setClock: (iso: string) => void;
} {
  let idCounter = 1;
  let currentTime = new Date("2026-04-01T08:00:00.000Z").getTime();

  const deps: UseCaseDeps = {
    uow,
    idGenerator: () => {
      const hex = idCounter.toString(16).padStart(12, "0");
      idCounter += 1;
      return `44444444-4444-4444-8444-${hex}`;
    },
    now: () => new Date(currentTime),
  };

  return {
    deps,
    setClock: (iso: string) => {
      currentTime = new Date(iso).getTime();
    },
  };
}

describe("Recurrence Application Use Cases", () => {
  let uow: InMemoryUnitOfWork;
  let deps: UseCaseDeps;
  let setClock: (iso: string) => void;

  beforeEach(() => {
    uow = new InMemoryUnitOfWork();
    const setup = makeDeterministicDeps(uow);
    deps = setup.deps;
    setClock = setup.setClock;
  });

  it("rejects activityType 'habit' and creates task/todo recurring groups with change_log & deterministic occurrenceKeys", async () => {
    await expect(
      createRecurringGroup(deps, USER_A, {
        title: "Invalid Habit",
        activityType: "habit" as unknown as "task",
        startsAt: "2026-04-01T09:00:00Z",
        recurrenceRule: { frequency: "daily" },
      }),
    ).rejects.toThrow(ValidationError);

    const result = await createRecurringGroup(deps, USER_A, {
      title: "Morning Standup",
      activityType: "task",
      calendarSystem: "jalali",
      timezone: "Asia/Tehran",
      startsAt: "2026-04-01T05:30:00.000Z", // 09:00 Asia/Tehran
      horizonDays: 3,
      recurrenceRule: {
        frequency: "daily",
        template: {
          title: "Standup",
          priority: 2,
          dueOffsetSeconds: 1800,
        },
      },
    });

    expect(result.group.activityType).toBe("task");
    expect(result.group.ruleVersion).toBe(1);
    expect(result.ruleVersions).toHaveLength(1);
    expect(result.occurrences).toHaveLength(4); // Apr 1, 2, 3, 4 (startsAt + 3 days inclusive)
    expect(result.occurrences.map((o) => o.occurrenceKey)).toEqual([
      "2026-04-01T09:00",
      "2026-04-02T09:00",
      "2026-04-03T09:00",
      "2026-04-04T09:00",
    ]);
    expect(result.occurrences[0]!.dueAt?.toISOString()).toBe(
      "2026-04-01T06:00:00.000Z",
    );

    const listed = await listRecurringGroups(deps, USER_A);
    expect(listed).toHaveLength(1);
    expect(listed[0]!.id).toBe(result.group.id);

    const fetched = await getRecurringGroup(deps, USER_A, result.group.id);
    expect(fetched.occurrences).toHaveLength(4);

    // Tenant isolation
    await expect(
      getRecurringGroup(deps, USER_B, result.group.id),
    ).rejects.toThrow(NotFoundError);

    const logs = uow.getAllChangeLog();
    expect(logs.some((l) => l.entityType === "recurring_activity_group")).toBe(
      true,
    );
    expect(logs.some((l) => l.entityType === "recurrence_rule_version")).toBe(
      true,
    );
    expect(logs.filter((l) => l.entityType === "activity")).toHaveLength(4);
  });

  it("is idempotent on generateRecurringOccurrences even when occurrences are soft-deleted, completed, or detached", async () => {
    const created = await createRecurringGroup(deps, USER_A, {
      title: "Daily Review",
      activityType: "todo",
      timezone: "UTC",
      startsAt: "2026-04-01T09:00:00Z",
      horizonDays: 2, // Apr 1, 2, 3
      recurrenceRule: { frequency: "daily" },
    });

    // Soft-delete Apr 2 occurrence, complete Apr 1 occurrence
    await updateActivity(deps, USER_A, created.occurrences[0]!.id, {
      completionState: "completed",
      baseServerRevision: 1,
    });
    await softDeleteActivity(deps, USER_A, created.occurrences[1]!.id, {
      baseServerRevision: 1,
    });

    // Re-running same horizon creates 0 duplicates
    const sameHorizon = await generateRecurringOccurrences(
      deps,
      USER_A,
      created.group.id,
      { horizonDays: 2 },
    );
    expect(sameHorizon.createdOccurrences).toHaveLength(0);
    expect(sameHorizon.occurrences).toHaveLength(2); // Apr 1 and Apr 3

    // Extending horizon creates only Apr 4 & Apr 5
    const extended = await generateRecurringOccurrences(
      deps,
      USER_A,
      created.group.id,
      { until: "2026-04-05T09:00:00Z" },
    );
    expect(extended.createdOccurrences).toHaveLength(2);
    expect(extended.createdOccurrences.map((o) => o.occurrenceKey)).toEqual([
      "2026-04-04T09:00",
      "2026-04-05T09:00",
    ]);
  });

  it("handles 'Only this occurrence' detachment accurately without detaching on completed toggle or My Day planning", async () => {
    const created = await createRecurringGroup(deps, USER_A, {
      title: "Focus Block",
      activityType: "task",
      timezone: "UTC",
      startsAt: "2026-04-01T09:00:00Z",
      horizonDays: 3,
      recurrenceRule: { frequency: "daily" },
    });

    const occ1 = created.occurrences[0]!;
    const occ2 = created.occurrences[1]!;
    const occ3 = created.occurrences[2]!;

    // Ordinary completed toggle + My Day plannedForDate + sortKey MUST NOT detach!
    const completedOcc1 = await updateActivity(deps, USER_A, occ1.id, {
      completionState: "completed",
      plannedForDate: "2026-04-01",
      sortKey: generateKeyBetween(occ1.sortKey, null),
      baseServerRevision: occ1.serverRevision,
    });
    expect(completedOcc1.isDetached).toBe(false);
    expect(completedOcc1.overriddenFields).toEqual([]);

    // Editing overridable field (title, priority) detaches and records overriddenFields
    const editedOcc2 = await updateActivity(deps, USER_A, occ2.id, {
      title: "Custom Day 2 Title",
      priority: 3,
      baseServerRevision: occ2.serverRevision,
    });
    expect(editedOcc2.isDetached).toBe(true);
    expect(editedOcc2.overriddenFields).toEqual(["title", "priority"]);

    // Cancelling a single occurrence sets isDetached = true and records "completionState"
    const cancelledOcc3 = await updateActivity(deps, USER_A, occ3.id, {
      completionState: "cancelled",
      baseServerRevision: occ3.serverRevision,
    });
    expect(cancelledOcc3.isDetached).toBe(true);
    expect(cancelledOcc3.overriddenFields).toEqual(["completionState"]);
  });

  it("handles 'This and following' (editRecurringFollowing) preserving past, detached, completed, cancelled, archived, and deleted rows while updating/adding/pruning future open rows", async () => {
    // Weekly on Mon(1), Wed(3), Fri(5) starting Mon 2026-04-06
    const created = await createRecurringGroup(deps, USER_A, {
      title: "Workout",
      activityType: "task",
      timezone: "UTC",
      startsAt: "2026-04-06T09:00:00Z",
      horizonDays: 14, // Apr 6, 8, 10, 13, 15, 17, 20
      recurrenceRule: {
        frequency: "weekly",
        weekdays: [1, 3, 5],
        template: { title: "Workout v1", priority: 1 },
      },
    });
    expect(created.occurrences.map((o) => o.occurrenceKey)).toEqual([
      "2026-04-06T09:00", // [0] Mon Apr 6 (past)
      "2026-04-08T09:00", // [1] Wed Apr 8 (past)
      "2026-04-10T09:00", // [2] Fri Apr 10 (target effectiveFrom!)
      "2026-04-13T09:00", // [3] Mon Apr 13 -> we'll detach this one
      "2026-04-15T09:00", // [4] Wed Apr 15 -> mutable open, will be pruned when switching to Mon/Fri
      "2026-04-17T09:00", // [5] Fri Apr 17 -> we'll complete this one
      "2026-04-20T09:00", // [6] Mon Apr 20 -> mutable open, will be updated in place
    ]);

    const friApr10 = created.occurrences[2]!;
    const monApr13 = created.occurrences[3]!;
    const wedApr15 = created.occurrences[4]!;
    const friApr17 = created.occurrences[5]!;
    const monApr20 = created.occurrences[6]!;

    // Detach Mon Apr 13
    await updateActivity(deps, USER_A, monApr13.id, {
      title: "Custom Detached Apr 13",
      baseServerRevision: monApr13.serverRevision,
    });
    // Complete Fri Apr 17
    await updateActivity(deps, USER_A, friApr17.id, {
      completionState: "completed",
      baseServerRevision: friApr17.serverRevision,
    });

    // Archive one future occurrence scenario? Let's test archived preservation on a separate group too,
    // and here test OCC conflict first:
    await expect(
      editRecurringFollowing(deps, USER_A, created.group.id, {
        fromActivityId: friApr10.id,
        baseServerRevision: 99,
        recurrenceRule: {
          frequency: "weekly",
          weekdays: [1, 5],
          template: { title: "Workout v2", priority: 3 },
        },
      }),
    ).rejects.toThrow(ConflictError);

    // Reject effectiveFrom < startsAt
    await expect(
      editRecurringFollowing(deps, USER_A, created.group.id, {
        effectiveFrom: "2026-04-05T09:00:00Z",
        baseServerRevision: created.group.serverRevision,
      }),
    ).rejects.toMatchObject({
      code: "INVALID_TIME_RANGE",
      httpStatus: 422,
    });

    // Apply "This and following" from Fri Apr 10 switching to Mon(1) + Fri(5) + Sun(0)
    setClock("2026-04-09T12:00:00Z");
    const edited = await editRecurringFollowing(
      deps,
      USER_A,
      created.group.id,
      {
        fromActivityId: friApr10.id,
        baseServerRevision: created.group.serverRevision,
        horizonDays: 14,
        recurrenceRule: {
          frequency: "weekly",
          weekdays: [0, 1, 5], // Sun, Mon, Fri (drops Wed, adds Sun)
          template: { title: "Workout v2", priority: 3 },
        },
      },
    );

    expect(edited.group.ruleVersion).toBe(2);
    expect(edited.ruleVersions).toHaveLength(2);

    const byKey = new Map(edited.occurrences.map((o) => [o.occurrenceKey!, o]));

    // Past occurrences stay at ruleVersion 1
    expect(byKey.get("2026-04-06T09:00")?.title).toBe("Workout v1");
    expect(byKey.get("2026-04-06T09:00")?.generatedByRuleVersion).toBe(1);
    expect(byKey.get("2026-04-08T09:00")?.title).toBe("Workout v1");

    // Fri Apr 10 & Mon Apr 20 updated IN-PLACE (same IDs!) to v2
    expect(byKey.get("2026-04-10T09:00")?.id).toBe(friApr10.id);
    expect(byKey.get("2026-04-10T09:00")?.title).toBe("Workout v2");
    expect(byKey.get("2026-04-10T09:00")?.priority).toBe(3);
    expect(byKey.get("2026-04-10T09:00")?.generatedByRuleVersion).toBe(2);

    expect(byKey.get("2026-04-20T09:00")?.id).toBe(monApr20.id);
    expect(byKey.get("2026-04-20T09:00")?.title).toBe("Workout v2");

    // Detached Mon Apr 13 preserved untouched!
    expect(byKey.get("2026-04-13T09:00")?.id).toBe(monApr13.id);
    expect(byKey.get("2026-04-13T09:00")?.title).toBe("Custom Detached Apr 13");
    expect(byKey.get("2026-04-13T09:00")?.isDetached).toBe(true);
    expect(byKey.get("2026-04-13T09:00")?.generatedByRuleVersion).toBe(1);

    // Completed Fri Apr 17 preserved untouched!
    expect(byKey.get("2026-04-17T09:00")?.id).toBe(friApr17.id);
    expect(byKey.get("2026-04-17T09:00")?.title).toBe("Workout v1");
    expect(byKey.get("2026-04-17T09:00")?.completionState).toBe("completed");

    // Wed Apr 15 was mutable & removed from rule -> soft-deleted!
    expect(byKey.has("2026-04-15T09:00")).toBe(false);
    const deletedWed = await uow.execute((repos) =>
      repos.activities.findById(USER_A, wedApr15.id, { includeDeleted: true }),
    );
    expect(deletedWed?.deletedAt).not.toBeNull();

    // New Sundays (Apr 12, Apr 19) created under v2
    expect(byKey.get("2026-04-12T09:00")?.generatedByRuleVersion).toBe(2);
    expect(byKey.get("2026-04-19T09:00")?.generatedByRuleVersion).toBe(2);
  });

  it("handles 'Cancel This and following' and 'Stop group', preserving past/completed/detached/archived and rejecting generation on stopped groups", async () => {
    const created = await createRecurringGroup(deps, USER_A, {
      title: "Evening Journaling",
      activityType: "todo",
      timezone: "UTC",
      startsAt: "2026-04-01T20:00:00Z",
      horizonDays: 4, // Apr 1, 2, 3, 4, 5
      recurrenceRule: { frequency: "daily" },
    });

    const apr1 = created.occurrences[0]!;
    const apr2 = created.occurrences[1]!;
    const apr3 = created.occurrences[2]!;
    const apr4 = created.occurrences[3]!;
    const apr5 = created.occurrences[4]!;

    // Complete Apr 1, detach Apr 3, archive Apr 4
    await updateActivity(deps, USER_A, apr1.id, {
      completionState: "completed",
      baseServerRevision: 1,
    });
    await updateActivity(deps, USER_A, apr3.id, {
      title: "Special Apr 3",
      baseServerRevision: 1,
    });
    await archiveActivity(deps, USER_A, apr4.id, { baseServerRevision: 1 });

    // Cancel from Apr 3 onward
    const cancelled = await cancelRecurringFollowing(
      deps,
      USER_A,
      created.group.id,
      {
        fromActivityId: apr3.id,
        baseServerRevision: created.group.serverRevision,
      },
    );

    // Only mutable open non-detached Apr 5 is cancelled (Apr 3 detached, Apr 4 archived, Apr 1&2 < effectiveFrom)
    expect(cancelled.cancelledActivities.map((a) => a.id)).toEqual([apr5.id]);
    expect(cancelled.cancelledActivities[0]!.completionState).toBe("cancelled");
    expect(cancelled.group.endsAt?.getTime()).toBe(
      apr3.scheduledAt!.getTime() - 1,
    );

    const checkApr2 = await uow.execute((repos) =>
      repos.activities.findById(USER_A, apr2.id),
    );
    expect(checkApr2?.completionState).toBe("open");

    // Now stop group with cutoff at Apr 2
    const stopped = await stopRecurringGroup(deps, USER_A, created.group.id, {
      cutoffAt: "2026-04-02T20:00:00Z",
      baseServerRevision: cancelled.group.serverRevision,
    });
    expect(stopped.group.state).toBe("stopped");
    expect(stopped.group.stoppedAt).not.toBeNull();
    expect(stopped.cancelledActivities.map((a) => a.id)).toEqual([apr2.id]);

    // Stopped group rejects further occurrence generation and edits with 422
    await expect(
      generateRecurringOccurrences(deps, USER_A, created.group.id, {
        horizonDays: 10,
      }),
    ).rejects.toMatchObject({
      code: "INVALID_LIFECYCLE_TRANSITION",
      httpStatus: 422,
    });

    await expect(
      editRecurringFollowing(deps, USER_A, created.group.id, {
        effectiveFrom: "2026-04-02T20:00:00Z",
        title: "Cannot edit stopped",
      }),
    ).rejects.toBeInstanceOf(InvariantViolationError);
  });

  it("stops whole group when cancelRecurringFollowing effectiveFrom <= startsAt, and soft-deletes/restores group without cascade-deleting child activities", async () => {
    const created = await createRecurringGroup(deps, USER_A, {
      title: "Team Sync",
      activityType: "task",
      timezone: "UTC",
      startsAt: "2026-04-01T10:00:00Z",
      horizonDays: 2,
      recurrenceRule: { frequency: "daily" },
    });

    // Soft-delete group without touching child activities
    const deletedGroup = await softDeleteRecurringGroup(
      deps,
      USER_A,
      created.group.id,
      { baseServerRevision: created.group.serverRevision },
    );
    expect(deletedGroup.deletedAt).not.toBeNull();

    // Child activities remain intact (no cascade delete)
    const child0 = await uow.execute((repos) =>
      repos.activities.findById(USER_A, created.occurrences[0]!.id),
    );
    expect(child0).not.toBeNull();
    expect(child0?.deletedAt).toBeNull();

    // Restore group
    const restoredGroup = await restoreRecurringGroup(
      deps,
      USER_A,
      created.group.id,
      { baseServerRevision: deletedGroup.serverRevision },
    );
    expect(restoredGroup.deletedAt).toBeNull();

    // Cancel from <= startsAt stops the whole group and keeps endsAt >= startsAt
    const cancelledAll = await cancelRecurringFollowing(
      deps,
      USER_A,
      restoredGroup.id,
      {
        effectiveFrom: "2026-04-01T10:00:00Z",
        baseServerRevision: restoredGroup.serverRevision,
      },
    );
    expect(cancelledAll.group.state).toBe("stopped");
    expect(cancelledAll.cancelledActivities).toHaveLength(3);
  });

  it("handles 09:00 -> 10:00 -> 09:00 revert (restoring rule-pruned slots while keeping user deletes & detached/completed), supersedes older versions on earlier boundary, and guards past edits", async () => {
    setClock("2026-04-01T08:00:00Z");
    const created = await createRecurringGroup(deps, USER_A, {
      title: "Daily Standup",
      activityType: "task",
      timezone: "UTC",
      startsAt: "2026-04-01T09:00:00Z",
      horizonDays: 5, // Apr 1..6
      recurrenceRule: { frequency: "daily", localTime: "09:00" },
    });

    // Complete Apr 2, user-delete Apr 3, detach Apr 4
    const apr2 = created.occurrences[1]!;
    const apr3 = created.occurrences[2]!;
    const apr4 = created.occurrences[3]!;
    await updateActivity(deps, USER_A, apr2.id, {
      completionState: "completed",
      baseServerRevision: apr2.serverRevision,
    });
    await softDeleteActivity(deps, USER_A, apr3.id, {
      baseServerRevision: apr3.serverRevision,
    });
    await updateActivity(deps, USER_A, apr4.id, {
      title: "Custom Detached Apr 4",
      baseServerRevision: apr4.serverRevision,
    });

    // Shift 09:00 -> 10:00 starting Apr 2 (Apr 5 & Apr 6 at 09:00 are rule-pruned)
    const shifted10 = await editRecurringFollowing(deps, USER_A, created.group.id, {
      effectiveFrom: "2026-04-02T00:00:00Z",
      baseServerRevision: created.group.serverRevision,
      horizonDays: 5,
      recurrenceRule: { frequency: "daily", localTime: "10:00" },
    });
    expect(shifted10.occurrences.some((o) => o.occurrenceKey === "2026-04-05T09:00")).toBe(false);
    expect(shifted10.occurrences.some((o) => o.occurrenceKey === "2026-04-05T10:00")).toBe(true);

    // Revert 10:00 -> 09:00 starting Apr 2: Apr 5 & Apr 6 09:00 return; Apr 2 completed, Apr 3 user-deleted, Apr 4 detached stay preserved!
    const reverted09 = await editRecurringFollowing(deps, USER_A, created.group.id, {
      effectiveFrom: "2026-04-02T00:00:00Z",
      baseServerRevision: shifted10.group.serverRevision,
      horizonDays: 5,
      recurrenceRule: { frequency: "daily", localTime: "09:00", template: { title: "Restored 09:00" } },
    });
    const keys09 = reverted09.occurrences.map((o) => o.occurrenceKey);
    expect(keys09).toContain("2026-04-05T09:00");
    expect(keys09).toContain("2026-04-06T09:00");
    expect(keys09).not.toContain("2026-04-03T09:00"); // explicit user delete respected!
    expect(reverted09.occurrences.find((o) => o.id === apr2.id)?.completionState).toBe("completed");
    expect(reverted09.occurrences.find((o) => o.id === apr4.id)?.title).toBe("Custom Detached Apr 4");

    // Past occurrence rejection: advance clock to Apr 4, try edit/cancel from Apr 2 -> 422 INVALID_TIME_RANGE
    setClock("2026-04-04T12:00:00Z");
    await expect(
      editRecurringFollowing(deps, USER_A, created.group.id, {
        fromActivityId: apr2.id,
        baseServerRevision: reverted09.group.serverRevision,
        recurrenceRule: { frequency: "daily", template: { title: "Rewrite History" } },
      }),
    ).rejects.toMatchObject({ code: "INVALID_TIME_RANGE", httpStatus: 422 });
    await expect(
      cancelRecurringFollowing(deps, USER_A, created.group.id, {
        effectiveFrom: "2026-04-02T09:00:00Z",
        baseServerRevision: reverted09.group.serverRevision,
      }),
    ).rejects.toMatchObject({ code: "INVALID_TIME_RANGE", httpStatus: 422 });
  });
});
