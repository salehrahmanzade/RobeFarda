import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createActivity,
  createGoal,
  createLifeArea,
  createNote,
  createTag,
  softDeleteVision,
  createMilestone,
  createProject,
  createRoadmap,
  createVision,
  linkRelation,
  unlinkRelation,
  updateActivity,
} from "@/application/use-cases";
import { getKnowledgeWorld } from "@/application/use-cases/knowledge";
import { TEST_USER_HEADER } from "@/infrastructure/auth/session";
import { closeDbPool, getDb, loadEnvIfPresent } from "@/infrastructure/db";
import { runMigrations } from "@/infrastructure/db/migrate";
import * as s from "@/infrastructure/db/schema";
import { getUseCaseDeps } from "@/infrastructure/container";
import { createApiClient } from "@/shared/api/client";
import {
  indexWorld,
  areaBranch,
  routeStops,
} from "@/components/features/knowledge/world-model";
import { GET } from "../knowledge/route";

loadEnvIfPresent();
const owner = randomUUID(),
  other = randomUUID(),
  owners = [owner, other];
function client(user?: string) {
  return createApiClient({
    baseUrl: "http://localhost/api/v1",
    defaultHeaders: user ? { [TEST_USER_HEADER]: user } : {},
    fetchImpl: async (url, init) => GET(new Request(url, init)),
  });
}
describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "Knowledge Hub live projection",
  () => {
    beforeAll(async () => {
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
      await closeDbPool();
      const db = getDb();
      await runMigrations({ db });
      await db
        .insert(s.appUsers)
        .values(owners.map((id) => ({ id, displayName: "World test" })));
    });
    afterAll(async () => {
      const db = getDb();
      for (const table of [
        s.changeLog,
        s.activityProjects,
        s.projectMilestones,
        s.activityGoals,
        s.goalVisions,
        s.noteGoals,
        s.noteTags,
        s.goalLifeAreas,
        s.notes,
        s.tags,
        s.lifeAreas,
        s.habitTargetVersions,
        s.activities,
        s.projects,
        s.milestones,
        s.roadmaps,
        s.goals,
        s.visions,
      ]) {
        await db.delete(table).where(inArray(table.userId, owners));
      }
      await db.delete(s.appUsers).where(inArray(s.appUsers.id, owners));
      await closeDbPool();
    });
    it("traverses an area through a goal to its note and removes dangling edges after deletion", async () => {
      const deps = getUseCaseDeps();
      const area = await createLifeArea(deps, owner, { name: "Learning" });
      const deadline = "2026-12-12T12:00:00.000Z";
      const goal = await createGoal(deps, owner, {
        title: "Fluency",
        why: "Read in the original language",
        description: "Study over the winter",
        targetAt: deadline,
      });
      const note = await createNote(deps, owner, {
        content: "A useful reference",
      });
      const tag = await createTag(deps, owner, { name: "Research" });
      const vision = await createVision(deps, owner, { title: "Horizon" });
      await linkRelation(deps, owner, {
        relationKind: "goal_life_areas",
        sourceId: goal.id,
        targetId: area.id,
      });
      await linkRelation(deps, owner, {
        relationKind: "note_goals",
        sourceId: note.id,
        targetId: goal.id,
      });
      await linkRelation(deps, owner, {
        relationKind: "note_tags",
        sourceId: note.id,
        targetId: tag.id,
      });
      await linkRelation(deps, owner, {
        relationKind: "goal_visions",
        sourceId: goal.id,
        targetId: vision.id,
      });
      const initial = (await client(owner).knowledge())!,
        index = indexWorld(initial);
      const goalNode = index.byKey.get(`goal:${goal.id}`);
      expect(goalNode).toMatchObject({
        detail: "Read in the original language",
        description: "Study over the winter",
      });
      expect(new Date(goalNode?.targetAt ?? "").toISOString()).toBe(deadline);
      expect(areaBranch(index, `area:${area.id}`).has(`note:${note.id}`)).toBe(
        true,
      );
      expect(index.neighbors(`note:${note.id}`).map((n) => n.key)).toContain(
        "tag:" + tag.id,
      );
      await softDeleteVision(deps, owner, vision.id, {});
      const updated = (await client(owner).knowledge(initial.revision))!;
      expect(updated.nodes.some((n) => n.key === "vision:" + vision.id)).toBe(
        false,
      );
      expect(updated.edges.some((e) => e.from === "vision:" + vision.id)).toBe(
        false,
      );
    });
    it("keeps owner boundaries, includes isolated nodes, and rejects malformed requests", async () => {
      const orphan = await createVision(getUseCaseDeps(), other, {
        title: "Independent vision",
      });
      expect(
        (await client(other).knowledge())!.nodes.map((n) => n.key),
      ).toContain("vision:" + orphan.id);
      expect(
        (await client(owner).knowledge())!.nodes.map((n) => n.key),
      ).not.toContain("vision:" + orphan.id);
      await expect(client().knowledge()).rejects.toMatchObject({ status: 401 });
      await expect(client(owner).knowledge("bad")).rejects.toMatchObject({
        status: 400,
      });
    });
    it("shows a shared flag on two routes, counts each activity once, and follows changes and unlinks", async () => {
      const deps = getUseCaseDeps(),
        api = client(owner);
      const goal = await createGoal(deps, owner, { title: "Summit" });
      const r1 = await createRoadmap(deps, owner, {
        goalId: goal.id,
        title: "First route",
      });
      const r2 = await createRoadmap(deps, owner, {
        goalId: goal.id,
        title: "Second route",
      });
      const project = await createProject(deps, owner, {
        title: "Shared flag",
      });
      for (const r of [r1, r2]) {
        const m = await createMilestone(deps, owner, {
          roadmapId: r.id,
          title: "Station",
        });
        await linkRelation(deps, owner, {
          relationKind: "project_milestones",
          sourceId: project.id,
          targetId: m.id,
        });
      }
      const a = await createActivity(deps, owner, {
        title: "Shared work",
        type: "task",
      });
      const b = await createActivity(deps, owner, {
        title: "Second task",
        type: "todo",
      });
      await linkRelation(deps, owner, {
        relationKind: "activity_projects",
        sourceId: a.id,
        targetId: project.id,
      });
      for (const activity of [a, b])
        await linkRelation(deps, owner, {
          relationKind: "activity_goals",
          sourceId: activity.id,
          targetId: goal.id,
        });
      const before = (await api.knowledge())!;
      expect(await api.knowledge(before.revision)).toBeNull();
      await updateActivity(deps, owner, a.id, {
        completionState: "completed",
        baseServerRevision: a.serverRevision,
      });
      const after = (await api.knowledge(before.revision))!,
        index = indexWorld(after);
      expect(index.byKey.get(`goal:${goal.id}`)?.progress).toBe(50);
      for (const route of [r1, r2]) {
        const node = index.byKey.get(`roadmap:${route.id}`)!;
        expect(node.progress).toBe(100);
        expect(routeStops(index, node).map((n) => n.key)).toContain(
          "project:" + project.id,
        );
      }
      expect(index.byKey.get(`project:${project.id}`)).toMatchObject({
        status: "active",
        progress: 100,
      });
      await unlinkRelation(deps, owner, {
        relationKind: "activity_projects",
        sourceId: a.id,
        targetId: project.id,
      });
      const changed = (await api.knowledge(after.revision))!;
      expect(indexWorld(changed).byKey.get(`roadmap:${r2.id}`)?.progress).toBe(
        0,
      );
      expect(changed.edges).not.toContainEqual({
        from: "project:" + project.id,
        to: "activity:" + a.id,
      });
    });
    it("isolates invalid weights and invalidates habit data at local midnight without a write", async () => {
      const deps = getUseCaseDeps();
      const goal = await createGoal(deps, owner, {
        title: "Weights pending",
        progressMode: "weighted_automatic",
      });
      await createRoadmap(deps, owner, {
        goalId: goal.id,
        title: "Partial",
        weight: 70,
      });
      await createActivity(deps, owner, {
        title: "Water",
        type: "habit",
        habitTimezone: "Asia/Tehran",
      });
      const at = (time: string) => ({ ...deps, now: () => new Date(time) });
      const one = (await getKnowledgeWorld(at("2026-12-05T20:29:55Z"), owner))!;
      expect(one.nodes.find((n) => n.key === "goal:" + goal.id)).toMatchObject({
        progress: null,
        issue: "INVALID_WEIGHT_SUM",
      });
      expect(
        await getKnowledgeWorld(
          at("2026-12-05T20:29:59Z"),
          owner,
          one.revision,
        ),
      ).toBeNull();
      expect(
        (
          await getKnowledgeWorld(
            at("2026-12-05T20:30:00Z"),
            owner,
            one.revision,
          )
        )?.revision,
      ).not.toBe(one.revision);
    });
  },
);
