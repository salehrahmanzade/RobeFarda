import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { TEST_USER_HEADER } from "@/infrastructure/auth/session";
import {
  type LifeOsDatabase,
  closeDbPool,
  getDb,
  loadEnvIfPresent,
} from "@/infrastructure/db";
import {
  getDefaultMigrationsFolder,
  runMigrations,
} from "@/infrastructure/db/migrate";
import {
  activities,
  appUsers,
  changeLog,
  recurrenceRuleVersions,
  recurringActivityGroups,
} from "@/infrastructure/db/schema";
import {
  type ActivityRecord,
  ApiClientError,
  type CancelOrStopRecurringGroupResultRecord,
  type GenerateRecurringOccurrencesResultRecord,
  type RecurringActivityGroupRecord,
  type RecurringGroupWithDetailsRecord,
  createApiClient,
} from "@/shared/api/client";
import { PATCH as patchActivity } from "../activities/[id]/route";
import { GET as listActivitiesRoute } from "../activities/route";
import { POST as cancelFollowingRoute } from "../recurrence-groups/[id]/cancel-following/route";
import { POST as editFollowingRoute } from "../recurrence-groups/[id]/edit-following/route";
import { POST as generateOccurrencesRoute } from "../recurrence-groups/[id]/generate/route";
import { POST as restoreGroupRoute } from "../recurrence-groups/[id]/restore/route";
import {
  DELETE as deleteGroupRoute,
  GET as getGroupRoute,
} from "../recurrence-groups/[id]/route";
import { POST as stopGroupRoute } from "../recurrence-groups/[id]/stop/route";
import {
  GET as listGroupsRoute,
  POST as createGroupRoute,
} from "../recurrence-groups/route";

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

async function readJson<TData = Record<string, unknown>>(
  response: Response,
): Promise<ApiEnvelope<TData>> {
  return (await response.json()) as ApiEnvelope<TData>;
}

describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.DATABASE_URL)(
  "Recurrence REST API v1 Route Handlers (live PG integration)",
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

      userA = await createIsolatedUser("Recurrence API User A");
      userB = await createIsolatedUser("Recurrence API User B");
    });

    afterEach(() => vi.useRealTimers());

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
      await closeDbPool();
    });

    function createUserClient(userId: string) {
      return createApiClient({
        baseUrl: "http://localhost:3000/api/v1",
        defaultHeaders: { [TEST_USER_HEADER]: userId },
        fetchImpl: async (input, init) => {
          const url = new URL(
            typeof input === "string" ? input : input.toString(),
          );
          const req = new Request(url.toString(), init);
          const method = (init?.method ?? "GET").toUpperCase();

          if (url.pathname === "/api/v1/recurrence-groups") {
            return method === "POST"
              ? createGroupRoute(req)
              : listGroupsRoute(req);
          }

          const groupActionMatch =
            /^\/api\/v1\/recurrence-groups\/([^/]+)\/(generate|edit-following|cancel-following|stop|restore)$/.exec(
              url.pathname,
            );
          if (groupActionMatch) {
            const groupId = decodeURIComponent(groupActionMatch[1]!);
            const action = groupActionMatch[2]!;
            switch (action) {
              case "generate":
                return generateOccurrencesRoute(req, idCtx(groupId));
              case "edit-following":
                return editFollowingRoute(req, idCtx(groupId));
              case "cancel-following":
                return cancelFollowingRoute(req, idCtx(groupId));
              case "stop":
                return stopGroupRoute(req, idCtx(groupId));
              case "restore":
                return restoreGroupRoute(req, idCtx(groupId));
            }
          }

          const groupItemMatch = /^\/api\/v1\/recurrence-groups\/([^/]+)$/.exec(
            url.pathname,
          );
          if (groupItemMatch) {
            const groupId = decodeURIComponent(groupItemMatch[1]!);
            return method === "DELETE"
              ? deleteGroupRoute(req, idCtx(groupId))
              : getGroupRoute(req, idCtx(groupId));
          }

          if (url.pathname === "/api/v1/activities") {
            return listActivitiesRoute(req);
          }

          const activityItemMatch = /^\/api\/v1\/activities\/([^/]+)$/.exec(
            url.pathname,
          );
          if (activityItemMatch) {
            const activityId = decodeURIComponent(activityItemMatch[1]!);
            if (method === "PATCH") {
              return patchActivity(req, idCtx(activityId));
            }
          }

          throw new Error(`Unexpected path in test router: ${method} ${url.pathname}`);
        },
      });
    }

    it("rejects unauthenticated requests with 401 and activityType='habit' with 400", async () => {
      const unauthRes = await listGroupsRoute(
        makeRequest("/api/v1/recurrence-groups"),
      );
      expect(unauthRes.status).toBe(401);
      expect((await readJson(unauthRes)).error?.code).toBe("UNAUTHORIZED");

      const badHabitRes = await createGroupRoute(
        makeRequest("/api/v1/recurrence-groups", {
          method: "POST",
          userId: userA,
          json: {
            title: "Habit Not Allowed",
            activityType: "habit",
            startsAt: "2026-04-01T09:00:00Z",
            recurrenceRule: { frequency: "daily" },
          },
        }),
      );
      expect(badHabitRes.status).toBe(400);
      expect((await readJson(badHabitRes)).error?.code).toBe("VALIDATION_ERROR");
    });

    it("supports full HTTP lifecycle + createApiClient (create, get, generate, only-this, edit-following, cancel-following, stop, delete, restore) and cross-user isolation", async () => {
      const clientA = createUserClient(userA);
      const clientB = createUserClient(userB);

      // Direct route handler check for 201 status on POST /api/v1/recurrence-groups
      const createRes = await createGroupRoute(
        makeRequest("/api/v1/recurrence-groups", {
          method: "POST",
          userId: userA,
          json: {
            title: "برنامه‌ریزی هفتگی",
            activityType: "task",
            calendarSystem: "jalali",
            timezone: "Asia/Tehran",
            startsAt: "2026-04-01T05:30:00.000Z", // 09:00 Asia/Tehran
            horizonDays: 5, // Apr 1..6 (6 occurrences)
            recurrenceRule: {
              frequency: "daily",
              template: {
                title: "مرور روزانه",
                priority: 1,
                dueOffsetSeconds: 3600,
              },
            },
          },
        }),
      );
      expect(createRes.status).toBe(201);
      const createdBody =
        await readJson<RecurringGroupWithDetailsRecord>(createRes);
      expect(createdBody.ok).toBe(true);
      const created = createdBody.data!;
      const groupId = created.group.id;
      expect(created.group.serverRevision).toBe(1);
      expect(created.ruleVersions).toHaveLength(1);
      expect(created.occurrences).toHaveLength(6);

      // List via clientA & cross-user isolation via clientB
      const listedA = await clientA.recurrenceGroups.list({
        activityType: "task",
        state: "active",
      });
      expect(listedA.some((g) => g.id === groupId)).toBe(true);
      expect(await clientB.recurrenceGroups.list()).toEqual([]);

      // GET /recurrence-groups/[id]
      const fetched = await clientA.recurrenceGroups.get(groupId);
      expect(fetched.group.id).toBe(groupId);
      expect(fetched.occurrences).toHaveLength(6);

      // POST /recurrence-groups/[id]/generate (idempotent on same horizon, then extend)
      const genSame = await clientA.recurrenceGroups.generate(groupId, {
        until: "2026-04-06T05:30:00.000Z",
      });
      expect(genSame.createdOccurrences).toHaveLength(0);

      const genExtended = await clientA.recurrenceGroups.generate(groupId, {
        until: "2026-04-08T05:30:00.000Z",
      });
      expect(genExtended.createdOccurrences).toHaveLength(2);
      expect(genExtended.occurrences).toHaveLength(8); // Apr 1..8

      // "Only this occurrence" via PATCH /api/v1/activities/[id]
      const occDay2 = genExtended.occurrences[1]!; // Apr 2
      const occDay3 = genExtended.occurrences[2]!; // Apr 3
      const occDay4 = genExtended.occurrences[3]!; // Apr 4
      const occDay6 = genExtended.occurrences[5]!; // Apr 6

      const detachedDay3 = await clientA.activities.update(occDay3.id, {
        title: "جلسه ویژه روز سوم",
        priority: 3,
        baseServerRevision: occDay3.serverRevision,
      });
      expect(detachedDay3.isDetached).toBe(true);
      expect(detachedDay3.overriddenFields).toEqual(["title", "priority"]);

      // Complete Day 2 (must not detach)
      const completedDay2 = await clientA.activities.update(occDay2.id, {
        completionState: "completed",
        baseServerRevision: occDay2.serverRevision,
      });
      expect(completedDay2.isDetached).toBe(false);
      expect(completedDay2.completionState).toBe("completed");

      // Stale baseServerRevision on edit-following returns 409 REVISION_CONFLICT
      await expect(
        clientA.recurrenceGroups.editFollowing(groupId, {
          fromActivityId: occDay4.id,
          baseServerRevision: 99,
          recurrenceRule: {
            frequency: "daily",
            template: { title: "Conflict" },
          },
        }),
      ).rejects.toMatchObject({
        code: "REVISION_CONFLICT",
        status: 409,
      } satisfies Partial<ApiClientError>);

      // POST /recurrence-groups/[id]/edit-following from Day 4 onward
      vi.setSystemTime(new Date("2026-04-01T00:00:00.000Z"));
      const edited = await clientA.recurrenceGroups.editFollowing(groupId, {
        fromActivityId: occDay4.id,
        baseServerRevision: genExtended.group.serverRevision,
        horizonDays: 5,
        recurrenceRule: {
          frequency: "daily",
          template: { title: "مرور پیشرفته", priority: 2 },
        },
      });
      expect(edited.group.ruleVersion).toBe(2);
      expect(edited.ruleVersions).toHaveLength(2);
      const editedDay3 = edited.occurrences.find((o) => o.id === occDay3.id)!;
      const editedDay4 = edited.occurrences.find((o) => o.id === occDay4.id)!;
      expect(editedDay3.title).toBe("جلسه ویژه روز سوم"); // detached preserved
      expect(editedDay4.title).toBe("مرور پیشرفته");
      expect(editedDay4.generatedByRuleVersion).toBe(2);

      // POST /recurrence-groups/[id]/cancel-following from Day 6 onward
      const cancelled = await clientA.recurrenceGroups.cancelFollowing(
        groupId,
        {
          fromActivityId: occDay6.id,
          baseServerRevision: edited.group.serverRevision,
        },
      );
      expect(
        cancelled.cancelledActivities.some((a) => a.id === occDay6.id),
      ).toBe(true);
      expect(
        cancelled.cancelledActivities.every(
          (a) => a.completionState === "cancelled",
        ),
      ).toBe(true);

      // POST /recurrence-groups/[id]/stop
      const stopped = await clientA.recurrenceGroups.stop(groupId, {
        cutoffAt: occDay4.scheduledAt!,
        baseServerRevision: cancelled.group.serverRevision,
      });
      expect(stopped.group.state).toBe("stopped");
      expect(stopped.cancelledActivities.some((a) => a.id === occDay4.id)).toBe(
        true,
      );

      // Stopped group rejects POST /generate with 422 INVALID_LIFECYCLE_TRANSITION
      await expect(
        clientA.recurrenceGroups.generate(groupId),
      ).rejects.toMatchObject({
        code: "INVALID_LIFECYCLE_TRANSITION",
        status: 422,
      });

      // Cross-user isolation: User B receives 404 on every group endpoint
      expect(
        (
          await getGroupRoute(
            makeRequest(`/api/v1/recurrence-groups/${groupId}`, {
              userId: userB,
            }),
            idCtx(groupId),
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await generateOccurrencesRoute(
            makeRequest(`/api/v1/recurrence-groups/${groupId}/generate`, {
              method: "POST",
              userId: userB,
            }),
            idCtx(groupId),
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await editFollowingRoute(
            makeRequest(`/api/v1/recurrence-groups/${groupId}/edit-following`, {
              method: "POST",
              userId: userB,
              json: { effectiveFrom: "2026-04-04T05:30:00Z", title: "Hijack" },
            }),
            idCtx(groupId),
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await cancelFollowingRoute(
            makeRequest(
              `/api/v1/recurrence-groups/${groupId}/cancel-following`,
              {
                method: "POST",
                userId: userB,
                json: { effectiveFrom: "2026-04-04T05:30:00Z" },
              },
            ),
            idCtx(groupId),
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await stopGroupRoute(
            makeRequest(`/api/v1/recurrence-groups/${groupId}/stop`, {
              method: "POST",
              userId: userB,
            }),
            idCtx(groupId),
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await deleteGroupRoute(
            makeRequest(`/api/v1/recurrence-groups/${groupId}`, {
              method: "DELETE",
              userId: userB,
            }),
            idCtx(groupId),
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await restoreGroupRoute(
            makeRequest(`/api/v1/recurrence-groups/${groupId}/restore`, {
              method: "POST",
              userId: userB,
            }),
            idCtx(groupId),
          )
        ).status,
      ).toBe(404);

      // DELETE /recurrence-groups/[id] & POST /recurrence-groups/[id]/restore
      const deleted = await clientA.recurrenceGroups.delete(groupId, {
        baseServerRevision: stopped.group.serverRevision,
      });
      expect(deleted.deletedAt).not.toBeNull();

      // Child activities remain accessible via GET /activities (no cascade delete)
      const activitiesAfterDelete = await clientA.activities.list();
      expect(
        activitiesAfterDelete.some((a) => a.id === detachedDay3.id),
      ).toBe(true);

      const restored = await clientA.recurrenceGroups.restore(groupId, {
        baseServerRevision: deleted.serverRevision,
      });
      expect(restored.deletedAt).toBeNull();
      expect(restored.serverRevision).toBe(deleted.serverRevision + 1);

      // Direct response type sanity check + clientA.recurrenceGroups.create exercise
      const createdTodo = await clientA.recurrenceGroups.create({
        title: "چک‌لیست هفتگی",
        activityType: "todo",
        calendarSystem: "gregorian",
        timezone: "UTC",
        startsAt: "2026-04-10T09:00:00.000Z",
        horizonDays: 1,
        recurrenceRule: { frequency: "daily" },
      });
      expect(createdTodo.group.activityType).toBe("todo");
      expect(createdTodo.occurrences).toHaveLength(2);

      const afterRestoreFetch: RecurringGroupWithDetailsRecord =
        await clientA.recurrenceGroups.get(groupId);
      const afterGroup: RecurringActivityGroupRecord = afterRestoreFetch.group;
      const afterOcc: ActivityRecord | undefined =
        afterRestoreFetch.occurrences[0];
      expect(afterGroup.id).toBe(groupId);
      expect(afterOcc?.recurringGroupId).toBe(groupId);
      const unusedGenerateTypeCheck: GenerateRecurringOccurrencesResultRecord =
        genExtended;
      const unusedStopTypeCheck: CancelOrStopRecurringGroupResultRecord = stopped;
      expect(unusedGenerateTypeCheck.group.id).toBe(groupId);
      expect(unusedStopTypeCheck.group.state).toBe("stopped");
    });
  },
);
