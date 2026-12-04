import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TEST_USER_HEADER } from "@/infrastructure/auth/session";
import { GET as getAccount, PATCH as patchAccount, POST as postAccount } from "../auth/[action]/route";
import { POST as listRelationBatch } from "../relations/batch/route";
import { createDrizzleChangeLogRepository } from "@/infrastructure/repositories/drizzle-change-log.repository";
import {
  closeDbPool,
  getDb,
  loadEnvIfPresent,
  type LifeOsDatabase,
} from "@/infrastructure/db";
import { getDefaultMigrationsFolder, runMigrations } from "@/infrastructure/db/migrate";
import {
  accountSessions,
  activities,
  activityGoals,
  activityLifeAreas,
  activityMilestones,
  activityProjects,
  activitySteps,
  activityTags,
  activityVisions,
  appUsers,
  changeLog,
  goalLifeAreas,
  goalVisions,
  goals,
  lifeAreas,
  milestones,
  noteGoals,
  noteLifeAreas,
  noteProjects,
  noteTags,
  notes,
  projectGoals,
  projectMilestones,
  projects,
  roadmaps,
  tags,
  visions,
} from "@/infrastructure/db/schema";

import { GET as getHealth } from "../health/route";
import {
  GET as getLifeAreas,
  POST as postLifeArea,
} from "../life-areas/route";
import {
  DELETE as deleteLifeArea,
  GET as getLifeAreaById,
  PATCH as patchLifeArea,
} from "../life-areas/[id]/route";
import { POST as archiveLifeAreaRoute } from "../life-areas/[id]/archive/route";
import { POST as unarchiveLifeAreaRoute } from "../life-areas/[id]/unarchive/route";
import { POST as restoreLifeAreaRoute } from "../life-areas/[id]/restore/route";

import { GET as getTags, POST as postTag } from "../tags/route";
import {
  DELETE as deleteTag,
  GET as getTagById,
  PATCH as patchTag,
} from "../tags/[id]/route";
import { POST as restoreTagRoute } from "../tags/[id]/restore/route";

import { GET as getVisions, POST as postVision } from "../visions/route";
import {
  DELETE as deleteVision,
  GET as getVisionById,
  PATCH as patchVision,
} from "../visions/[id]/route";
import { POST as archiveVisionRoute } from "../visions/[id]/archive/route";
import { POST as unarchiveVisionRoute } from "../visions/[id]/unarchive/route";
import { POST as restoreVisionRoute } from "../visions/[id]/restore/route";

import { GET as getGoals, POST as postGoal } from "../goals/route";
import {
  DELETE as deleteGoal,
  GET as getGoalById,
  PATCH as patchGoal,
} from "../goals/[id]/route";
import { POST as archiveGoalRoute } from "../goals/[id]/archive/route";
import { POST as unarchiveGoalRoute } from "../goals/[id]/unarchive/route";
import { POST as restoreGoalRoute } from "../goals/[id]/restore/route";

import { GET as getRoadmaps, POST as postRoadmap } from "../roadmaps/route";
import {
  DELETE as deleteRoadmap,
  GET as getRoadmapById,
  PATCH as patchRoadmap,
} from "../roadmaps/[id]/route";
import { POST as archiveRoadmapRoute } from "../roadmaps/[id]/archive/route";
import { POST as unarchiveRoadmapRoute } from "../roadmaps/[id]/unarchive/route";
import { POST as restoreRoadmapRoute } from "../roadmaps/[id]/restore/route";

import { GET as getMilestones, POST as postMilestone } from "../milestones/route";
import {
  DELETE as deleteMilestone,
  GET as getMilestoneById,
  PATCH as patchMilestone,
} from "../milestones/[id]/route";
import { POST as archiveMilestoneRoute } from "../milestones/[id]/archive/route";
import { POST as unarchiveMilestoneRoute } from "../milestones/[id]/unarchive/route";
import { POST as restoreMilestoneRoute } from "../milestones/[id]/restore/route";

import { GET as getProjects, POST as postProject } from "../projects/route";
import {
  DELETE as deleteProject,
  GET as getProjectById,
  PATCH as patchProject,
} from "../projects/[id]/route";
import { POST as archiveProjectRoute } from "../projects/[id]/archive/route";
import { POST as unarchiveProjectRoute } from "../projects/[id]/unarchive/route";
import { POST as restoreProjectRoute } from "../projects/[id]/restore/route";

import { GET as getActivities, POST as postActivity } from "../activities/route";
import {
  DELETE as deleteActivity,
  GET as getActivityById,
  PATCH as patchActivity,
} from "../activities/[id]/route";
import { POST as archiveActivityRoute } from "../activities/[id]/archive/route";
import { POST as unarchiveActivityRoute } from "../activities/[id]/unarchive/route";
import { POST as restoreActivityRoute } from "../activities/[id]/restore/route";
import { POST as convertActivityTypeRoute } from "../activities/[id]/convert-type/route";
import {
  GET as getActivitySteps,
  POST as postActivityStep,
} from "../activities/[id]/steps/route";
import {
  DELETE as deleteActivityStep,
  PATCH as patchActivityStep,
} from "../activities/[id]/steps/[stepId]/route";
import { POST as restoreActivityStepRoute } from "../activities/[id]/steps/[stepId]/restore/route";

import { GET as getNotes, POST as postNote } from "../notes/route";
import {
  DELETE as deleteNote,
  GET as getNoteById,
  PATCH as patchNote,
} from "../notes/[id]/route";
import { POST as archiveNoteRoute } from "../notes/[id]/archive/route";
import { POST as unarchiveNoteRoute } from "../notes/[id]/unarchive/route";
import { POST as restoreNoteRoute } from "../notes/[id]/restore/route";
import { POST as convertNoteToActivityRoute } from "../notes/[id]/convert-to-activity/route";

