import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UseCaseDeps } from "../../../application/ports";
import {
  createActivity,
  createGoal,
  deleteHabitCheckin,
  getActivity,
  getGoal,
  linkRelation,
  listHabitCheckins,
  recordHabitCheckin,
  restoreHabitCheckin,
} from "../../../application/use-cases";
import { ConflictError, InvariantViolationError } from "../../../domain/errors";
import { getHabitTodayIso } from "../../../domain/policies";
import {
  addDaysToIsoDate,
  getGregorianDayOfWeek,
  parseIsoDate,
} from "../../../shared/date-time";
import { createUseCaseDeps } from "../../container";
import {
  type LifeOsDatabase,
  createDb,
  createPool,
  loadEnvIfPresent,
} from "../../db";
import { getDefaultMigrationsFolder, runMigrations } from "../../db/migrate";
import {
  activities,
  activityGoals,
  appUsers,
  changeLog,
  goals,
  habitCheckins,
  habitTargetVersions,
} from "../../db/schema";
import { createDrizzleUnitOfWork } from "../index";

loadEnvIfPresent();

describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.DATABASE_URL)(
  "Drizzle HabitCheckinRepository & ProgressReader (live PG)",
  () => {
    let pool: Pool;
    let db: LifeOsDatabase;
    let realDeps: UseCaseDeps;
    const createdUserIds: string[] = [];

    async function createIsolatedUser(timezone = "Asia/Tehran"): Promise<string> {
      const userId = randomUUID();
      createdUserIds.push(userId);
      await db.insert(appUsers).values({
        id: userId,
        displayName: "Habit Check-in Integration User",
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

      realDeps = createUseCaseDeps(db);
    });

    afterAll(async () => {
      if (db && createdUserIds.length > 0) {
        await db.delete(changeLog).where(inArray(changeLog.userId, createdUserIds));
        await db
          .delete(activityGoals)
          .where(inArray(activityGoals.userId, createdUserIds));
        await db
          .delete(habitCheckins)
          .where(inArray(habitCheckins.userId, createdUserIds));
        await db.delete(habitTargetVersions).where(inArray(habitTargetVersions.userId, createdUserIds));
        await db.delete(activities).where(inArray(activities.userId, createdUserIds));
        await db.delete(goals).where(inArray(goals.userId, createdUserIds));
        await db.delete(appUsers).where(inArray(appUsers.id, createdUserIds));
      }
      if (pool) {
        await pool.end();
      }
    });

    it("1. records Completed & Missed check-ins on persistent Habit, upserts same date with server_revision & change_log", async () => {
      const userId = await createIsolatedUser("Asia/Tehran");
      const { deps, setClock } = createClockDeps("2026-12-01T08:00:00.000Z");

      const habit = await createActivity(deps, userId, {
        type: "habit",
        title: "مطالعه روزانه",
        habitTimezone: "Asia/Tehran",
        habitMeasurement: "duration",
        habitTargetValue: 30,
        habitTargetUnit: "minute",
      });

      setClock("2026-12-03T10:00:00.000Z");

      const missed = await recordHabitCheckin(deps, userId, habit.id, {
        occurrenceDate: "2026-12-02",
        isCompleted: false,
        note: "خسته بودم",
      });
      expect(missed.checkin.isCompleted).toBe(false);
      expect(missed.checkin.serverRevision).toBe(1);
      expect(missed.overview.habit.completionState).toBe("open");

      setClock("2026-12-03T10:05:00.000Z");
      const upserted = await recordHabitCheckin(deps, userId, habit.id, {
        occurrenceDate: "2026-12-02",
        isCompleted: true,
        recordedValue: 35,
        baseServerRevision: 1,
        expectedCheckinId: missed.checkin.id,
      });
      expect(upserted.checkin.id).toBe(missed.checkin.id);
      expect(upserted.checkin.isCompleted).toBe(true);
      expect(upserted.checkin.recordedValue).toBe(35);
      expect(upserted.checkin.note).toBe("خسته بودم");
      expect(upserted.checkin.serverRevision).toBe(2);

      const persistedHabit = await getActivity(deps, userId, habit.id);
      expect(persistedHabit.completionState).toBe("open");
      expect(persistedHabit.completedAt).toBeNull();

      const logs = await db
        .select()
        .from(changeLog)
        .where(
          and(
            eq(changeLog.userId, userId),
            eq(changeLog.entityType, "habit_checkin"),
            eq(changeLog.entityId, missed.checkin.id),
          ),
        );
      expect(logs.map((entry) => entry.operationKind)).toEqual([
        "create",
        "update",
      ]);
      expect(logs.map((entry) => Number(entry.entityRevision))).toEqual([1, 2]);
      expect(logs[0]?.relatedEntityId).toBe(habit.id);

      // Direct repo create for the same active (activityId, occurrenceDate) maps PG 23505 to DUPLICATE_CHECKIN.
      await expect(
        deps.uow.execute((repos) =>
          repos.habitCheckins!.create({
            id: randomUUID(),
            userId,
            activityId: habit.id,
            occurrenceDate: "2026-12-02",
            isCompleted: true,
            recordedValue: null,
            note: null,
            recordedAt: new Date("2026-12-03T10:10:00.000Z"),
            clientRecordedAt: null,
            deletedAt: null,
            updatedAt: new Date("2026-12-03T10:10:00.000Z"),
            serverRevision: 1,
          }),
        ),
      ).rejects.toMatchObject({
        code: "DUPLICATE_CHECKIN",
        httpStatus: 409,
      });
    });

    it("2. supports backfill (occurrenceDate 2 days ago != server recordedAt) with recordedValue and note", async () => {
      const userId = await createIsolatedUser("Asia/Tehran");
      const { deps, setClock } = createClockDeps("2026-12-01T07:00:00.000Z");

      const habit = await createActivity(deps, userId, {
        type: "habit",
        title: "نوشیدن آب",
        habitTimezone: "Asia/Tehran",
        habitMeasurement: "quantity",
        habitTargetValue: 8,
        habitTargetUnit: "glass",
      });

      setClock("2026-12-03T14:30:00.000Z");
      const backfilled = await recordHabitCheckin(deps, userId, habit.id, {
        occurrenceDate: "2026-12-01",
        isCompleted: true,
        recordedValue: 7.5,
        note: "Backfill from two days ago",
        clientRecordedAt: "2026-12-03T14:25:00.000Z",
      });

      expect(backfilled.checkin.occurrenceDate).toBe("2026-12-01");
      expect(backfilled.checkin.recordedAt.toISOString()).toBe(
        "2026-12-03T14:30:00.000Z",
      );
      expect(backfilled.checkin.clientRecordedAt?.toISOString()).toBe(
        "2026-12-03T14:25:00.000Z",
      );
      expect(backfilled.checkin.recordedValue).toBe(7.5);
      expect(backfilled.checkin.note).toBe("Backfill from two days ago");

      const listed = await listHabitCheckins(deps, userId, habit.id, {
        fromDate: "2026-12-01",
        toDate: "2026-12-03",
      });
      expect(listed.checkins).toHaveLength(1);
      expect(listed.checkins[0]?.id).toBe(backfilled.checkin.id);
    });

    it("3. rejects future date check-ins with FUTURE_CHECKIN_NOT_ALLOWED", async () => {
      const userId = await createIsolatedUser("Asia/Tehran");
      const { deps } = createClockDeps("2026-12-03T10:00:00.000Z");

      const habit = await createActivity(deps, userId, {
        type: "habit",
        title: "مدیتیشن",
        habitTimezone: "Asia/Tehran",
      });

      await expect(
        recordHabitCheckin(deps, userId, habit.id, {
          occurrenceDate: "2026-12-04",
          isCompleted: true,
        }),
      ).rejects.toSatisfy(
        (err: unknown) =>
          err instanceof InvariantViolationError &&
          err.code === "FUTURE_CHECKIN_NOT_ALLOWED",
      );
    });

    it("4. soft-deletes check-in, restores it, and throws DUPLICATE_CHECKIN on conflict", async () => {
      const userId = await createIsolatedUser("Asia/Tehran");
      const { deps, setClock } = createClockDeps("2026-12-01T08:00:00.000Z");

      const habit = await createActivity(deps, userId, {
        type: "habit",
        title: "ورزش",
        habitTimezone: "Asia/Tehran",
      });

      setClock("2026-12-03T09:00:00.000Z");
      const first = await recordHabitCheckin(deps, userId, habit.id, {
        occurrenceDate: "2026-12-02",
        isCompleted: true,
      });

      setClock("2026-12-03T09:10:00.000Z");
      const deleted = await deleteHabitCheckin(
        deps,
        userId,
        habit.id,
        first.checkin.id,
        { baseServerRevision: 1 },
      );
      expect(deleted.deletedAt).not.toBeNull();
      expect(deleted.serverRevision).toBe(2);

      const activeList = await listHabitCheckins(deps, userId, habit.id);
      expect(activeList.checkins).toHaveLength(0);

      const listWithDeleted = await listHabitCheckins(deps, userId, habit.id, {
        includeDeleted: true,
      });
      expect(listWithDeleted.checkins).toHaveLength(1);
      expect(listWithDeleted.checkins[0]?.deletedAt).not.toBeNull();

      setClock("2026-12-03T09:20:00.000Z");
      const restored = await restoreHabitCheckin(
        deps,
        userId,
        habit.id,
        first.checkin.id,
        { baseServerRevision: 2 },
      );
      expect(restored.deletedAt).toBeNull();
      expect(restored.serverRevision).toBe(3);

      // Soft-delete again, create a new active check-in for the same date, then fail restore.
      setClock("2026-12-03T09:30:00.000Z");
      await deleteHabitCheckin(deps, userId, habit.id, first.checkin.id, {
        baseServerRevision: 3,
      });

      setClock("2026-12-03T09:40:00.000Z");
      await recordHabitCheckin(deps, userId, habit.id, {
        occurrenceDate: "2026-12-02",
        isCompleted: true,
      });

      await expect(
        restoreHabitCheckin(deps, userId, habit.id, first.checkin.id, {
          baseServerRevision: 4,
        }),
      ).rejects.toSatisfy(
        (err: unknown) =>
          err instanceof ConflictError && err.code === "DUPLICATE_CHECKIN",
      );

      // Verify direct repository restore also maps PG 23505 (uq_habit_checkin_active) to DUPLICATE_CHECKIN.
      await expect(
        deps.uow.execute((repos) =>
          repos.habitCheckins!.restore(userId, first.checkin.id, {
            updatedAt: new Date("2026-12-03T09:50:00.000Z"),
            serverRevision: 5,
            baseServerRevision: 4,
          }),
        ),
      ).rejects.toSatisfy(
        (err: unknown) =>
          err instanceof ConflictError && err.code === "DUPLICATE_CHECKIN",
      );
    });

    it("5. respects habit_timezone day boundaries (Asia/Tehran vs America/New_York)", async () => {
      const userId = await createIsolatedUser("UTC");
      // 2026-12-03T22:00:00Z -> 2026-12-04 01:30 in Asia/Tehran, 2026-12-03 17:00 in America/New_York
      const { deps } = createClockDeps("2026-12-03T22:00:00.000Z");

      const tehranHabit = await createActivity(deps, userId, {
        type: "habit",
        title: "عادت تهران",
        habitTimezone: "Asia/Tehran",
      });
      const nyHabit = await createActivity(deps, userId, {
        type: "habit",
        title: "NY Habit",
        habitTimezone: "America/New_York",
      });

      const tehranRes = await recordHabitCheckin(deps, userId, tehranHabit.id, {
        isCompleted: true,
      });
      const nyRes = await recordHabitCheckin(deps, userId, nyHabit.id, {
        isCompleted: true,
      });

      expect(tehranRes.checkin.occurrenceDate).toBe("2026-12-04");
      expect(tehranRes.overview.todayIso).toBe("2026-12-04");
      expect(nyRes.checkin.occurrenceDate).toBe("2026-12-03");
      expect(nyRes.overview.todayIso).toBe("2026-12-03");

      await expect(
        recordHabitCheckin(deps, userId, nyHabit.id, {
          occurrenceDate: "2026-12-04",
          isCompleted: true,
        }),
      ).rejects.toMatchObject({
        code: "FUTURE_CHECKIN_NOT_ALLOWED",
      });
    });

    it("6. computes Goal progress for a legacy completion_state='completed' Habit strictly from habit_checkins", async () => {
      const userId = await createIsolatedUser("Asia/Tehran");
      const goal = await createGoal(realDeps, userId, {
        title: "هدف سلامت پایدار",
      });
      const habit = await createActivity(realDeps, userId, {
        type: "habit",
        title: "دویدن روزانه",
        habitTimezone: "Asia/Tehran",
      });

      await linkRelation(realDeps, userId, {
        relationKind: "activity_goals",
        sourceId: habit.id,
        targetId: goal.id,
      });

      // Simulate legacy row where activities.completion_state was persisted as 'completed'
      await db
        .update(activities)
        .set({
          completionState: "completed",
          completedAt: new Date(),
        })
        .where(and(eq(activities.userId, userId), eq(activities.id, habit.id)));

      const initialGoal = await getGoal(realDeps, userId, goal.id);
      expect(initialGoal.progress.progress).toBe(0);

      const todayIso = getHabitTodayIso(habit, "Asia/Tehran", new Date());
      await recordHabitCheckin(
        realDeps,
        userId,
        habit.id,
        {
          occurrenceDate: todayIso,
          isCompleted: true,
        },
        "Asia/Tehran",
      );

      const afterTodayGoal = await getGoal(realDeps, userId, goal.id);
      expect(afterTodayGoal.progress.progress).toBe(100);

      const yesterdayIso = addDaysToIsoDate(todayIso, -1);
      await recordHabitCheckin(
        realDeps,
        userId,
        habit.id,
        {
          occurrenceDate: yesterdayIso,
          isCompleted: false,
        },
        "Asia/Tehran",
      );

      const afterMissedGoal = await getGoal(realDeps, userId, goal.id);
      expect(afterMissedGoal.progress.progress).toBe(50);
    });

    it("7. rejects stale baseServerRevision after delete with 409 REVISION_CONFLICT and keeps 0 active rows in PostgreSQL", async () => {
      const userId = await createIsolatedUser("Asia/Tehran");
      const { deps, setClock } = createClockDeps("2026-12-01T08:00:00.000Z");

      const habit = await createActivity(deps, userId, {
        type: "habit",
        title: "تست تداخل حذف",
        habitTimezone: "Asia/Tehran",
      });

      setClock("2026-12-03T10:00:00.000Z");
      const created = await recordHabitCheckin(deps, userId, habit.id, {
        occurrenceDate: "2026-12-03",
        isCompleted: true,
      });

      await deleteHabitCheckin(deps, userId, habit.id, created.checkin.id, {
        baseServerRevision: 1,
      });

      await expect(
        recordHabitCheckin(deps, userId, habit.id, {
          occurrenceDate: "2026-12-03",
          isCompleted: false,
          baseServerRevision: 1,
        }),
      ).rejects.toSatisfy(
        (err: unknown) =>
          err instanceof ConflictError &&
          err.code === "REVISION_CONFLICT" &&
          err.httpStatus === 409,
      );

      const activeRows = await db
        .select()
        .from(habitCheckins)
        .where(
          and(
            eq(habitCheckins.userId, userId),
            eq(habitCheckins.activityId, habit.id),
            eq(habitCheckins.occurrenceDate, "2026-12-03"),
          ),
        );
      expect(activeRows.filter((row) => row.deletedAt === null)).toHaveLength(0);
      const replacement = await recordHabitCheckin(deps, userId, habit.id, {
        occurrenceDate: "2026-12-03",
        isCompleted: true,
      });
      expect(replacement.checkin.serverRevision).toBe(created.checkin.serverRevision);
      await expect(recordHabitCheckin(deps, userId, habit.id, {
        occurrenceDate: "2026-12-03",
        isCompleted: false,
        expectedCheckinId: created.checkin.id,
        baseServerRevision: created.checkin.serverRevision,
      })).rejects.toMatchObject({ code: "REVISION_CONFLICT", httpStatus: 409 });
      expect((await listHabitCheckins(deps, userId, habit.id)).checkins)
        .toMatchObject([{ id: replacement.checkin.id, isCompleted: true, serverRevision: 1 }]);
    });

    it("8. computes 100% Goal progress for a 3-day-per-week habit without penalizing off-days", async () => {
      const userId = await createIsolatedUser("Asia/Tehran");
      const todayIso = getHabitTodayIso(
        { habitTimezone: "Asia/Tehran" },
        "Asia/Tehran",
        new Date(),
      );
      const scheduledDates = [
        addDaysToIsoDate(todayIso, -4),
        addDaysToIsoDate(todayIso, -2),
        todayIso,
      ];
      const daysOfWeek = scheduledDates.map((iso) => {
        const { year, month, day } = parseIsoDate(iso);
        return getGregorianDayOfWeek(year, month, day);
      });

      const goal = await createGoal(realDeps, userId, {
        title: "هدف عادت هفتگی",
      });
      const habit = await createActivity(realDeps, userId, {
        type: "habit",
        title: "ورزش ۳ روز در هفته",
        habitTimezone: "Asia/Tehran",
        habitScheduleRule: {
          frequency: "weekly",
          daysOfWeek,
        },
      });

      // Backdate habit creation 6 days ago so off-days (-5, -3, -1) are inside the active window
      await db
        .update(activities)
        .set({
          createdAt: new Date(Date.now() - 6 * 86_400_000),
        })
        .where(and(eq(activities.userId, userId), eq(activities.id, habit.id)));

      await linkRelation(realDeps, userId, {
        relationKind: "activity_goals",
        sourceId: habit.id,
        targetId: goal.id,
      });

      for (const occurrenceDate of scheduledDates) {
        await recordHabitCheckin(
          realDeps,
          userId,
          habit.id,
          { occurrenceDate, isCompleted: true },
          "Asia/Tehran",
        );
      }

      const goalAfterScheduled = await getGoal(realDeps, userId, goal.id);
      expect(goalAfterScheduled.progress.progress).toBe(100);
    });
  },
);
