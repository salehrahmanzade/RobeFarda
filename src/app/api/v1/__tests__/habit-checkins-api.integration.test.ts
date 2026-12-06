import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TEST_USER_HEADER } from "@/infrastructure/auth/session";
import {
  type LifeOsDatabase,
  closeDbPool,
  getDb,
  loadEnvIfPresent,
} from "@/infrastructure/db";
import { getDefaultMigrationsFolder, runMigrations } from "@/infrastructure/db/migrate";
import {
  activities,
  activityGoals,
  appUsers,
  changeLog,
  goals,
  habitCheckins,
  habitTargetVersions,
} from "@/infrastructure/db/schema";
import { getHabitTodayIso } from "@/domain/policies";
import {
  type HabitCheckinRecord,
  type HabitCheckinsListResult,
  type HabitOverviewRecord,
  type RecordHabitCheckinResult,
  createApiClient,
} from "@/shared/api/client";
import { addDaysToIsoDate } from "@/shared/date-time";
import { POST as postActivity } from "../activities/route";
import {
  GET as getActivityCheckins,
  POST as postActivityCheckin,
} from "../activities/[id]/checkins/route";
import { DELETE as deleteActivityCheckin } from "../activities/[id]/checkins/[checkinId]/route";
import { POST as restoreActivityCheckin } from "../activities/[id]/checkins/[checkinId]/restore/route";
import { POST as postGoal } from "../goals/route";
import { GET as getGoalById } from "../goals/[id]/route";
import { GET as getHabitsOverview } from "../habits/overview/route";
import { POST as linkRelationRoute } from "../relations/link/route";

loadEnvIfPresent();

interface ApiEnvelope<TData = unknown> {
  readonly ok: boolean;
  readonly data?: TData;
  readonly meta?: Record<string, unknown>;
  readonly error?: {
    readonly code: string;
    readonly message: string;
    readonly details?: Record<string, unknown>;
  };
}

function makeRequest(
  path: string,
  options: {
    readonly method?: string;
    readonly userId?: string;
    readonly json?: unknown;
  } = {},
): Request {
  const headers = new Headers();
  if (options.userId) {
    headers.set(TEST_USER_HEADER, options.userId);
  }
  let body: string | undefined;
  if (options.json !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(options.json);
  }
  return new Request(`http://localhost:3000${path}`, {
    method: options.method ?? "GET",
    headers,
    body,
  });
}