import { GET as getRelations } from "../relations/route";
import { POST as linkRelationRoute } from "../relations/link/route";
import { POST as unlinkRelationRoute } from "../relations/unlink/route";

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
    readonly rawBody?: string;
  } = {},
): Request {
  const headers = new Headers();
  if (options.userId) {
    headers.set(TEST_USER_HEADER, options.userId);
  }

  let body: string | undefined;
  if (options.rawBody !== undefined) {
    headers.set("content-type", "application/json");
    body = options.rawBody;
  } else if (options.json !== undefined) {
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

function stepCtx(
  id: string,
  stepId: string,
): { params: Promise<{ id: string; stepId: string }> } {
  return { params: Promise.resolve({ id, stepId }) };
}

async function readJson<TData = Record<string, unknown>>(
  response: Response,
): Promise<ApiEnvelope<TData>> {
  return (await response.json()) as ApiEnvelope<TData>;
}

describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.DATABASE_URL)(
  "REST API v1 Route Handlers (live PG integration)",
  () => {
    let db: LifeOsDatabase;
    let userA: string;
    let userB: string;
    const createdUserIds: string[] = [];

    async function createIsolatedUser(displayName: string): Promise<string> {
      const userId = randomUUID();
      createdUserIds.push(userId);
      await db.insert(appUsers).values({
        id: userId,
        displayName,
        timezone: "Asia/Tehran",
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

      userA = await createIsolatedUser("API Integration User A");
      userB = await createIsolatedUser("API Integration User B");
    });

    afterAll(async () => {
      if (db && createdUserIds.length > 0) {
        await db.delete(accountSessions).where(inArray(accountSessions.userId, createdUserIds));
        await db.delete(changeLog).where(inArray(changeLog.userId, createdUserIds));
        await db.delete(noteLifeAreas).where(inArray(noteLifeAreas.userId, createdUserIds));
        await db.delete(noteGoals).where(inArray(noteGoals.userId, createdUserIds));
        await db.delete(noteProjects).where(inArray(noteProjects.userId, createdUserIds));
        await db.delete(noteTags).where(inArray(noteTags.userId, createdUserIds));
        await db.delete(activityTags).where(inArray(activityTags.userId, createdUserIds));
        await db.delete(activityLifeAreas).where(inArray(activityLifeAreas.userId, createdUserIds));
        await db.delete(activityVisions).where(inArray(activityVisions.userId, createdUserIds));
        await db.delete(activityMilestones).where(inArray(activityMilestones.userId, createdUserIds));
        await db.delete(activityProjects).where(inArray(activityProjects.userId, createdUserIds));
        await db.delete(activityGoals).where(inArray(activityGoals.userId, createdUserIds));
        await db.delete(projectMilestones).where(inArray(projectMilestones.userId, createdUserIds));
        await db.delete(projectGoals).where(inArray(projectGoals.userId, createdUserIds));
        await db.delete(goalLifeAreas).where(inArray(goalLifeAreas.userId, createdUserIds));
        await db.delete(goalVisions).where(inArray(goalVisions.userId, createdUserIds));
        await db.delete(notes).where(inArray(notes.userId, createdUserIds));
        await db.delete(activitySteps).where(inArray(activitySteps.userId, createdUserIds));
        await db.delete(activities).where(inArray(activities.userId, createdUserIds));
        await db.delete(projects).where(inArray(projects.userId, createdUserIds));
        await db.delete(milestones).where(inArray(milestones.userId, createdUserIds));
        await db.delete(roadmaps).where(inArray(roadmaps.userId, createdUserIds));
        await db.delete(goals).where(inArray(goals.userId, createdUserIds));
        await db.delete(visions).where(inArray(visions.userId, createdUserIds));
        await db.delete(tags).where(inArray(tags.userId, createdUserIds));
        await db.delete(lifeAreas).where(inArray(lifeAreas.userId, createdUserIds));
        await db.delete(appUsers).where(inArray(appUsers.id, createdUserIds));
      }
      await closeDbPool();
    });

    it("GET /api/v1/health returns 200 and connected database with >= 36 tables", async () => {
      const response = await getHealth();
      expect(response.status).toBe(200);
      const body = await readJson<{
        status: string;
        database: string;
        tablesCount: number;
      }>(response);
      expect(body.ok).toBe(true);
      expect(body.data?.status).toBe("ok");
      expect(body.data?.database).toBe("connected");
      expect(body.data?.tablesCount).toBeGreaterThanOrEqual(36);
    });

    it("supports simple-first 201 create for Goal and Activity, plus 400 validation & malformed UUID errors", async () => {
      const goalRes = await postGoal(
        makeRequest("/api/v1/goals", {
          method: "POST",
          userId: userA,
          json: { title: "Simple-first Goal" },
        }),
      );
      expect(goalRes.status).toBe(201);
      const goalBody = await readJson<{ id: string; title: string; serverRevision: number }>(goalRes);
      expect(goalBody.ok).toBe(true);
      expect(goalBody.data?.title).toBe("Simple-first Goal");
      expect(goalBody.data?.serverRevision).toBe(1);

      const actRes = await postActivity(
        makeRequest("/api/v1/activities", {
          method: "POST",
          userId: userA,
          json: { title: "Simple-first Activity" },
        }),
      );
      expect(actRes.status).toBe(201);
      const actBody = await readJson<{ id: string; title: string; type: string }>(actRes);
      expect(actBody.ok).toBe(true);
      expect(actBody.data?.title).toBe("Simple-first Activity");
      expect(actBody.data?.type).toBe("todo");

      // Invalid JSON body -> 400 VALIDATION_ERROR
      const badJsonRes = await postGoal(
        makeRequest("/api/v1/goals", {
          method: "POST",
          userId: userA,
          rawBody: "{not-valid-json",
        }),
      );
      expect(badJsonRes.status).toBe(400);
      const badJsonBody = await readJson(badJsonRes);
      expect(badJsonBody.ok).toBe(false);
      expect(badJsonBody.error?.code).toBe("VALIDATION_ERROR");

      // Empty title -> 400 VALIDATION_ERROR
      const emptyTitleRes = await postGoal(
        makeRequest("/api/v1/goals", {
          method: "POST",
          userId: userA,
          json: { title: "   " },
        }),
      );
      expect(emptyTitleRes.status).toBe(400);
      expect((await readJson(emptyTitleRes)).error?.code).toBe("VALIDATION_ERROR");

      // Malformed UUID params -> 400 VALIDATION_ERROR (never 500)
      const badGoalIdRes = await getGoalById(
        makeRequest("/api/v1/goals/not-a-uuid", { userId: userA }),
        idCtx("not-a-uuid"),
      );
      expect(badGoalIdRes.status).toBe(400);
      expect((await readJson(badGoalIdRes)).error?.code).toBe("VALIDATION_ERROR");

      const badPatchActivityRes = await patchActivity(
        makeRequest("/api/v1/activities/bad-uuid", {
          method: "PATCH",
          userId: userA,
          json: { title: "Updated" },
        }),
        idCtx("bad-uuid"),
      );
      expect(badPatchActivityRes.status).toBe(400);
      expect((await readJson(badPatchActivityRes)).error?.code).toBe("VALIDATION_ERROR");

      const badStepIdRes = await patchActivityStep(
        makeRequest(`/api/v1/activities/${actBody.data!.id}/steps/bad-uuid`, {
          method: "PATCH",
          userId: userA,
          json: { title: "Step" },
        }),
        stepCtx(actBody.data!.id, "bad-uuid"),
      );
      expect(badStepIdRes.status).toBe(400);
      expect((await readJson(badStepIdRes)).error?.code).toBe("VALIDATION_ERROR");

      // Bad search params -> 400 VALIDATION_ERROR
      const badQueryRes = await getGoals(
        makeRequest("/api/v1/goals?limit=0", { userId: userA }),
      );
      expect(badQueryRes.status).toBe(400);
      expect((await readJson(badQueryRes)).error?.code).toBe("VALIDATION_ERROR");

      const badBooleanQueryRes = await getGoals(
        makeRequest("/api/v1/goals?includeArchived=maybe", { userId: userA }),
      );
      expect(badBooleanQueryRes.status).toBe(400);
      expect((await readJson(badBooleanQueryRes)).error?.code).toBe("VALIDATION_ERROR");
    });

    it("enforces 404 on missing or cross-user resources and 409 REVISION_CONFLICT OCC", async () => {
      const createdRes = await postGoal(
        makeRequest("/api/v1/goals", {
          method: "POST",
          userId: userA,
          json: { title: "User A Private Goal" },
        }),
      );
      const created = (await readJson<{ id: string; serverRevision: number }>(createdRes)).data!;

      // Missing UUID -> 404
      const missingRes = await getGoalById(
        makeRequest(`/api/v1/goals/${randomUUID()}`, { userId: userA }),
        idCtx(randomUUID()),
      );
      expect(missingRes.status).toBe(404);
      expect((await readJson(missingRes)).error?.code).toBe("NOT_FOUND");

      // Cross-user isolation -> 404 for User B, and User B list excludes it
      const crossGetRes = await getGoalById(
        makeRequest(`/api/v1/goals/${created.id}`, { userId: userB }),
        idCtx(created.id),
      );
      expect(crossGetRes.status).toBe(404);

      const crossPatchRes = await patchGoal(
        makeRequest(`/api/v1/goals/${created.id}`, {
          method: "PATCH",
          userId: userB,
          json: { title: "Hijacked" },
        }),
        idCtx(created.id),
      );
      expect(crossPatchRes.status).toBe(404);

      const userBListRes = await getGoals(
        makeRequest("/api/v1/goals", { userId: userB }),
      );
      expect(userBListRes.status).toBe(200);
      const userBList = (await readJson<Array<{ id: string }>>(userBListRes)).data!;
      expect(userBList.some((g) => g.id === created.id)).toBe(false);

      // Update with valid revision -> 200 & revision becomes 2
      const updatedRes = await patchGoal(
        makeRequest(`/api/v1/goals/${created.id}`, {
          method: "PATCH",
          userId: userA,
          json: { title: "User A Updated Goal", baseServerRevision: 1 },
        }),
        idCtx(created.id),
      );
      expect(updatedRes.status).toBe(200);
      expect((await readJson<{ serverRevision: number }>(updatedRes)).data?.serverRevision).toBe(2);

      // Stale baseServerRevision -> 409 REVISION_CONFLICT
      const stalePatchRes = await patchGoal(
        makeRequest(`/api/v1/goals/${created.id}`, {
          method: "PATCH",
          userId: userA,
          json: { title: "Stale Update", baseServerRevision: 1 },
        }),
        idCtx(created.id),
      );
      expect(stalePatchRes.status).toBe(409);
      expect((await readJson(stalePatchRes)).error?.code).toBe("REVISION_CONFLICT");

      const staleArchiveRes = await archiveGoalRoute(
        makeRequest(`/api/v1/goals/${created.id}/archive`, {
          method: "POST",
          userId: userA,
          json: { baseServerRevision: 1 },
        }),
        idCtx(created.id),
      );
      expect(staleArchiveRes.status).toBe(409);
      expect((await readJson(staleArchiveRes)).error?.code).toBe("REVISION_CONFLICT");
    });

    it("enforces 409 NAME_CONFLICT on Tag and LifeArea create & restore", async () => {
      // LifeArea create conflict (case-insensitive)
      const la1Res = await postLifeArea(
        makeRequest("/api/v1/life-areas", {
          method: "POST",
          userId: userA,
          json: { name: "Health" },
        }),
      );
      expect(la1Res.status).toBe(201);
      const la1 = (await readJson<{ id: string }>(la1Res)).data!;

      const laDupRes = await postLifeArea(
        makeRequest("/api/v1/life-areas", {
          method: "POST",
          userId: userA,
          json: { name: "health" },
        }),
      );
      expect(laDupRes.status).toBe(409);
      expect((await readJson(laDupRes)).error?.code).toBe("NAME_CONFLICT");

      // Soft-delete LifeArea -> create another with same name -> restore first -> 409 NAME_CONFLICT
      const laDelRes = await deleteLifeArea(
        makeRequest(`/api/v1/life-areas/${la1.id}`, {
          method: "DELETE",
          userId: userA,
        }),
        idCtx(la1.id),
      );
      expect(laDelRes.status).toBe(200);

      const la2Res = await postLifeArea(
        makeRequest("/api/v1/life-areas", {
          method: "POST",
          userId: userA,
          json: { name: "HEALTH" },
        }),
      );
      expect(la2Res.status).toBe(201);
      const la2 = (await readJson<{ id: string }>(la2Res)).data!;

      const laRestoreConflictRes = await restoreLifeAreaRoute(
        makeRequest(`/api/v1/life-areas/${la1.id}/restore`, {
          method: "POST",
          userId: userA,
        }),
        idCtx(la1.id),
      );
      expect(laRestoreConflictRes.status).toBe(409);
      expect((await readJson(laRestoreConflictRes)).error?.code).toBe("NAME_CONFLICT");

      // Exercise LifeArea GET/PATCH/archive/unarchive/restore cleanly
      expect(
        (await getLifeAreas(makeRequest("/api/v1/life-areas", { userId: userA }))).status,
      ).toBe(200);
      expect(
        (await getLifeAreaById(makeRequest(`/api/v1/life-areas/${la2.id}`, { userId: userA }), idCtx(la2.id))).status,
      ).toBe(200);
      expect(
        (await patchLifeArea(makeRequest(`/api/v1/life-areas/${la2.id}`, { method: "PATCH", userId: userA, json: { color: "#155E44" } }), idCtx(la2.id))).status,
      ).toBe(200);
      expect(
        (await archiveLifeAreaRoute(makeRequest(`/api/v1/life-areas/${la2.id}/archive`, { method: "POST", userId: userA }), idCtx(la2.id))).status,
      ).toBe(200);
      expect(
        (await unarchiveLifeAreaRoute(makeRequest(`/api/v1/life-areas/${la2.id}/unarchive`, { method: "POST", userId: userA }), idCtx(la2.id))).status,
      ).toBe(200);

      // Tag create conflict + delete + recreate + restore conflict
      const tag1Res = await postTag(
        makeRequest("/api/v1/tags", {
          method: "POST",
          userId: userA,
          json: { name: "Focus" },
        }),
      );
      expect(tag1Res.status).toBe(201);
      const tag1 = (await readJson<{ id: string }>(tag1Res)).data!;

      const tagDupRes = await postTag(
        makeRequest("/api/v1/tags", {
          method: "POST",
          userId: userA,
          json: { name: "focus" },
        }),
      );
      expect(tagDupRes.status).toBe(409);
      expect((await readJson(tagDupRes)).error?.code).toBe("NAME_CONFLICT");

      expect(
        (await deleteTag(makeRequest(`/api/v1/tags/${tag1.id}`, { method: "DELETE", userId: userA }), idCtx(tag1.id))).status,
      ).toBe(200);

      const tag2Res = await postTag(
        makeRequest("/api/v1/tags", {
          method: "POST",
          userId: userA,
          json: { name: "FOCUS" },
        }),
      );
      expect(tag2Res.status).toBe(201);
      const tag2 = (await readJson<{ id: string }>(tag2Res)).data!;

      const tagRestoreConflictRes = await restoreTagRoute(
        makeRequest(`/api/v1/tags/${tag1.id}/restore`, {
          method: "POST",
          userId: userA,
        }),
        idCtx(tag1.id),
      );
      expect(tagRestoreConflictRes.status).toBe(409);
      expect((await readJson(tagRestoreConflictRes)).error?.code).toBe("NAME_CONFLICT");

      // Clean restore of tag2 after deleting it
      expect(
        (await getTags(makeRequest("/api/v1/tags", { userId: userA }))).status,
      ).toBe(200);
      expect(
        (await getTagById(makeRequest(`/api/v1/tags/${tag2.id}`, { userId: userA }), idCtx(tag2.id))).status,
      ).toBe(200);
      expect(
        (await patchTag(makeRequest(`/api/v1/tags/${tag2.id}`, { method: "PATCH", userId: userA, json: { color: "#1F4E5F" } }), idCtx(tag2.id))).status,
      ).toBe(200);
      expect(
        (await deleteTag(makeRequest(`/api/v1/tags/${tag2.id}`, { method: "DELETE", userId: userA }), idCtx(tag2.id))).status,
      ).toBe(200);
      expect(
        (await restoreTagRoute(makeRequest(`/api/v1/tags/${tag2.id}/restore`, { method: "POST", userId: userA }), idCtx(tag2.id))).status,
      ).toBe(200);
    });

    it("enforces 422 IMMUTABLE_TYPE_VIOLATION on PATCH /activities/[id], supports convert-type, steps, and note convert-to-activity", async () => {
      const actRes = await postActivity(
        makeRequest("/api/v1/activities", {
          method: "POST",
          userId: userA,
          json: { title: "Draft Todo", type: "todo" },
        }),
      );
      expect(actRes.status).toBe(201);
      const act = (await readJson<{ id: string; type: string; serverRevision: number }>(actRes)).data!;

      // Direct PATCH with different type -> 422 IMMUTABLE_TYPE_VIOLATION
      const badTypePatch = await patchActivity(
        makeRequest(`/api/v1/activities/${act.id}`, {
          method: "PATCH",
          userId: userA,
          json: { type: "task" },
        }),
        idCtx(act.id),
      );
      expect(badTypePatch.status).toBe(422);
      expect((await readJson(badTypePatch)).error?.code).toBe("IMMUTABLE_TYPE_VIOLATION");

      // Convert type via POST /activities/[id]/convert-type
      const convRes = await convertActivityTypeRoute(
        makeRequest(`/api/v1/activities/${act.id}/convert-type`, {
          method: "POST",
          userId: userA,
          json: { targetType: "task" },
        }),
        idCtx(act.id),
      );
      expect(convRes.status).toBe(200);
      const convBody = (await readJson<{
        previousActivity: { id: string; deletedAt: string | null };
        createdActivity: { id: string; type: string; title: string };
      }>(convRes)).data!;
      expect(convBody.previousActivity.id).toBe(act.id);
      expect(convBody.previousActivity.deletedAt).not.toBeNull();
      expect(convBody.createdActivity.id).not.toBe(act.id);
      expect(convBody.createdActivity.type).toBe("task");
      expect(convBody.createdActivity.title).toBe("Draft Todo");

      const oldGetRes = await getActivityById(
        makeRequest(`/api/v1/activities/${act.id}`, { userId: userA }),
        idCtx(act.id),
      );
      expect(oldGetRes.status).toBe(404);

      const newActivityId = convBody.createdActivity.id;
      expect(
        (await getActivities(makeRequest("/api/v1/activities?type=task", { userId: userA }))).status,
      ).toBe(200);

      // Activity steps lifecycle
      const stepRes = await postActivityStep(
        makeRequest(`/api/v1/activities/${newActivityId}/steps`, {
          method: "POST",
          userId: userA,
          json: { title: "Step 1" },
        }),
        idCtx(newActivityId),
      );
      expect(stepRes.status).toBe(201);
      const step = (await readJson<{ id: string; isCompleted: boolean }>(stepRes)).data!;
      expect(step.isCompleted).toBe(false);

      const listStepsRes = await getActivitySteps(
        makeRequest(`/api/v1/activities/${newActivityId}/steps`, { userId: userA }),
        idCtx(newActivityId),
      );
      expect(listStepsRes.status).toBe(200);
      expect((await readJson<Array<{ id: string }>>(listStepsRes)).data?.length).toBe(1);

      const patchStepRes = await patchActivityStep(
        makeRequest(`/api/v1/activities/${newActivityId}/steps/${step.id}`, {
          method: "PATCH",
          userId: userA,
          json: { isCompleted: true },
        }),
        stepCtx(newActivityId, step.id),
      );
      expect(patchStepRes.status).toBe(200);
      expect((await readJson<{ isCompleted: boolean }>(patchStepRes)).data?.isCompleted).toBe(true);

      expect(
        (await deleteActivityStep(
          makeRequest(`/api/v1/activities/${newActivityId}/steps/${step.id}`, {
            method: "DELETE",
            userId: userA,
          }),
          stepCtx(newActivityId, step.id),
        )).status,
      ).toBe(200);
      expect(
        (await restoreActivityStepRoute(
          makeRequest(`/api/v1/activities/${newActivityId}/steps/${step.id}/restore`, {
            method: "POST",
            userId: userA,
          }),
          stepCtx(newActivityId, step.id),
        )).status,
      ).toBe(200);

      // Activity archive/unarchive/delete/restore
      expect(
        (await archiveActivityRoute(makeRequest(`/api/v1/activities/${newActivityId}/archive`, { method: "POST", userId: userA }), idCtx(newActivityId))).status,
      ).toBe(200);
      expect(
        (await unarchiveActivityRoute(makeRequest(`/api/v1/activities/${newActivityId}/unarchive`, { method: "POST", userId: userA }), idCtx(newActivityId))).status,
      ).toBe(200);
      expect(
        (await deleteActivity(makeRequest(`/api/v1/activities/${newActivityId}`, { method: "DELETE", userId: userA }), idCtx(newActivityId))).status,
      ).toBe(200);
      expect(
        (await restoreActivityRoute(makeRequest(`/api/v1/activities/${newActivityId}/restore`, { method: "POST", userId: userA }), idCtx(newActivityId))).status,
      ).toBe(200);

      // Notes CRUD + convert-to-activity
      const noteRes = await postNote(
        makeRequest("/api/v1/notes", {
          method: "POST",
          userId: userA,
          json: {
            title: "Read chapter 3",
            content: "Summarize key takeaways",
            noteKind: "inbox",
          },
        }),
      );
      expect(noteRes.status).toBe(201);
      const note = (await readJson<{ id: string }>(noteRes)).data!;

      expect(
        (await getNotes(makeRequest("/api/v1/notes?noteKind=inbox", { userId: userA }))).status,
      ).toBe(200);
      expect(
        (await getNoteById(makeRequest(`/api/v1/notes/${note.id}`, { userId: userA }), idCtx(note.id))).status,
      ).toBe(200);
      expect(
        (await patchNote(makeRequest(`/api/v1/notes/${note.id}`, { method: "PATCH", userId: userA, json: { isPinned: true } }), idCtx(note.id))).status,
      ).toBe(200);
      expect(
        (await archiveNoteRoute(makeRequest(`/api/v1/notes/${note.id}/archive`, { method: "POST", userId: userA }), idCtx(note.id))).status,
      ).toBe(200);
      expect(
        (await unarchiveNoteRoute(makeRequest(`/api/v1/notes/${note.id}/unarchive`, { method: "POST", userId: userA }), idCtx(note.id))).status,
      ).toBe(200);

      const convNoteRes = await convertNoteToActivityRoute(
        makeRequest(`/api/v1/notes/${note.id}/convert-to-activity`, {
          method: "POST",
          userId: userA,
          json: { type: "task" },
        }),
        idCtx(note.id),
      );
      expect(convNoteRes.status).toBe(200);
      const convNoteData = (await readJson<{
        note: { convertedActivityId: string | null };
        activity: { id: string; type: string; title: string };
      }>(convNoteRes)).data!;
      expect(convNoteData.note.convertedActivityId).toBe(convNoteData.activity.id);
      expect(convNoteData.activity.type).toBe("task");
      expect(convNoteData.activity.title).toBe("Read chapter 3");

      // Converting same note twice -> 409 CONFLICT
      const secondConvNoteRes = await convertNoteToActivityRoute(
        makeRequest(`/api/v1/notes/${note.id}/convert-to-activity`, {
          method: "POST",
          userId: userA,
        }),
        idCtx(note.id),
      );
      expect(secondConvNoteRes.status).toBe(409);

      expect(
        (await deleteNote(makeRequest(`/api/v1/notes/${note.id}`, { method: "DELETE", userId: userA }), idCtx(note.id))).status,
      ).toBe(200);
      expect(
        (await restoreNoteRoute(makeRequest(`/api/v1/notes/${note.id}/restore`, { method: "POST", userId: userA }), idCtx(note.id))).status,
      ).toBe(200);
    });

    it("calculates deduplicated Goal progress across multi-path relations, supports unlink/re-link, and keeps activities intact when Goal is deleted", async () => {
      // Vision + Goal + Roadmap + Milestone + Project + Activity
      const visionRes = await postVision(
        makeRequest("/api/v1/visions", {
          method: "POST",
          userId: userA,
          json: { title: "Long-term Mastery" },
        }),
      );
      expect(visionRes.status).toBe(201);
      const visionId = (await readJson<{ id: string }>(visionRes)).data!.id;
      expect(
        (await getVisions(makeRequest("/api/v1/visions", { userId: userA }))).status,
      ).toBe(200);
      expect(
        (await getVisionById(makeRequest(`/api/v1/visions/${visionId}`, { userId: userA }), idCtx(visionId))).status,
      ).toBe(200);
      expect(
        (await patchVision(makeRequest(`/api/v1/visions/${visionId}`, { method: "PATCH", userId: userA, json: { description: "Updated" } }), idCtx(visionId))).status,
      ).toBe(200);
      expect(
        (await archiveVisionRoute(makeRequest(`/api/v1/visions/${visionId}/archive`, { method: "POST", userId: userA }), idCtx(visionId))).status,
      ).toBe(200);
      expect(
        (await unarchiveVisionRoute(makeRequest(`/api/v1/visions/${visionId}/unarchive`, { method: "POST", userId: userA }), idCtx(visionId))).status,
      ).toBe(200);
      expect(
        (await deleteVision(makeRequest(`/api/v1/visions/${visionId}`, { method: "DELETE", userId: userA }), idCtx(visionId))).status,
      ).toBe(200);
      expect(
        (await restoreVisionRoute(makeRequest(`/api/v1/visions/${visionId}/restore`, { method: "POST", userId: userA }), idCtx(visionId))).status,
      ).toBe(200);

      const goalRes = await postGoal(
        makeRequest("/api/v1/goals", {
          method: "POST",
          userId: userA,
          json: { title: "Ship LifeOS API" },
        }),
      );
      const goalId = (await readJson<{ id: string }>(goalRes)).data!.id;

      const roadmapRes = await postRoadmap(
        makeRequest("/api/v1/roadmaps", {
          method: "POST",
          userId: userA,
          json: { goalId, title: "Phase 1 Roadmap" },
        }),
      );
      expect(roadmapRes.status).toBe(201);
      const roadmapId = (await readJson<{ id: string }>(roadmapRes)).data!.id;

      // Filter roadmaps by ?goalId=
      const filteredRoadmapsRes = await getRoadmaps(
        makeRequest(`/api/v1/roadmaps?goalId=${goalId}`, { userId: userA }),
      );
      expect(filteredRoadmapsRes.status).toBe(200);
      expect(
        (await readJson<Array<{ id: string }>>(filteredRoadmapsRes)).data?.some(
          (r) => r.id === roadmapId,
        ),
      ).toBe(true);
      expect(
        (await getRoadmapById(makeRequest(`/api/v1/roadmaps/${roadmapId}`, { userId: userA }), idCtx(roadmapId))).status,
      ).toBe(200);
      expect(
        (await patchRoadmap(makeRequest(`/api/v1/roadmaps/${roadmapId}`, { method: "PATCH", userId: userA, json: { title: "Phase 1 Roadmap v2" } }), idCtx(roadmapId))).status,
      ).toBe(200);
      expect(
        (await archiveRoadmapRoute(makeRequest(`/api/v1/roadmaps/${roadmapId}/archive`, { method: "POST", userId: userA }), idCtx(roadmapId))).status,
      ).toBe(200);
      expect(
        (await unarchiveRoadmapRoute(makeRequest(`/api/v1/roadmaps/${roadmapId}/unarchive`, { method: "POST", userId: userA }), idCtx(roadmapId))).status,
      ).toBe(200);
      expect(
        (await deleteRoadmap(makeRequest(`/api/v1/roadmaps/${roadmapId}`, { method: "DELETE", userId: userA }), idCtx(roadmapId))).status,
      ).toBe(200);
      expect(
        (await restoreRoadmapRoute(makeRequest(`/api/v1/roadmaps/${roadmapId}/restore`, { method: "POST", userId: userA }), idCtx(roadmapId))).status,
      ).toBe(200);

      const milestoneRes = await postMilestone(
        makeRequest("/api/v1/milestones", {
          method: "POST",
          userId: userA,
          json: { roadmapId, title: "Wave 4 Done" },
        }),
      );
      expect(milestoneRes.status).toBe(201);
      const milestoneId = (await readJson<{ id: string }>(milestoneRes)).data!.id;

      // Filter milestones by ?roadmapId=
      const filteredMilestonesRes = await getMilestones(
        makeRequest(`/api/v1/milestones?roadmapId=${roadmapId}`, { userId: userA }),
      );
      expect(filteredMilestonesRes.status).toBe(200);
      expect(
        (await readJson<Array<{ id: string }>>(filteredMilestonesRes)).data?.some(
          (m) => m.id === milestoneId,
        ),
      ).toBe(true);
      expect(
        (await getMilestoneById(makeRequest(`/api/v1/milestones/${milestoneId}`, { userId: userA }), idCtx(milestoneId))).status,
      ).toBe(200);
      expect(
        (await patchMilestone(makeRequest(`/api/v1/milestones/${milestoneId}`, { method: "PATCH", userId: userA, json: { title: "Wave 4 API Done" } }), idCtx(milestoneId))).status,
      ).toBe(200);
      expect(
        (await archiveMilestoneRoute(makeRequest(`/api/v1/milestones/${milestoneId}/archive`, { method: "POST", userId: userA }), idCtx(milestoneId))).status,
      ).toBe(200);
      expect(
        (await unarchiveMilestoneRoute(makeRequest(`/api/v1/milestones/${milestoneId}/unarchive`, { method: "POST", userId: userA }), idCtx(milestoneId))).status,
      ).toBe(200);
      expect(
        (await deleteMilestone(makeRequest(`/api/v1/milestones/${milestoneId}`, { method: "DELETE", userId: userA }), idCtx(milestoneId))).status,
      ).toBe(200);
      expect(
        (await restoreMilestoneRoute(makeRequest(`/api/v1/milestones/${milestoneId}/restore`, { method: "POST", userId: userA }), idCtx(milestoneId))).status,
      ).toBe(200);

      const projectRes = await postProject(
        makeRequest("/api/v1/projects", {
          method: "POST",
          userId: userA,
          json: { title: "API Project" },
        }),
      );
      expect(projectRes.status).toBe(201);
      const projectId = (await readJson<{ id: string }>(projectRes)).data!.id;
      expect(
        (await getProjects(makeRequest("/api/v1/projects", { userId: userA }))).status,
      ).toBe(200);
      expect(
        (await getProjectById(makeRequest(`/api/v1/projects/${projectId}`, { userId: userA }), idCtx(projectId))).status,
      ).toBe(200);
      expect(
        (await patchProject(makeRequest(`/api/v1/projects/${projectId}`, { method: "PATCH", userId: userA, json: { description: "REST API" } }), idCtx(projectId))).status,
      ).toBe(200);
      expect(
        (await archiveProjectRoute(makeRequest(`/api/v1/projects/${projectId}/archive`, { method: "POST", userId: userA }), idCtx(projectId))).status,
      ).toBe(200);
      expect(
        (await unarchiveProjectRoute(makeRequest(`/api/v1/projects/${projectId}/unarchive`, { method: "POST", userId: userA }), idCtx(projectId))).status,
      ).toBe(200);
      expect(
        (await deleteProject(makeRequest(`/api/v1/projects/${projectId}`, { method: "DELETE", userId: userA }), idCtx(projectId))).status,
      ).toBe(200);
      expect(
        (await restoreProjectRoute(makeRequest(`/api/v1/projects/${projectId}/restore`, { method: "POST", userId: userA }), idCtx(projectId))).status,
      ).toBe(200);

      const completedActRes = await postActivity(
        makeRequest("/api/v1/activities", {
          method: "POST",
          userId: userA,
          json: { title: "Write Route Handlers", completionState: "completed" },
        }),
      );
      const completedActId = (await readJson<{ id: string }>(completedActRes)).data!.id;

      const openActRes = await postActivity(
        makeRequest("/api/v1/activities", {
          method: "POST",
          userId: userA,
          json: { title: "Run Integration Suite", completionState: "open" },
        }),
      );
      const openActId = (await readJson<{ id: string }>(openActRes)).data!.id;

      // Link completedAct via ALL THREE paths (direct, project, milestone) -> deduplicated to 1
      for (const linkPayload of [
        { relationKind: "project_goals", sourceId: projectId, targetId: goalId },
        { relationKind: "activity_goals", sourceId: completedActId, targetId: goalId },
        { relationKind: "activity_projects", sourceId: completedActId, targetId: projectId },
        { relationKind: "activity_milestones", sourceId: completedActId, targetId: milestoneId },
        { relationKind: "activity_goals", sourceId: openActId, targetId: goalId },
      ]) {
        const res = await linkRelationRoute(
          makeRequest("/api/v1/relations/link", {
            method: "POST",
            userId: userA,
            json: linkPayload,
          }),
        );
        expect(res.status).toBe(200);
      }

      // List relations via GET /api/v1/relations
      const listRelRes = await getRelations(
        makeRequest(
          `/api/v1/relations?relationKind=activity_goals&sourceId=${completedActId}`,
          { userId: userA },
        ),
      );
      expect(listRelRes.status).toBe(200);
      expect((await readJson<Array<{ targetId: string }>>(listRelRes)).data?.length).toBe(1);

      // Missing sourceId/targetId -> 400 VALIDATION_ERROR
      const badRelListRes = await getRelations(
        makeRequest("/api/v1/relations?relationKind=activity_goals", { userId: userA }),
      );
      expect(badRelListRes.status).toBe(400);

      // GET /goals/[id] shows deduplicated progress: 1 completed / 2 total = 50% (NOT 3/4!)
      const goalProgressRes = await getGoalById(
        makeRequest(`/api/v1/goals/${goalId}`, { userId: userA }),
        idCtx(goalId),
      );
      expect(goalProgressRes.status).toBe(200);
      const goalWithProgress = (await readJson<{
        progress: { completedCount: number; totalCount: number; progress: number };
      }>(goalProgressRes)).data!;
      expect(goalWithProgress.progress.completedCount).toBe(1);
      expect(goalWithProgress.progress.totalCount).toBe(2);
      expect(goalWithProgress.progress.progress).toBe(50);

      // Unlink openAct from goal -> progress becomes 100% (1/1)
      const unlinkRes = await unlinkRelationRoute(
        makeRequest("/api/v1/relations/unlink", {
          method: "POST",
          userId: userA,
          json: {
            relationKind: "activity_goals",
            sourceId: openActId,
            targetId: goalId,
          },
        }),
      );
      expect(unlinkRes.status).toBe(200);

      const goalAfterUnlinkRes = await getGoalById(
        makeRequest(`/api/v1/goals/${goalId}`, { userId: userA }),
        idCtx(goalId),
      );
      const goalAfterUnlink = (await readJson<{
        progress: { completedCount: number; totalCount: number; progress: number };
      }>(goalAfterUnlinkRes)).data!;
      expect(goalAfterUnlink.progress.completedCount).toBe(1);
      expect(goalAfterUnlink.progress.totalCount).toBe(1);
      expect(goalAfterUnlink.progress.progress).toBe(100);

      // Re-link openAct cleanly -> progress returns to 50% (1/2)
      const relinkRes = await linkRelationRoute(
        makeRequest("/api/v1/relations/link", {
          method: "POST",
          userId: userA,
          json: {
            relationKind: "activity_goals",
            sourceId: openActId,
            targetId: goalId,
          },
        }),
      );
      expect(relinkRes.status).toBe(200);

      const goalAfterRelinkRes = await getGoalById(
        makeRequest(`/api/v1/goals/${goalId}`, { userId: userA }),
        idCtx(goalId),
      );
      const goalAfterRelink = (await readJson<{
        progress: { completedCount: number; totalCount: number; progress: number };
      }>(goalAfterRelinkRes)).data!;
      expect(goalAfterRelink.progress.completedCount).toBe(1);
      expect(goalAfterRelink.progress.totalCount).toBe(2);
      expect(goalAfterRelink.progress.progress).toBe(50);

      // DELETE /goals/[id] leaves linked activities untouched (GET /activities/[id] still 200)
      const delGoalRes = await deleteGoal(
        makeRequest(`/api/v1/goals/${goalId}`, {
          method: "DELETE",
          userId: userA,
        }),
        idCtx(goalId),
      );
      expect(delGoalRes.status).toBe(200);

      const goalGoneRes = await getGoalById(
        makeRequest(`/api/v1/goals/${goalId}`, { userId: userA }),
        idCtx(goalId),
      );
      expect(goalGoneRes.status).toBe(404);

      const actStillAlive1 = await getActivityById(
        makeRequest(`/api/v1/activities/${completedActId}`, { userId: userA }),
        idCtx(completedActId),
      );
      expect(actStillAlive1.status).toBe(200);

      const actStillAlive2 = await getActivityById(
        makeRequest(`/api/v1/activities/${openActId}`, { userId: userA }),
        idCtx(openActId),
      );
      expect(actStillAlive2.status).toBe(200);

      // Restore goal works too
      const restoreGoalRes = await restoreGoalRoute(
        makeRequest(`/api/v1/goals/${goalId}/restore`, {
          method: "POST",
          userId: userA,
        }),
        idCtx(goalId),
      );
      expect(restoreGoalRes.status).toBe(200);
      expect(
        (await unarchiveGoalRoute(
          makeRequest(`/api/v1/goals/${goalId}/unarchive`, {
            method: "POST",
            userId: userA,
          }),
          idCtx(goalId),
        )).status,
      ).toBe(200);
    });

    it("registers and signs in real accounts, protects mutations and revokes the browser session", async () => {
      const password = "a-password-for-integration-tests";
      const email = `${randomUUID()}@example.com`;
      const origin = "http://localhost";
      const context = (action: string) => ({ params: Promise.resolve({ action }) });
      const authRequest = (action: string, method: string, body?: unknown, cookie?: string) =>
        new Request(`${origin}/api/v1/auth/${action}`, {
          method,
          headers: { origin, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
          body: body === undefined ? undefined : JSON.stringify(body),
        });

      const register = await postAccount(authRequest("register", "POST", {
        email, password, displayName: "Real account",
      }), context("register"));
      const initialCookie = register.headers.get("set-cookie")?.split(";")[0];
      expect(register.status).toBe(200);
      expect(register.headers.get("set-cookie")).toContain("HttpOnly");
      const account = await getAccount(authRequest("me", "GET", undefined, initialCookie), context("me"));
      const identity = (await readJson<{ userId: string }>(account)).data!;
      createdUserIds.push(identity.userId);

      const signIn = await postAccount(authRequest("login", "POST", { email, password }, initialCookie), context("login"));
      expect(signIn.status).toBe(200);
      const cookie = signIn.headers.get("set-cookie")!.split(";")[0]!;
      expect((await getAccount(authRequest("me", "GET", undefined, initialCookie), context("me"))).status).toBe(401);
      expect((await patchAccount(authRequest("me", "PATCH", {
        displayName: "Updated account", timezone: "UTC", calendarPreference: "gregorian",
      }, cookie), context("me"))).status).toBe(200);

      const create = (requestOrigin: string) => postGoal(new Request(`${origin}/api/v1/goals`, {
        method: "POST",
        headers: { cookie, origin: requestOrigin, "content-type": "application/json" },
        body: JSON.stringify({ title: "Owned goal" }),
      }));
      expect((await create("https://other.example")).status).toBe(401);
      const created = await create(origin);
      expect(created.status).toBe(201);
      const goal = (await readJson<{ id: string; userId: string }>(created)).data!;
      expect(goal.userId).toBe(identity.userId);
      expect((await getGoalById(makeRequest(`/api/v1/goals/${goal.id}`, { userId: userB }), idCtx(goal.id))).status).toBe(404);
      expect((await postAccount(authRequest("logout", "POST", undefined, cookie), context("logout"))).status).toBe(200);
      expect((await getAccount(authRequest("me", "GET", undefined, cookie), context("me"))).status).toBe(401);
      expect((await getGoals(new Request(`${origin}/api/v1/goals`))).status).toBe(401);
    });

    it("rolls back a goal with an invalid initial relation and retains equal-rank rows across pages", async () => {
      const owner = await createIsolatedUser("Goal pagination");
      const missing = await postGoal(makeRequest("/api/v1/goals", {
        method: "POST", userId: owner, json: { title: "Rollback", visionId: randomUUID() },
      }));
      expect(missing.status).toBe(404);
      const empty = await getGoals(makeRequest("/api/v1/goals", { userId: owner }));
      expect((await readJson<unknown[]>(empty)).data).toEqual([]);

      const vision = await postVision(makeRequest("/api/v1/visions", {
        method: "POST", userId: owner, json: { title: "Related vision" },
      }));
      const visionId = (await readJson<{ id: string }>(vision)).data!.id;
      for (const title of ["First", "Second"]) {
        const created = await postGoal(makeRequest("/api/v1/goals", {
          method: "POST", userId: owner, json: { title, sortKey: "a0", visionId },
        }));
        expect(created.status).toBe(201);
      }
      const page = await getGoals(makeRequest("/api/v1/goals?limit=1", { userId: owner }));
      const first = (await readJson<{ id: string; sortKey: string }[]>(page)).data![0]!;
      const more = await getGoals(makeRequest(
        `/api/v1/goals?limit=1&cursor=${first.sortKey}&cursorId=${first.id}`, { userId: owner },
      ));
      const second = (await readJson<{ id: string }[]>(more)).data![0]!;
      expect(second.id).not.toBe(first.id);
      const relationBody = { relationKind: "goal_visions", side: "source", ids: [first.id, second.id] };
      const ownerBatch = await listRelationBatch(makeRequest("/api/v1/relations/batch", {
        method: "POST", userId: owner, json: relationBody,
      }));
      expect((await readJson<unknown[]>(ownerBatch)).data).toHaveLength(2);
      const foreignBatch = await listRelationBatch(makeRequest("/api/v1/relations/batch", {
        method: "POST", userId: userB, json: relationBody,
      }));
      expect((await readJson<unknown[]>(foreignBatch)).data).toEqual([]);
    });

    it("keeps a later change invisible until the earlier transaction for that user commits", async () => {
      const owner = await createIsolatedUser("Change cursor ordering");
      const ready = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();
      const input = (entityId: string) => ({
        userId: owner, entityType: "goal", entityId,
        operationKind: "create" as const, entityRevision: 1,
      });
      const first = db.transaction(async (tx) => {
        const event = await createDrizzleChangeLogRepository(tx).append(input(randomUUID()));
        ready.resolve();
        await release.promise;
        return event;
      });
      void first.catch(ready.reject);
      await ready.promise;
      const later = db.transaction((tx) => createDrizzleChangeLogRepository(tx).append(input(randomUUID())));
      const reader = createDrizzleChangeLogRepository(db);
      try {
        expect(await Promise.race([later.then(() => "committed"), new Promise((resolve) => setTimeout(resolve, 100, "waiting"))]))
          .toBe("waiting");
        expect(await reader.listSince(owner)).toEqual([]);
      } finally {
        release.resolve();
        await Promise.all([first, later]);
      }
      const [earlier, newer] = await Promise.all([first, later]);
      expect((await reader.listSince(owner, earlier.seq)).map((event) => event.seq)).toEqual([newer.seq]);
    });
  },
);
