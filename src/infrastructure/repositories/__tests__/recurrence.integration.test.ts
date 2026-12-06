import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UseCaseDeps } from "../../../application/ports";
import {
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
} from "../../../application/use-cases";
import { createActivityEntity } from "../../../domain/entities";
import {
  NotFoundError,
  ValidationError,
} from "../../../domain/errors";
import {
  type LifeOsDatabase,
  createDb,
  createPool,
  loadEnvIfPresent,
} from "../../db";
import { getDefaultMigrationsFolder, runMigrations } from "../../db/migrate";
import {
  activities,
  appUsers,
  changeLog,
  recurrenceRuleVersions,
  recurringActivityGroups,
} from "../../db/schema";
import { createDrizzleUnitOfWork } from "../index";

loadEnvIfPresent();

describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.DATABASE_URL)(
  "Drizzle RecurringGroupRepository & Recurrence Engine (live PG)",
  () => {
    let pool: Pool;
    let db: LifeOsDatabase;
    const createdUserIds: string[] = [];

    async function createIsolatedUser(timezone = "Asia/Tehran"): Promise<string> {
      const userId = randomUUID();
      createdUserIds.push(userId);
      await db.insert(appUsers).values({
        id: userId,
        displayName: "Recurrence Integration User",
        timezone,
        locale: "fa-IR",
        calendarPreference: "jalali",
      });
      return userId;
    }

    function createClockDeps(initialIso: string): {
      readonly deps: UseCaseDeps;
      readonly setClock: (iso: string) => void;
    } {
      let currentMs = new Date(initialIso).getTime();
      return {
        deps: {
          uow: createDrizzleUnitOfWork(db),
          idGenerator: () => randomUUID(),
          now: () => new Date(currentMs),
        },
        setClock: (iso: string) => {
          currentMs = new Date(iso).getTime();
        },
      };
    }

    beforeAll(async () => {
      const connectionString =
        process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
      pool = createPool(connectionString);
      db = createDb(pool);

      await runMigrations({
        db,
        migrationsFolder: getDefaultMigrationsFolder(),
      });
    });

    afterAll(async () => {
      if (db && createdUserIds.length > 0) {
        await db.delete(changeLog).where(inArray(changeLog.userId, createdUserIds));
        await db.delete(activities).where(inArray(activities.userId, createdUserIds));
        await db
          .delete(recurrenceRuleVersions)
          .where(inArray(recurrenceRuleVersions.userId, createdUserIds));
        await db
          .delete(recurringActivityGroups)
          .where(inArray(recurringActivityGroups.userId, createdUserIds));
        await db.delete(appUsers).where(inArray(appUsers.id, createdUserIds));
      }
      if (pool) {
        await pool.end();
      }
    });

    it("1. enforces live PG constraints (chk_rag_activity_type rejecting 'habit' and uq_activity_occurrence)", async () => {
      const userId = await createIsolatedUser("Asia/Tehran");
      const { deps } = createClockDeps("2026-04-01T08:00:00.000Z");

      // Contract validation rejects 'habit' before hitting DB
      await expect(
        createRecurringGroup(deps, userId, {
          title: "Invalid Habit Group",
          activityType: "habit" as unknown as "task",
          startsAt: "2026-04-01T09:00:00Z",
          recurrenceRule: { frequency: "daily" },
        }),
      ).rejects.toThrow(ValidationError);

      // Direct repository insert with activityType='habit' hits PG chk_rag_activity_type (23514)
      await expect(
        deps.uow.execute((repos) =>
          repos.recurringGroups!.create({
            id: randomUUID(),
            userId,
            title: "Bypassed Habit Group",
            activityType: "habit" as unknown as "task",
            recurrenceRule: { frequency: "daily" },
            ruleVersion: 1,
            calendarSystem: "gregorian",
            monthDayOverflowPolicy: "skip",
            timezone: "UTC",
            startsAt: new Date("2026-04-01T09:00:00.000Z"),
            endsAt: null,
            generationUntil: null,
            state: "active",
            stoppedAt: null,
            archivedAt: null,
            deletedAt: null,
            createdAt: new Date("2026-04-01T08:00:00.000Z"),
            updatedAt: new Date("2026-04-01T08:00:00.000Z"),
            clientModifiedAt: null,
            serverRevision: 1,
          }),
        ),
      ).rejects.toMatchObject({
        code: "INVARIANT_VIOLATION",
        details: { constraint: "recurring_activity_groups_activity_type_check" },
      });

      const created = await createRecurringGroup(deps, userId, {
        title: "Daily Standup",
        activityType: "task",
        timezone: "UTC",
        startsAt: "2026-04-01T09:00:00Z",
        horizonDays: 2,
        recurrenceRule: { frequency: "daily" },
      });

      const firstKey = created.occurrences[0]!.occurrenceKey!;
      const duplicateNow = new Date("2026-04-01T09:00:00.000Z");

      // Direct activity insert with duplicate (recurringGroupId, occurrenceKey) hits PG uq_activity_occurrence
      await expect(
        deps.uow.execute((repos) =>
          repos.activities.create(
            createActivityEntity({
              id: randomUUID(),
              userId,
              type: "task",
              title: "Duplicate Occurrence",
              recurringGroupId: created.group.id,
              occurrenceKey: firstKey,
              generatedByRuleVersion: 1,
              now: duplicateNow,
            }),
          ),
        ),
      ).rejects.toMatchObject({
        code: "DUPLICATE_KEY",
        httpStatus: 409,
        details: { constraint: "uq_activity_occurrence" },
      });
    });

    it("2. generateRecurringOccurrences is idempotent across re-runs, soft-deletes, completions, and ruleVersion bumps", async () => {
      const userId = await createIsolatedUser("UTC");
      const { deps, setClock } = createClockDeps("2026-04-01T08:00:00.000Z");

      const created = await createRecurringGroup(deps, userId, {
        title: "Daily Review",
        activityType: "todo",
        timezone: "UTC",
        startsAt: "2026-04-01T09:00:00Z",
        horizonDays: 2, // Apr 1, Apr 2, Apr 3
        recurrenceRule: { frequency: "daily" },
      });
      expect(created.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2026-04-01T09:00",
        "2026-04-02T09:00",
        "2026-04-03T09:00",
      ]);

      // Complete Apr 1, soft-delete Apr 2, detach Apr 3
      await updateActivity(deps, userId, created.occurrences[0]!.id, {
        completionState: "completed",
        baseServerRevision: 1,
      });
      await softDeleteActivity(deps, userId, created.occurrences[1]!.id, {
        baseServerRevision: 1,
      });
      await updateActivity(deps, userId, created.occurrences[2]!.id, {
        title: "Detached Apr 3",
        baseServerRevision: 1,
      });

      // Re-running same horizon yields 0 created occurrences (no duplicates even for deleted Apr 2!)
      const rerun = await generateRecurringOccurrences(
        deps,
        userId,
        created.group.id,
        { horizonDays: 2 },
      );
      expect(rerun.createdOccurrences).toHaveLength(0);
      expect(rerun.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2026-04-01T09:00",
        "2026-04-03T09:00",
      ]);

      // Bump ruleVersion via editRecurringFollowing from Apr 4 onward (Apr 4..Apr 5)
      setClock("2026-04-03T12:00:00.000Z");
      const edited = await editRecurringFollowing(
        deps,
        userId,
        created.group.id,
        {
          effectiveFrom: "2026-04-04T09:00:00Z",
          baseServerRevision: rerun.group.serverRevision,
          horizonDays: 1, // Apr 4..Apr 5
          recurrenceRule: {
            frequency: "daily",
            template: { title: "Daily Review v2", priority: 2 },
          },
        },
      );
      expect(edited.group.ruleVersion).toBe(2);
      expect(edited.ruleVersions).toHaveLength(2);

      // Extending horizon further generates only Apr 6 & Apr 7 under ruleVersion 2
      const extended = await generateRecurringOccurrences(
        deps,
        userId,
        created.group.id,
        { until: "2026-04-07T09:00:00Z" },
      );
      expect(extended.createdOccurrences.map((o) => o.occurrenceKey)).toEqual([
        "2026-04-06T09:00",
        "2026-04-07T09:00",
      ]);
      expect(
        extended.createdOccurrences.every(
          (o) => o.generatedByRuleVersion === 2 && o.title === "Daily Review v2",
        ),
      ).toBe(true);

      // Re-running generate with the extended target produces 0 new occurrences
      const idempotentAgain = await generateRecurringOccurrences(
        deps,
        userId,
        created.group.id,
        { until: "2026-04-07T09:00:00Z" },
      );
      expect(idempotentAgain.createdOccurrences).toHaveLength(0);
    });

    it("3. handles Jalali Esfand 29/30 overflow under skip vs clamp_last_day in live PG", async () => {
      const userId = await createIsolatedUser("Asia/Tehran");
      const { deps } = createClockDeps("2026-02-19T06:00:00.000Z");

      // Monthly starting Bahman 30, 1404 (2026-02-19) -> Esfand 1404 (29 days) -> Farvardin 30, 1405 (2026-04-19)
      const monthlySkip = await createRecurringGroup(deps, userId, {
        title: "Jalali Monthly Skip",
        activityType: "task",
        calendarSystem: "jalali",
        monthDayOverflowPolicy: "skip",
        timezone: "Asia/Tehran",
        startsAt: "2026-02-19T06:30:00.000Z", // 10:00 Asia/Tehran
        horizonDays: 70,
        recurrenceRule: { frequency: "monthly", monthDay: 30 },
      });
      expect(monthlySkip.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2026-02-19T10:00",
        "2026-04-19T10:00",
      ]);

      const monthlyClamp = await createRecurringGroup(deps, userId, {
        title: "Jalali Monthly Clamp",
        activityType: "task",
        calendarSystem: "jalali",
        monthDayOverflowPolicy: "clamp_last_day",
        timezone: "Asia/Tehran",
        startsAt: "2026-02-19T06:30:00.000Z",
        horizonDays: 70,
        recurrenceRule: { frequency: "monthly", monthDay: 30 },
      });
      expect(monthlyClamp.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2026-02-19T10:00",
        "2026-03-20T10:00", // 1404-12-29 clamped!
        "2026-04-19T10:00", // 1405-01-30 recovered!
      ]);

      // Yearly starting Esfand 30, 1403 (leap, 2025-03-20) -> 1404 (common, 2026-03-20 = Esfand 29)
      const yearlyClock = createClockDeps("2025-03-20T06:00:00.000Z");
      const yearlySkip = await createRecurringGroup(yearlyClock.deps, userId, {
        title: "Jalali Yearly Esfand 30 Skip",
        activityType: "todo",
        calendarSystem: "jalali",
        monthDayOverflowPolicy: "skip",
        timezone: "Asia/Tehran",
        startsAt: "2025-03-20T06:30:00.000Z",
        horizonDays: 365,
        recurrenceRule: { frequency: "yearly", month: 12, monthDay: 30 },
      });
      expect(yearlySkip.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2025-03-20T10:00",
      ]);

      const yearlyClamp = await createRecurringGroup(yearlyClock.deps, userId, {
        title: "Jalali Yearly Esfand 30 Clamp",
        activityType: "todo",
        calendarSystem: "jalali",
        monthDayOverflowPolicy: "clamp_last_day",
        timezone: "Asia/Tehran",
        startsAt: "2025-03-20T06:30:00.000Z",
        horizonDays: 365,
        recurrenceRule: { frequency: "yearly", month: 12, monthDay: 30 },
      });
      expect(yearlyClamp.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2025-03-20T10:00",
        "2026-03-20T10:00",
      ]);
    });

    it("4. handles Gregorian Feb 29/31 overflow and America/New_York spring-forward / fall-back DST", async () => {
      const userId = await createIsolatedUser("America/New_York");
      const janClock = createClockDeps("2026-01-31T08:00:00.000Z");

      // Monthly 31st: Jan 31 -> Feb (28 days) -> Mar 31
      const gregMonthlySkip = await createRecurringGroup(janClock.deps, userId, {
        title: "Gregorian Monthly 31 Skip",
        activityType: "task",
        calendarSystem: "gregorian",
        monthDayOverflowPolicy: "skip",
        timezone: "UTC",
        startsAt: "2026-01-31T09:00:00.000Z",
        horizonDays: 70,
        recurrenceRule: { frequency: "monthly", monthDay: 31 },
      });
      expect(gregMonthlySkip.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2026-01-31T09:00",
        "2026-03-31T09:00",
      ]);

      const gregMonthlyClamp = await createRecurringGroup(janClock.deps, userId, {
        title: "Gregorian Monthly 31 Clamp",
        activityType: "task",
        calendarSystem: "gregorian",
        monthDayOverflowPolicy: "clamp_last_day",
        timezone: "UTC",
        startsAt: "2026-01-31T09:00:00.000Z",
        horizonDays: 70,
        recurrenceRule: { frequency: "monthly", monthDay: 31 },
      });
      expect(gregMonthlyClamp.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2026-01-31T09:00",
        "2026-02-28T09:00",
        "2026-03-31T09:00",
      ]);

      // Yearly Feb 29 (2024 leap -> 2025 common)
      const leapClock = createClockDeps("2024-02-29T08:00:00.000Z");
      const feb29Skip = await createRecurringGroup(leapClock.deps, userId, {
        title: "Gregorian Feb 29 Skip",
        activityType: "todo",
        calendarSystem: "gregorian",
        monthDayOverflowPolicy: "skip",
        timezone: "UTC",
        startsAt: "2024-02-29T09:00:00.000Z",
        horizonDays: 365,
        recurrenceRule: { frequency: "yearly", month: 2, monthDay: 29 },
      });
      expect(feb29Skip.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2024-02-29T09:00",
      ]);

      const feb29Clamp = await createRecurringGroup(leapClock.deps, userId, {
        title: "Gregorian Feb 29 Clamp",
        activityType: "todo",
        calendarSystem: "gregorian",
        monthDayOverflowPolicy: "clamp_last_day",
        timezone: "UTC",
        startsAt: "2024-02-29T09:00:00.000Z",
        horizonDays: 365,
        recurrenceRule: { frequency: "yearly", month: 2, monthDay: 29 },
      });
      expect(feb29Clamp.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2024-02-29T09:00",
        "2025-02-28T09:00",
      ]);

      // America/New_York spring-forward (2024-03-10 02:30 -> 03:00 EDT = 07:00Z)
      const springClock = createClockDeps("2024-03-09T07:00:00.000Z");
      const springDst = await createRecurringGroup(springClock.deps, userId, {
        title: "NY Spring DST",
        activityType: "task",
        calendarSystem: "gregorian",
        timezone: "America/New_York",
        startsAt: "2024-03-09T07:30:00.000Z", // 02:30 EST
        horizonDays: 2,
        recurrenceRule: { frequency: "daily", localTime: "02:30" },
      });
      expect(springDst.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2024-03-09T02:30",
        "2024-03-10T02:30",
        "2024-03-11T02:30",
      ]);
      expect(
        springDst.occurrences.map((o) => o.scheduledAt?.toISOString()),
      ).toEqual([
        "2024-03-09T07:30:00.000Z",
        "2024-03-10T07:00:00.000Z",
        "2024-03-11T06:30:00.000Z",
      ]);

      // America/New_York fall-back (2024-11-03 01:30 picks earlier instant 05:30Z EDT; Nov 4 01:30 EST is 49h after Nov 2 01:30 EDT)
      const fallClock = createClockDeps("2024-11-02T05:00:00.000Z");
      const fallDst = await createRecurringGroup(fallClock.deps, userId, {
        title: "NY Fall DST",
        activityType: "task",
        calendarSystem: "gregorian",
        timezone: "America/New_York",
        startsAt: "2024-11-02T05:30:00.000Z", // 01:30 EDT
        horizonDays: 3,
        recurrenceRule: { frequency: "daily", localTime: "01:30" },
      });
      expect(fallDst.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2024-11-02T01:30",
        "2024-11-03T01:30",
        "2024-11-04T01:30",
      ]);
      expect(fallDst.occurrences.map((o) => o.scheduledAt?.toISOString())).toEqual([
        "2024-11-02T05:30:00.000Z",
        "2024-11-03T05:30:00.000Z",
        "2024-11-04T06:30:00.000Z",
      ]);
    });

    it("5. handles 'Only this occurrence' detachment, 'This and following' preservation + change_log, 'Cancel following', 'Stop group', and non-cascading soft-delete", async () => {
      const userA = await createIsolatedUser("UTC");
      const userB = await createIsolatedUser("UTC");
      const { deps, setClock } = createClockDeps("2026-04-06T08:00:00.000Z");

      // Mon(1), Wed(3), Fri(5) starting Mon Apr 6, 2026 for 14 days
      const created = await createRecurringGroup(deps, userA, {
        title: "Workout",
        activityType: "task",
        timezone: "UTC",
        startsAt: "2026-04-06T09:00:00.000Z",
        horizonDays: 14, // Apr 6, 8, 10, 13, 15, 17, 20
        recurrenceRule: {
          frequency: "weekly",
          weekdays: [1, 3, 5],
          template: { title: "Workout v1", priority: 1 },
        },
      });
      expect(created.occurrences.map((o) => o.occurrenceKey)).toEqual([
        "2026-04-06T09:00", // [0] Mon Apr 6 (past)
        "2026-04-08T09:00", // [1] Wed Apr 8 (completed past)
        "2026-04-10T09:00", // [2] Fri Apr 10 (edit-following target)
        "2026-04-13T09:00", // [3] Mon Apr 13 (detached)
        "2026-04-15T09:00", // [4] Wed Apr 15 (mutable -> pruned)
        "2026-04-17T09:00", // [5] Fri Apr 17 (completed)
        "2026-04-20T09:00", // [6] Mon Apr 20 (mutable -> updated in-place)
      ]);

      const monApr6 = created.occurrences[0]!;
      const wedApr8 = created.occurrences[1]!;
      const friApr10 = created.occurrences[2]!;
      const monApr13 = created.occurrences[3]!;
      const wedApr15 = created.occurrences[4]!;
      const friApr17 = created.occurrences[5]!;
      const monApr20 = created.occurrences[6]!;

      // Ordinary completion + My Day planning on Wed Apr 8 MUST NOT detach
      const completedWedApr8 = await updateActivity(deps, userA, wedApr8.id, {
        completionState: "completed",
        plannedForDate: "2026-04-08",
        baseServerRevision: wedApr8.serverRevision,
      });
      expect(completedWedApr8.isDetached).toBe(false);
      expect(completedWedApr8.overriddenFields).toEqual([]);

      // "Only this occurrence" edit on Mon Apr 13 detaches and persists overriddenFields in PG
      const detachedMonApr13 = await updateActivity(deps, userA, monApr13.id, {
        title: "Solo Trail Run",
        priority: 3,
        baseServerRevision: monApr13.serverRevision,
      });
      expect(detachedMonApr13.isDetached).toBe(true);
      expect(detachedMonApr13.overriddenFields).toEqual(["title", "priority"]);

      // Complete Fri Apr 17 as well
      await updateActivity(deps, userA, friApr17.id, {
        completionState: "completed",
        baseServerRevision: friApr17.serverRevision,
      });

      // Cancel single occurrence Mon Apr 6 sets isDetached + completionState='cancelled'
      const cancelledMonApr6 = await updateActivity(deps, userA, monApr6.id, {
        completionState: "cancelled",
        baseServerRevision: monApr6.serverRevision,
      });
      expect(cancelledMonApr6.isDetached).toBe(true);
      expect(cancelledMonApr6.overriddenFields).toEqual(["completionState"]);

      // "This and following" from Fri Apr 10 switching to Sun(0), Mon(1), Fri(5)
      setClock("2026-04-09T12:00:00.000Z");
      const edited = await editRecurringFollowing(
        deps,
        userA,
        created.group.id,
        {
          fromActivityId: friApr10.id,
          baseServerRevision: created.group.serverRevision,
          horizonDays: 14,
          recurrenceRule: {
            frequency: "weekly",
            weekdays: [0, 1, 5],
            template: { title: "Workout v2", priority: 3 },
          },
        },
      );
      expect(edited.group.ruleVersion).toBe(2);
      expect(edited.ruleVersions).toHaveLength(2);

      const byKey = new Map(edited.occurrences.map((o) => [o.occurrenceKey!, o]));
      expect(byKey.get("2026-04-06T09:00")?.completionState).toBe("cancelled");
      expect(byKey.get("2026-04-08T09:00")?.completionState).toBe("completed");
      expect(byKey.get("2026-04-08T09:00")?.generatedByRuleVersion).toBe(1);

      expect(byKey.get("2026-04-10T09:00")?.id).toBe(friApr10.id);
      expect(byKey.get("2026-04-10T09:00")?.title).toBe("Workout v2");
      expect(byKey.get("2026-04-10T09:00")?.generatedByRuleVersion).toBe(2);

      expect(byKey.get("2026-04-13T09:00")?.title).toBe("Solo Trail Run");
      expect(byKey.get("2026-04-13T09:00")?.isDetached).toBe(true);
      expect(byKey.get("2026-04-13T09:00")?.generatedByRuleVersion).toBe(1);

      expect(byKey.get("2026-04-17T09:00")?.title).toBe("Workout v1");
      expect(byKey.get("2026-04-17T09:00")?.completionState).toBe("completed");

      expect(byKey.get("2026-04-20T09:00")?.id).toBe(monApr20.id);
      expect(byKey.get("2026-04-20T09:00")?.title).toBe("Workout v2");

      // Wed Apr 15 was mutable & pruned -> soft deleted in PG
      expect(byKey.has("2026-04-15T09:00")).toBe(false);
      const deletedWed = await deps.uow.execute((repos) =>
        repos.activities.findById(userA, wedApr15.id, { includeDeleted: true }),
      );
      expect(deletedWed?.deletedAt).not.toBeNull();

      // New Sunday Apr 12 & Sunday Apr 19 generated under v2; archive Apr 19 to verify cancelFollowing preserves archived rows too
      const sunApr12 = byKey.get("2026-04-12T09:00")!;
      const sunApr19 = byKey.get("2026-04-19T09:00")!;
      expect(sunApr19.generatedByRuleVersion).toBe(2);
      await archiveActivity(deps, userA, sunApr19.id, {
        baseServerRevision: sunApr19.serverRevision,
      });

      // Verify change_log recorded rule version, group update, and activity mutations
      const logs = await db
        .select()
        .from(changeLog)
        .where(eq(changeLog.userId, userA));
      expect(
        logs.some(
          (l) =>
            l.entityType === "recurrence_rule_version" &&
            l.relatedEntityId === created.group.id,
        ),
      ).toBe(true);
      expect(
        logs.some(
          (l) =>
            l.entityType === "recurring_activity_group" &&
            l.entityId === created.group.id &&
            l.operationKind === "update",
        ),
      ).toBe(true);
      expect(
        logs.some(
          (l) =>
            l.entityType === "activity" &&
            l.entityId === wedApr15.id &&
            l.operationKind === "delete",
        ),
      ).toBe(true);

      // "Cancel following" from Apr 13 onward cancels mutable open non-detached rows >= Apr 13 (Apr 20 + Apr 24 etc., NOT Apr 13 detached, NOT Apr 17 completed, NOT Apr 19 archived, NOT Apr 10 past)
      const cancelled = await cancelRecurringFollowing(
        deps,
        userA,
        created.group.id,
        {
          fromActivityId: monApr13.id,
          baseServerRevision: edited.group.serverRevision,
        },
      );
      expect(cancelled.group.endsAt?.getTime()).toBe(
        monApr13.scheduledAt!.getTime() - 1,
      );
      const cancelledIds = new Set(cancelled.cancelledActivities.map((a) => a.id));
      expect(cancelledIds.has(monApr20.id)).toBe(true);
      expect(cancelledIds.has(monApr13.id)).toBe(false);
      expect(cancelledIds.has(friApr17.id)).toBe(false);
      expect(cancelledIds.has(sunApr19.id)).toBe(false);
      expect(cancelledIds.has(friApr10.id)).toBe(false);

      // "Stop group" from Apr 10 onward cancels Fri Apr 10 & Sun Apr 12 (open) while preserving completed/detached/archived/cancelled-following
      const stopped = await stopRecurringGroup(deps, userA, created.group.id, {
        cutoffAt: friApr10.scheduledAt!.toISOString(),
        baseServerRevision: cancelled.group.serverRevision,
      });
      expect(stopped.group.state).toBe("stopped");
      expect(stopped.group.stoppedAt).not.toBeNull();
      expect(stopped.cancelledActivities.map((a) => a.id)).toEqual([
        friApr10.id,
        sunApr12.id,
      ]);

      // Further generation is blocked with 422 INVALID_LIFECYCLE_TRANSITION
      await expect(
        generateRecurringOccurrences(deps, userA, created.group.id, {
          horizonDays: 30,
        }),
      ).rejects.toMatchObject({
        code: "INVALID_LIFECYCLE_TRANSITION",
        httpStatus: 422,
      });

      // List & tenant isolation
      expect(await listRecurringGroups(deps, userA, { state: "stopped" })).toHaveLength(1);
      expect(await listRecurringGroups(deps, userB)).toHaveLength(0);
      await expect(getRecurringGroup(deps, userB, created.group.id)).rejects.toThrow(
        NotFoundError,
      );

      // Soft-delete preserves child activities (ON DELETE RESTRICT / no cascade)
      const deletedGroup = await softDeleteRecurringGroup(
        deps,
        userA,
        created.group.id,
        { baseServerRevision: stopped.group.serverRevision },
      );
      expect(deletedGroup.deletedAt).not.toBeNull();

      // Physical DELETE on recurring_activity_groups is blocked by ON DELETE RESTRICT while child rows exist
      await expect(
        db
          .delete(recurringActivityGroups)
          .where(
            and(
              eq(recurringActivityGroups.userId, userA),
              eq(recurringActivityGroups.id, created.group.id),
            ),
          ),
      ).rejects.toThrow();

      // Child activities remain intact after soft-delete
      const preservedDetached = await deps.uow.execute((repos) =>
        repos.activities.findById(userA, monApr13.id),
      );
      expect(preservedDetached).not.toBeNull();
      expect(preservedDetached?.deletedAt).toBeNull();

      // Restore group cleanly
      const restored = await restoreRecurringGroup(deps, userA, created.group.id, {
        baseServerRevision: deletedGroup.serverRevision,
      });
      expect(restored.deletedAt).toBeNull();
      expect(restored.state).toBe("stopped");
    });

    it("6. handles 09:00 -> 10:00 -> 09:00 revert (restoring rule-pruned occurrences while preserving user deletes, detached, and terminal rows) in live PG", async () => {
      const userId = await createIsolatedUser("UTC");
      const { deps } = createClockDeps("2026-04-01T08:00:00.000Z");

      const created = await createRecurringGroup(deps, userId, {
        title: "Daily Standup",
        activityType: "task",
        timezone: "UTC",
        startsAt: "2026-04-01T09:00:00.000Z",
        horizonDays: 5, // Apr 1..6
        recurrenceRule: { frequency: "daily", localTime: "09:00" },
      });
      const apr2 = created.occurrences[1]!;
      const apr3 = created.occurrences[2]!;
      const apr4 = created.occurrences[3]!;
      const apr5 = created.occurrences[4]!;
      const apr6 = created.occurrences[5]!;

      // Explicit user delete on Apr 3, complete Apr 2, cancel Apr 4, detach Apr 5
      const userDeletedApr3 = await softDeleteActivity(deps, userId, apr3.id, {
        baseServerRevision: apr3.serverRevision,
      });
      expect(userDeletedApr3.isDetached).toBe(true);
      expect(userDeletedApr3.overriddenFields).toContain("deletedAt");

      await updateActivity(deps, userId, apr2.id, {
        completionState: "completed",
        baseServerRevision: apr2.serverRevision,
      });
      await updateActivity(deps, userId, apr4.id, {
        completionState: "cancelled",
        baseServerRevision: apr4.serverRevision,
      });
      await updateActivity(deps, userId, apr5.id, {
        title: "Detached Apr 5",
        baseServerRevision: apr5.serverRevision,
      });

      // Step 1: Shift 09:00 -> 10:00 from Apr 2 onward (Apr 6 09:00 is mutable & rule-pruned)
      const shifted10 = await editRecurringFollowing(deps, userId, created.group.id, {
        effectiveFrom: "2026-04-02T09:00:00.000Z",
        baseServerRevision: created.group.serverRevision,
        horizonDays: 6, // Apr 2..8
        recurrenceRule: {
          frequency: "daily",
          localTime: "10:00",
          template: { title: "Daily Standup 10:00" },
        },
      });
      const prunedApr6 = await deps.uow.execute((repos) =>
        repos.activities.findById(userId, apr6.id, { includeDeleted: true }),
      );
      expect(prunedApr6?.deletedAt).not.toBeNull();
      expect(prunedApr6?.isDetached).toBe(false);

      // Step 2: Revert 10:00 -> 09:00 from Apr 2 onward
      const reverted09 = await editRecurringFollowing(deps, userId, created.group.id, {
        effectiveFrom: "2026-04-02T09:00:00.000Z",
        baseServerRevision: shifted10.group.serverRevision,
        horizonDays: 6,
        recurrenceRule: {
          frequency: "daily",
          localTime: "09:00",
          template: { title: "Daily Standup Restored", priority: 2 },
        },
      });

      const byKey = new Map(
        reverted09.occurrences.map((o) => [o.occurrenceKey!, o]),
      );
      // Rule-pruned Apr 6 09:00 restored in-place with updated v3 metadata!
      expect(byKey.get("2026-04-06T09:00")?.id).toBe(apr6.id);
      expect(byKey.get("2026-04-06T09:00")?.deletedAt).toBeNull();
      expect(byKey.get("2026-04-06T09:00")?.title).toBe("Daily Standup Restored");
      expect(byKey.get("2026-04-06T09:00")?.generatedByRuleVersion).toBe(3);

      // Intermediate new days (Apr 7, Apr 8) also generated cleanly at 09:00; 10:00 pruned
      expect(byKey.has("2026-04-07T09:00")).toBe(true);
      expect(byKey.has("2026-04-08T09:00")).toBe(true);
      expect(byKey.has("2026-04-06T10:00")).toBe(false);

      // Explicit user delete (Apr 3), completed (Apr 2), cancelled (Apr 4), and detached (Apr 5) ALL preserved!
      expect(byKey.has("2026-04-03T09:00")).toBe(false);
      const stillUserDeletedApr3 = await deps.uow.execute((repos) =>
        repos.activities.findById(userId, apr3.id, { includeDeleted: true }),
      );
      expect(stillUserDeletedApr3?.deletedAt).not.toBeNull();
      expect(stillUserDeletedApr3?.isDetached).toBe(true);
      expect(byKey.get("2026-04-02T09:00")?.completionState).toBe("completed");
      expect(byKey.get("2026-04-04T09:00")?.completionState).toBe("cancelled");
      expect(byKey.get("2026-04-05T09:00")?.title).toBe("Detached Apr 5");
    });

    it("7. supersedes older ruleVersions on earlier boundary, protects past occurrences (422), isolates per-version timezone/calendar snapshots, and serializes concurrent generateRecurringOccurrences in PG", async () => {
      const userId = await createIsolatedUser("Asia/Tehran");
      const { deps, setClock } = createClockDeps("2026-04-01T08:00:00.000Z");

      // Create daily 09:00 UTC starting Apr 1
      const created = await createRecurringGroup(deps, userId, {
        title: "Chronology Guard",
        activityType: "task",
        calendarSystem: "gregorian",
        monthDayOverflowPolicy: "skip",
        timezone: "UTC",
        startsAt: "2026-04-01T09:00:00.000Z",
        horizonDays: 5, // Apr 1..6
        recurrenceRule: {
          frequency: "daily",
          localTime: "09:00",
          template: { title: "v1 09:00 UTC" },
        },
      });

      // First forward edit: from Apr 5 -> 10:00 UTC (v2)
      const editV2 = await editRecurringFollowing(deps, userId, created.group.id, {
        effectiveFrom: "2026-04-05T00:00:00.000Z",
        baseServerRevision: created.group.serverRevision,
        horizonDays: 5,
        recurrenceRule: {
          frequency: "daily",
          localTime: "10:00",
          template: { title: "v2 10:00 UTC" },
        },
      });
      expect(editV2.group.ruleVersion).toBe(2);

      // Second forward edit with EARLIER boundary: from Apr 2 -> 11:00 UTC (v3) MUST supersede v2 at Apr 5+!
      const editV3 = await editRecurringFollowing(deps, userId, created.group.id, {
        effectiveFrom: "2026-04-02T00:00:00.000Z",
        baseServerRevision: editV2.group.serverRevision,
        horizonDays: 6, // up to Apr 8
        recurrenceRule: {
          frequency: "daily",
          localTime: "11:00",
          template: { title: "v3 11:00 UTC" },
        },
      });
      expect(editV3.group.ruleVersion).toBe(3);

      // Re-generating further up to Apr 10 MUST still apply v3 (11:00), NEVER reactivating v2 (10:00) on Apr 5+!
      const afterExtend = await generateRecurringOccurrences(
        deps,
        userId,
        created.group.id,
        { until: "2026-04-10T23:59:59.000Z" },
      );
      const keysApr1To10 = afterExtend.occurrences.map((o) => [
        o.occurrenceKey,
        o.generatedByRuleVersion,
      ]);
      expect(keysApr1To10).toEqual([
        ["2026-04-01T09:00", 1],
        ["2026-04-02T11:00", 3],
        ["2026-04-03T11:00", 3],
        ["2026-04-04T11:00", 3],
        ["2026-04-05T11:00", 3],
        ["2026-04-06T11:00", 3],
        ["2026-04-07T11:00", 3],
        ["2026-04-08T11:00", 3],
        ["2026-04-09T11:00", 3],
        ["2026-04-10T11:00", 3],
      ]);

      // Advance clock to Apr 4 and try selecting past open Apr 2 occurrence -> 422 INVALID_TIME_RANGE; Apr 2 title unchanged!
      setClock("2026-04-04T12:00:00.000Z");
      const apr2Occ = afterExtend.occurrences.find(
        (o) => o.occurrenceKey === "2026-04-02T11:00",
      )!;
      await expect(
        editRecurringFollowing(deps, userId, created.group.id, {
          fromActivityId: apr2Occ.id,
          baseServerRevision: afterExtend.group.serverRevision,
          recurrenceRule: {
            frequency: "daily",
            localTime: "11:00",
            template: { title: "Rewritten History" },
          },
        }),
      ).rejects.toMatchObject({ code: "INVALID_TIME_RANGE", httpStatus: 422 });
      await expect(
        cancelRecurringFollowing(deps, userId, created.group.id, {
          fromActivityId: apr2Occ.id,
          baseServerRevision: afterExtend.group.serverRevision,
        }),
      ).rejects.toMatchObject({ code: "INVALID_TIME_RANGE", httpStatus: 422 });
      const preservedApr2 = await deps.uow.execute((repos) =>
        repos.activities.findById(userId, apr2Occ.id),
      );
      expect(preservedApr2?.title).toBe("v3 11:00 UTC");

      // Change timezone & calendar for future occurrences (Apr 12 onward -> Asia/Tehran + jalali + clamp_last_day)
      // Existing/historical v1..v3 snapshots must stay immutable in UTC + gregorian!
      setClock("2026-04-11T08:00:00.000Z");
      const tzChanged = await editRecurringFollowing(deps, userId, created.group.id, {
        effectiveFrom: "2026-04-12T00:00:00.000Z",
        baseServerRevision: afterExtend.group.serverRevision,
        calendarSystem: "jalali",
        monthDayOverflowPolicy: "clamp_last_day",
        timezone: "Asia/Tehran",
        horizonDays: 3,
        recurrenceRule: {
          frequency: "daily",
          localTime: "15:00",
          template: { title: "v4 Tehran Jalali" },
        },
      });
      expect(tzChanged.ruleVersions[0]!.ruleJson.timezone).toBe("UTC");
      expect(tzChanged.ruleVersions[0]!.ruleJson.calendarSystem).toBe("gregorian");
      expect(tzChanged.occurrences.find((o) => o.occurrenceKey === "2026-04-01T09:00")?.scheduledAt?.toISOString()).toBe("2026-04-01T09:00:00.000Z");
      expect(tzChanged.occurrences.find((o) => o.occurrenceKey === "2026-04-12T15:00")?.scheduledAt?.toISOString()).toBe("2026-04-12T11:30:00.000Z");

      // Concurrent generateRecurringOccurrences calls serialize via SELECT ... FOR UPDATE with ZERO unique constraint failures
      const [concurrentA, concurrentB] = await Promise.all([
        generateRecurringOccurrences(deps, userId, created.group.id, {
          until: "2026-04-18T23:59:59.000Z",
        }),
        generateRecurringOccurrences(deps, userId, created.group.id, {
          until: "2026-04-18T23:59:59.000Z",
        }),
      ]);
      const createdTotals =
        concurrentA.createdOccurrences.length +
        concurrentB.createdOccurrences.length;
      expect(createdTotals).toBe(4); // Apr 15, 16, 17, 18 created once total across both racing transactions
      expect(concurrentA.occurrences.map((o) => o.occurrenceKey)).toEqual(
        concurrentB.occurrences.map((o) => o.occurrenceKey),
      );
    });
  },
);