function idCtx(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

function checkinCtx(
  id: string,
  checkinId: string,
): { params: Promise<{ id: string; checkinId: string }> } {
  return { params: Promise.resolve({ id, checkinId }) };
}

async function readJson<TData = Record<string, unknown>>(
  response: Response,
): Promise<ApiEnvelope<TData>> {
  return (await response.json()) as ApiEnvelope<TData>;
}

describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.DATABASE_URL)(
  "Habit Check-ins REST API v1 Route Handlers (live PG integration)",
  () => {
    let db: LifeOsDatabase;
    let userA: string;
    let userB: string;
    const createdUserIds: string[] = [];

    async function createIsolatedUser(
      displayName: string,
      timezone = "Asia/Tehran",
    ): Promise<string> {
      const userId = randomUUID();
      createdUserIds.push(userId);
      await db.insert(appUsers).values({
        id: userId,
        displayName,
        timezone,
        locale: "fa-IR",
        calendarPreference: "jalali",
      });
      return userId;
    }

    beforeAll(async () => {
      if (process.env.TEST_DATABASE_URL) {
        process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
      }
      await closeDbPool();
      db = getDb();

      await runMigrations({
        db,
        migrationsFolder: getDefaultMigrationsFolder(),
      });

      userA = await createIsolatedUser("Habit API User A");
      userB = await createIsolatedUser("Habit API User B");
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
      await closeDbPool();
    });

    it("rejects POST /activities with completionState: 'completed' on type: 'habit' with 422", async () => {
      const res = await postActivity(
        makeRequest("/api/v1/activities", {
          method: "POST",
          userId: userA,
          json: {
            type: "habit",
            title: "Invalid Completed Habit",
            completionState: "completed",
          },
        }),
      );
      expect(res.status).toBe(422);
      const body = await readJson(res);
      expect(body.ok).toBe(false);
      expect(body.error?.code).toBe("INVALID_LIFECYCLE_TRANSITION");
    });

    it("supports overview, check-in record/list/delete/restore, Goal progress updates, and API client", async () => {
      const habitRes = await postActivity(
        makeRequest("/api/v1/activities", {
          method: "POST",
          userId: userA,
          json: {
            type: "habit",
            title: "تمرین تایپ‌اسکریپت",
            habitTimezone: "Asia/Tehran",
            habitMeasurement: "duration",
            habitTargetValue: 45,
            habitTargetUnit: "minute",
          },
        }),
      );
      expect(habitRes.status).toBe(201);
      const habitBody = await readJson<{
        id: string;
        habitTimezone: string | null;
        createdAt: string;
      }>(habitRes);
      const habitId = habitBody.data!.id;

      const goalRes = await postGoal(
        makeRequest("/api/v1/goals", {
          method: "POST",
          userId: userA,
          json: { title: "تسلط مهندسی نرم‌افزار" },
        }),
      );
      expect(goalRes.status).toBe(201);
      const goalId = (await readJson<{ id: string }>(goalRes)).data!.id;

      const linkRes = await linkRelationRoute(
        makeRequest("/api/v1/relations/link", {
          method: "POST",
          userId: userA,
          json: {
            relationKind: "activity_goals",
            sourceId: habitId,
            targetId: goalId,
          },
        }),
      );
      expect(linkRes.status).toBe(200);

      // Initial Goal progress is 0%
      const goalInitial = await getGoalById(
        makeRequest(`/api/v1/goals/${goalId}`, { userId: userA }),
        idCtx(goalId),
      );
      expect(goalInitial.status).toBe(200);
      const goalInitialBody = await readJson<{
        progress: { progress: number };
      }>(goalInitial);
      expect(goalInitialBody.data?.progress.progress).toBe(0);

      // GET /habits/overview shows the new habit as pending
      const overviewRes = await getHabitsOverview(
        makeRequest("/api/v1/habits/overview?days=7", { userId: userA }),
      );
      expect(overviewRes.status).toBe(200);
      const overviewBody = await readJson<HabitOverviewRecord[]>(overviewRes);
      expect(overviewBody.ok).toBe(true);
      const habitOverview = overviewBody.data?.find(
        (item) => item.habit.id === habitId,
      );
      expect(habitOverview).toBeDefined();
      expect(habitOverview?.todayStatus).toBe("pending");
      expect(habitOverview?.days).toHaveLength(7);

      // POST /activities/[id]/checkins records today's check-in -> 200 & Goal progress 100%
      const recordRes = await postActivityCheckin(
        makeRequest(`/api/v1/activities/${habitId}/checkins`, {
          method: "POST",
          userId: userA,
          json: {
            isCompleted: true,
            recordedValue: 50,
            note: "جلسه کامل",
          },
        }),
        idCtx(habitId),
      );
      expect(recordRes.status).toBe(200);
      const recordBody = await readJson<RecordHabitCheckinResult>(recordRes);
      expect(recordBody.ok).toBe(true);
      const checkinId = recordBody.data!.checkin.id;
      expect(recordBody.data?.checkin.serverRevision).toBe(1);
      expect(recordBody.data?.overview.todayStatus).toBe("completed");
      expect(recordBody.data?.overview.periodProgress).toBe(100);

      const goalAfterCheckin = await getGoalById(
        makeRequest(`/api/v1/goals/${goalId}`, { userId: userA }),
        idCtx(goalId),
      );
      expect(
        (await readJson<{ progress: { progress: number } }>(goalAfterCheckin))
          .data?.progress.progress,
      ).toBe(100);

      // Backfill yesterday as missed -> Goal progress becomes 50%
      const todayIso = getHabitTodayIso(
        { habitTimezone: "Asia/Tehran" },
        "Asia/Tehran",
        new Date(),
      );
      const yesterdayIso = addDaysToIsoDate(todayIso, -1);
      const yesterdayRes = await postActivityCheckin(
        makeRequest(`/api/v1/activities/${habitId}/checkins`, {
          method: "POST",
          userId: userA,
          json: {
            occurrenceDate: yesterdayIso,
            isCompleted: false,
          },
        }),
        idCtx(habitId),
      );
      expect(yesterdayRes.status).toBe(200);

      const goalAfterMissed = await getGoalById(
        makeRequest(`/api/v1/goals/${goalId}`, { userId: userA }),
        idCtx(goalId),
      );
      expect(
        (await readJson<{ progress: { progress: number } }>(goalAfterMissed))
          .data?.progress.progress,
      ).toBe(50);

      // GET /activities/[id]/checkins with date range
      const listRes = await getActivityCheckins(
        makeRequest(
          `/api/v1/activities/${habitId}/checkins?fromDate=${yesterdayIso}&toDate=${todayIso}`,
          { userId: userA },
        ),
        idCtx(habitId),
      );
      expect(listRes.status).toBe(200);
      const listBody = await readJson<HabitCheckinsListResult>(listRes);
      expect(listBody.data?.checkins).toHaveLength(2);

      // DELETE + POST .../restore check-in
      const deleteRes = await deleteActivityCheckin(
        makeRequest(`/api/v1/activities/${habitId}/checkins/${checkinId}`, {
          method: "DELETE",
          userId: userA,
          json: { baseServerRevision: 1 },
        }),
        checkinCtx(habitId, checkinId),
      );
      expect(deleteRes.status).toBe(200);
      const deletedBody = await readJson<HabitCheckinRecord>(deleteRes);
      expect(deletedBody.data?.deletedAt).not.toBeNull();
      expect(deletedBody.data?.serverRevision).toBe(2);

      const restoreRes = await restoreActivityCheckin(
        makeRequest(
          `/api/v1/activities/${habitId}/checkins/${checkinId}/restore`,
          {
            method: "POST",
            userId: userA,
            json: { baseServerRevision: 2 },
          },
        ),
        checkinCtx(habitId, checkinId),
      );
      expect(restoreRes.status).toBe(200);
      const restoredBody = await readJson<HabitCheckinRecord>(restoreRes);
      expect(restoredBody.data?.deletedAt).toBeNull();
      expect(restoredBody.data?.serverRevision).toBe(3);

      // Verify createApiClient end-to-end against the route handlers
      const client = createApiClient({
        baseUrl: "http://localhost:3000/api/v1",
        defaultHeaders: { [TEST_USER_HEADER]: userA },
        fetchImpl: async (input, init) => {
          const url = new URL(
            typeof input === "string" ? input : input.toString(),
          );
          const req = new Request(url.toString(), init);
          if (url.pathname === "/api/v1/habits/overview") {
            return getHabitsOverview(req);
          }
          if (url.pathname === `/api/v1/activities/${habitId}/checkins`) {
            return init?.method === "POST"
              ? postActivityCheckin(req, idCtx(habitId))
              : getActivityCheckins(req, idCtx(habitId));
          }
          if (
            url.pathname ===
            `/api/v1/activities/${habitId}/checkins/${checkinId}`
          ) {
            return deleteActivityCheckin(req, checkinCtx(habitId, checkinId));
          }
          if (
            url.pathname ===
            `/api/v1/activities/${habitId}/checkins/${checkinId}/restore`
          ) {
            return restoreActivityCheckin(req, checkinCtx(habitId, checkinId));
          }
          throw new Error(`Unexpected path in test router: ${url.pathname}`);
        },
      });

      const clientOverview = await client.habits.overview({ days: 7 });
      expect(clientOverview.some((item) => item.habit.id === habitId)).toBe(
        true,
      );

      const clientList = await client.activities.checkins.list(habitId, {
        includeDeleted: false,
      });
      expect(clientList.checkins).toHaveLength(2);

      const clientUpdated = await client.activities.checkins.record(habitId, {
        occurrenceDate: todayIso,
        isCompleted: true,
        recordedValue: 60,
        baseServerRevision: 3,
        expectedCheckinId: checkinId,
      });
      expect(clientUpdated.checkin.serverRevision).toBe(4);
      expect(clientUpdated.checkin.recordedValue).toBe(60);

      const clientDeleted = await client.activities.checkins.delete(
        habitId,
        checkinId,
        { baseServerRevision: 4 },
      );
      expect(clientDeleted.deletedAt).not.toBeNull();

      const clientRestored = await client.activities.checkins.restore(
        habitId,
        checkinId,
        { baseServerRevision: 5 },
      );
      expect(clientRestored.deletedAt).toBeNull();
      expect(clientRestored.serverRevision).toBe(6);

      // Cross-user isolation: User B gets 404 on User A's habit check-in endpoints
      expect(
        (
          await getActivityCheckins(
            makeRequest(`/api/v1/activities/${habitId}/checkins`, {
              userId: userB,
            }),
            idCtx(habitId),
          )
        ).status,
      ).toBe(404);

      expect(
        (
          await postActivityCheckin(
            makeRequest(`/api/v1/activities/${habitId}/checkins`, {
              method: "POST",
              userId: userB,
              json: { isCompleted: true },
            }),
            idCtx(habitId),
          )
        ).status,
      ).toBe(404);

      expect(
        (
          await deleteActivityCheckin(
            makeRequest(`/api/v1/activities/${habitId}/checkins/${checkinId}`, {
              method: "DELETE",
              userId: userB,
            }),
            checkinCtx(habitId, checkinId),
          )
        ).status,
      ).toBe(404);

      expect(
        (
          await restoreActivityCheckin(
            makeRequest(
              `/api/v1/activities/${habitId}/checkins/${checkinId}/restore`,
              {
                method: "POST",
                userId: userB,
              },
            ),
            checkinCtx(habitId, checkinId),
          )
        ).status,
      ).toBe(404);

      const userBOverview = await getHabitsOverview(
        makeRequest("/api/v1/habits/overview", { userId: userB }),
      );
      expect(userBOverview.status).toBe(200);
      expect(
        (await readJson<HabitOverviewRecord[]>(userBOverview)).data,
      ).toEqual([]);

      // Reject >90-day range and invalid numeric(12,3) recordedValue with 400 VALIDATION_ERROR
      const over90Start = addDaysToIsoDate(todayIso, -90); // 91 inclusive days
      const over90CheckinsRes = await getActivityCheckins(
        makeRequest(
          `/api/v1/activities/${habitId}/checkins?fromDate=${over90Start}&toDate=${todayIso}`,
          { userId: userA },
        ),
        idCtx(habitId),
      );
      expect(over90CheckinsRes.status).toBe(400);
      expect((await readJson(over90CheckinsRes)).error?.code).toBe(
        "VALIDATION_ERROR",
      );

      const singleSidedOver90Res = await getActivityCheckins(
        makeRequest(
          `/api/v1/activities/${habitId}/checkins?fromDate=${over90Start}`,
          { userId: userA },
        ),
        idCtx(habitId),
      );
      expect(singleSidedOver90Res.status).toBe(400);
      expect((await readJson(singleSidedOver90Res)).error?.code).toBe(
        "VALIDATION_ERROR",
      );

      const over90OverviewRes = await getHabitsOverview(
        makeRequest(
          `/api/v1/habits/overview?fromDate=${over90Start}&toDate=${todayIso}`,
          { userId: userA },
        ),
      );
      expect(over90OverviewRes.status).toBe(400);
      expect((await readJson(over90OverviewRes)).error?.code).toBe(
        "VALIDATION_ERROR",
      );

      const overflowValueRes = await postActivityCheckin(
        makeRequest(`/api/v1/activities/${habitId}/checkins`, {
          method: "POST",
          userId: userA,
          json: {
            occurrenceDate: todayIso,
            isCompleted: true,
            recordedValue: 1000000000,
          },
        }),
        idCtx(habitId),
      );
      expect(overflowValueRes.status).toBe(400);
      expect((await readJson(overflowValueRes)).error?.code).toBe(
        "VALIDATION_ERROR",
      );

      const precisionValueRes = await postActivityCheckin(
        makeRequest(`/api/v1/activities/${habitId}/checkins`, {
          method: "POST",
          userId: userA,
          json: {
            occurrenceDate: todayIso,
            isCompleted: true,
            recordedValue: 1.2345,
          },
        }),
        idCtx(habitId),
      );
      expect(precisionValueRes.status).toBe(400);
      expect((await readJson(precisionValueRes)).error?.code).toBe(
        "VALIDATION_ERROR",
      );

      // Delete check-in -> stale save with baseServerRevision returns 409 REVISION_CONFLICT
      const delayedTodaySave = await postActivityCheckin(
        makeRequest(`/api/v1/activities/${habitId}/checkins`, {
          method: "POST",
          userId: userA,
          json: { expectedTodayDate: yesterdayIso, isCompleted: false },
        }),
        idCtx(habitId),
      );
      expect(delayedTodaySave.status).toBe(409);

      const delayedTodayDelete = await deleteActivityCheckin(
        makeRequest(`/api/v1/activities/${habitId}/checkins/${checkinId}`, {
          method: "DELETE",
          userId: userA,
          json: { expectedTodayDate: yesterdayIso, baseServerRevision: 6 },
        }),
        checkinCtx(habitId, checkinId),
      );
      expect(delayedTodayDelete.status).toBe(409);

      const staleDeleteRes = await deleteActivityCheckin(
        makeRequest(`/api/v1/activities/${habitId}/checkins/${checkinId}`, {
          method: "DELETE",
          userId: userA,
          json: { baseServerRevision: 6 },
        }),
        checkinCtx(habitId, checkinId),
      );
      expect(staleDeleteRes.status).toBe(200);

      const staleSaveRes = await postActivityCheckin(
        makeRequest(`/api/v1/activities/${habitId}/checkins`, {
          method: "POST",
          userId: userA,
          json: {
            occurrenceDate: todayIso,
            isCompleted: false,
            baseServerRevision: 6,
          },
        }),
        idCtx(habitId),
      );
      expect(staleSaveRes.status).toBe(409);
      expect((await readJson(staleSaveRes)).error?.code).toBe(
        "REVISION_CONFLICT",
      );
    });
  },
);
