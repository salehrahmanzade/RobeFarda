import { beforeEach, describe, expect, it } from "vitest";
import {
  ConflictError,
  InvariantViolationError,
  NotFoundError,
  ValidationError,
} from "../../domain/errors";
import {
  type UseCaseDeps,
  archiveActivity,
  archiveGoal,
  archiveLifeArea,
  archiveMilestone,
  archiveNote,
  archiveProject,
  archiveRoadmap,
  archiveVision,
  convertActivityType,
  convertNoteToActivity,
  createActivity,
  createActivityStep,
  createGoal,
  createLifeArea,
  createMilestone,
  createNote,
  createProject,
  createRoadmap,
  createTag,
  createVision,
  getActivity,
  getGoal,
  getLifeArea,
  getMilestone,
  getNote,
  getProject,
  getRoadmap,
  getTag,
  getVision,
  linkRelation,
  listActivities,
  listActivitySteps,
  listGoals,
  listLifeAreas,
  listMilestones,
  listNotes,
  listProjects,
  listRelations,
  listRoadmaps,
  listTags,
  listVisions,
  restoreActivity,
  restoreActivityStep,
  restoreGoal,
  restoreLifeArea,
  restoreMilestone,
  restoreNote,
  restoreProject,
  restoreRoadmap,
  restoreTag,
  restoreVision,
  softDeleteActivity,
  softDeleteActivityStep,
  softDeleteGoal,
  softDeleteLifeArea,
  softDeleteMilestone,
  softDeleteNote,
  softDeleteProject,
  softDeleteRoadmap,
  softDeleteTag,
  softDeleteVision,
  unarchiveActivity,
  unarchiveGoal,
  unarchiveLifeArea,
  unarchiveMilestone,
  unarchiveNote,
  unarchiveProject,
  unarchiveRoadmap,
  unarchiveVision,
  unlinkRelation,
  updateActivity,
  updateActivityStep,
  updateGoal,
  updateLifeArea,
  updateMilestone,
  updateNote,
  updateProject,
  updateRoadmap,
  updateTag,
  updateVision,
} from "../index";
import { InMemoryUnitOfWork } from "./in-memory-uow";

const USER_A = "00000000-0000-4000-8000-000000000001";
const USER_B = "00000000-0000-4000-8000-000000000002";

function makeDeterministicDeps(uow: InMemoryUnitOfWork): {
  deps: UseCaseDeps;
  advanceClock: (ms: number) => void;
} {
  let idCounter = 1;
  let currentTime = new Date("2026-12-01T10:00:00.000Z").getTime();

  const deps: UseCaseDeps = {
    uow,
    idGenerator: () => {
      const hex = idCounter.toString(16).padStart(12, "0");
      idCounter += 1;
      return `11111111-1111-4111-8111-${hex}`;
    },
    now: () => new Date(currentTime),
  };

  return {
    deps,
    advanceClock: (ms: number) => {
      currentTime += ms;
    },
  };
}

describe("LifeOS Application Layer Use Cases", () => {
  let uow: InMemoryUnitOfWork;
  let deps: UseCaseDeps;
  let advanceClock: (ms: number) => void;

  beforeEach(() => {
    uow = new InMemoryUnitOfWork();
    const setup = makeDeterministicDeps(uow);
    deps = setup.deps;
    advanceClock = setup.advanceClock;
  });

  describe("change_log emissions, sortKey generation & OCC", () => {
    it("emits monotonic change_log entries for every LifeArea/Tag/Vision CRUD + lifecycle mutation and enforces NAME_CONFLICT on create & restore", async () => {
      const la1 = await createLifeArea(deps, USER_A, { name: "Health" });
      const la2 = await createLifeArea(deps, USER_A, { name: "Career" });
      expect(la1.sortKey).toBe("a0");
      expect(la2.sortKey > la1.sortKey).toBe(true);

      // Case-insensitive active name conflict
      await expect(
        createLifeArea(deps, USER_A, { name: "health" }),
      ).rejects.toMatchObject({ code: "NAME_CONFLICT", httpStatus: 409 });

      const updatedLa = await updateLifeArea(deps, USER_A, la1.id, {
        name: "Health & Fitness",
        baseServerRevision: 1,
      });
      expect(updatedLa.serverRevision).toBe(2);

      // OCC conflict
      await expect(
        updateLifeArea(deps, USER_A, la1.id, {
          name: "Stale Update",
          baseServerRevision: 1,
        }),
      ).rejects.toMatchObject({ code: "REVISION_CONFLICT", httpStatus: 409 });

      const archived = await archiveLifeArea(deps, USER_A, la1.id, {
        baseServerRevision: 2,
      });
      expect(archived.archivedAt).not.toBeNull();
      expect(archived.serverRevision).toBe(3);

      const unarchived = await unarchiveLifeArea(deps, USER_A, la1.id, {
        baseServerRevision: 3,
      });
      expect(unarchived.archivedAt).toBeNull();
      expect(unarchived.serverRevision).toBe(4);

      const deleted = await softDeleteLifeArea(deps, USER_A, la1.id, {
        baseServerRevision: 4,
      });
      expect(deleted.deletedAt).not.toBeNull();
      expect(deleted.serverRevision).toBe(5);

      // Recreating an active LifeArea with the same name succeeds while deleted
      const replacement = await createLifeArea(deps, USER_A, {
        name: "health & fitness",
      });
      expect(replacement.id).not.toBe(la1.id);

      // Restoring old LifeArea collides with active replacement -> NAME_CONFLICT (409)
      await expect(
        restoreLifeArea(deps, USER_A, la1.id),
      ).rejects.toMatchObject({ code: "NAME_CONFLICT", httpStatus: 409 });

      // Soft-delete replacement, then restore original -> preserves original UUID!
      await softDeleteLifeArea(deps, USER_A, replacement.id);
      const restored = await restoreLifeArea(deps, USER_A, la1.id);
      expect(restored.id).toBe(la1.id);
      expect(restored.deletedAt).toBeNull();
      expect(restored.serverRevision).toBe(6);

      // Tag lifecycle (no archivedAt) + NAME_CONFLICT on restore
      const tag = await createTag(deps, USER_A, { name: "Focus" });
      await updateTag(deps, USER_A, tag.id, { color: "#1B4332" });
      await softDeleteTag(deps, USER_A, tag.id);
      const tagDup = await createTag(deps, USER_A, { name: "focus" });
      await expect(restoreTag(deps, USER_A, tag.id)).rejects.toBeInstanceOf(
        ConflictError,
      );
      await softDeleteTag(deps, USER_A, tagDup.id);
      const restoredTag = await restoreTag(deps, USER_A, tag.id);
      expect(restoredTag.id).toBe(tag.id);
      expect(restoredTag.deletedAt).toBeNull();

      // Vision full lifecycle
      const vision = await createVision(deps, USER_A, { title: "Calm Mastery" });
      await updateVision(deps, USER_A, vision.id, {
        externalUrl: "https://example.com",
      });
      await archiveVision(deps, USER_A, vision.id);
      await unarchiveVision(deps, USER_A, vision.id);
      await softDeleteVision(deps, USER_A, vision.id);
      const restoredVision = await restoreVision(deps, USER_A, vision.id);
      expect(restoredVision.id).toBe(vision.id);

      // Verify change_log recorded every single mutation cleanly
      const log = uow.getAllChangeLog();
      expect(log.map((e) => `${e.entityType}:${e.operationKind}`)).toEqual([
        "life_area:create",
        "life_area:create",
        "life_area:update",
        "life_area:update",
        "life_area:update",
        "life_area:delete",
        "life_area:create",
        "life_area:delete",
        "life_area:restore",
        "tag:create",
        "tag:update",
        "tag:delete",
        "tag:create",
        "tag:delete",
        "tag:restore",
        "vision:create",
        "vision:update",
        "vision:update",
        "vision:update",
        "vision:delete",
        "vision:restore",
      ]);
      expect(log.every((e, i) => e.seq === i + 1)).toBe(true);
    });

    it("rejects invalid sortKey and enforces tenant isolation", async () => {
      await expect(
        createGoal(deps, USER_A, { title: "Bad sort", sortKey: "000" }),
      ).rejects.toBeInstanceOf(ValidationError);

      const goal = await createGoal(deps, USER_A, { title: "User A Goal" });
      await expect(getGoal(deps, USER_B, goal.id)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      await expect(
        updateGoal(deps, USER_B, goal.id, { title: "Hijack" }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(await listGoals(deps, USER_B)).toHaveLength(0);
    });
  });

  describe("Goals, Roadmaps, Milestones, Projects & ProgressEngine integration", () => {
    it("supports simple-first Goal creation, hybrid Milestone default manualWeight=50, and ProgressEngine DAG deduplication", async () => {
      // Simple-first: only title required
      const goal = await createGoal(deps, USER_A, { title: "Ship LifeOS" });
      expect(goal.progressMode).toBe("automatic");
      expect(goal.status).toBe("active");

      const roadmap = await createRoadmap(deps, USER_A, {
        goalId: goal.id,
        title: "Phase 1",
      });
      // Hybrid milestone without manualWeight -> defaults to 50
      const milestone = await createMilestone(deps, USER_A, {
        roadmapId: roadmap.id,
        title: "Core Backend",
        completionMode: "hybrid",
        manualProgress: 80,
      });
      expect(milestone.manualWeight).toBe(50);

      const project = await createProject(deps, USER_A, { title: "API v1" });

      // Activity A is completed and linked directly to Goal, Milestone, AND Project (3 paths -> counted ONCE!)
      const actA = await createActivity(deps, USER_A, {
        title: "Design Schema",
        completionState: "completed",
      });
      // Activity B is open and linked to Project -> counted once
      const actB = await createActivity(deps, USER_A, {
        title: "Build Routes",
        completionState: "open",
      });
      // Activity C is completed + archived -> MUST stay counted in progress!
      const actC = await createActivity(deps, USER_A, {
        title: "Setup Tooling",
        completionState: "completed",
      });
      await archiveActivity(deps, USER_A, actC.id);

      // Activity D is open + archived -> MUST be excluded!
      const actD = await createActivity(deps, USER_A, {
        title: "Old Draft",
        completionState: "open",
      });
      await archiveActivity(deps, USER_A, actD.id);

      // Activity E is cancelled -> MUST be excluded!
      const actE = await createActivity(deps, USER_A, {
        title: "Cancelled Spike",
        completionState: "cancelled",
      });

      await linkRelation(deps, USER_A, {
        relationKind: "project_goals",
        sourceId: project.id,
        targetId: goal.id,
      });
      await linkRelation(deps, USER_A, {
        relationKind: "project_milestones",
        sourceId: project.id,
        targetId: milestone.id,
      });
      await linkRelation(deps, USER_A, {
        relationKind: "activity_goals",
        sourceId: actA.id,
        targetId: goal.id,
      });
      await linkRelation(deps, USER_A, {
        relationKind: "activity_milestones",
        sourceId: actA.id,
        targetId: milestone.id,
      });
      for (const act of [actA, actB, actC, actD, actE]) {
        await linkRelation(deps, USER_A, {
          relationKind: "activity_projects",
          sourceId: act.id,
          targetId: project.id,
        });
      }

      // Eligible activities under Goal/Project: actA (completed), actB (open), actC (completed+archived) => 2/3 = 66.67%
      const fetchedGoal = await getGoal(deps, USER_A, goal.id);
      expect(fetchedGoal.progress.completedCount).toBe(2);
      expect(fetchedGoal.progress.totalCount).toBe(3);
      expect(fetchedGoal.progress.progress).toBe(66.67);

      const listedGoals = await listGoals(deps, USER_A);
      expect(listedGoals).toHaveLength(1);
      expect(listedGoals[0]?.progress.progress).toBe(66.67);

      const fetchedProject = await getProject(deps, USER_A, project.id);
      expect(fetchedProject.progress.completedCount).toBe(2);
      expect(fetchedProject.progress.totalCount).toBe(3);
      expect(fetchedProject.progress.progress).toBe(66.67);

      // Hybrid milestone: 0.5 * 80 + 0.5 * 66.6667 = 73.33%
      const fetchedMilestone = await getMilestone(deps, USER_A, milestone.id);
      expect(fetchedMilestone.progress.progress).toBe(73.33);

      const fetchedRoadmap = await getRoadmap(deps, USER_A, roadmap.id);
      expect(fetchedRoadmap.progress.progress).toBe(66.67);

      // Verify lists & lifecycle for Goal, Roadmap, Milestone, Project
      expect(await listRoadmaps(deps, USER_A, { goalId: goal.id })).toHaveLength(1);
      expect(
        await listMilestones(deps, USER_A, { roadmapId: roadmap.id }),
      ).toHaveLength(1);
      expect(await listProjects(deps, USER_A)).toHaveLength(1);

      await updateGoal(deps, USER_A, goal.id, {
        startAt: new Date("2026-12-01T00:00:00Z"),
        targetAt: new Date("2026-12-31T00:00:00Z"),
      });
      await expect(
        updateGoal(deps, USER_A, goal.id, {
          targetAt: new Date("2026-11-01T00:00:00Z"),
        }),
      ).rejects.toMatchObject({ code: "INVALID_TIME_RANGE" });
    });

    it("does NOT destroy linked Activities when a Goal or Project is archived or soft-deleted", async () => {
      const goal = await createGoal(deps, USER_A, { title: "Health Goal" });
      const project = await createProject(deps, USER_A, { title: "Marathon Prep" });
      const activity = await createActivity(deps, USER_A, {
        title: "Run 5km",
        type: "task",
      });

      await linkRelation(deps, USER_A, {
        relationKind: "activity_goals",
        sourceId: activity.id,
        targetId: goal.id,
      });
      await linkRelation(deps, USER_A, {
        relationKind: "activity_projects",
        sourceId: activity.id,
        targetId: project.id,
      });

      const updatedProject = await updateProject(deps, USER_A, project.id, {
        title: "API v1 Updated",
        baseServerRevision: 1,
      });
      expect(updatedProject.title).toBe("API v1 Updated");
      expect(updatedProject.serverRevision).toBe(2);

      // Archive and soft-delete Goal and Project
      await archiveGoal(deps, USER_A, goal.id);
      await softDeleteGoal(deps, USER_A, goal.id);
      await archiveProject(deps, USER_A, project.id);
      await softDeleteProject(deps, USER_A, project.id);

      // Activity MUST remain completely active and intact!
      const survivingActivity = await getActivity(deps, USER_A, activity.id);
      expect(survivingActivity.id).toBe(activity.id);
      expect(survivingActivity.deletedAt).toBeNull();
      expect(survivingActivity.archivedAt).toBeNull();

      // Goal & Project can be restored independently
      await restoreGoal(deps, USER_A, goal.id);
      await unarchiveGoal(deps, USER_A, goal.id);
      await restoreProject(deps, USER_A, project.id);
      await unarchiveProject(deps, USER_A, project.id);
      expect((await getGoal(deps, USER_A, goal.id)).deletedAt).toBeNull();
      expect((await getProject(deps, USER_A, project.id)).deletedAt).toBeNull();
    });

    it("enforces owning Goal/Roadmap existence on Roadmap/Milestone creation", async () => {
      const missingId = "99999999-9999-4999-8999-999999999999";
      await expect(
        createRoadmap(deps, USER_A, { goalId: missingId, title: "Orphan" }),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        createMilestone(deps, USER_A, {
          roadmapId: missingId,
          title: "Orphan",
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      const goal = await createGoal(deps, USER_A, { title: "Real Goal" });
      const roadmap = await createRoadmap(deps, USER_A, {
        goalId: goal.id,
        title: "Real Roadmap",
      });
      const milestone = await createMilestone(deps, USER_A, {
        roadmapId: roadmap.id,
        title: "Real Milestone",
      });

      await updateRoadmap(deps, USER_A, roadmap.id, { title: "Updated RM" });
      await archiveRoadmap(deps, USER_A, roadmap.id);
      await unarchiveRoadmap(deps, USER_A, roadmap.id);
      await softDeleteRoadmap(deps, USER_A, roadmap.id);
      await restoreRoadmap(deps, USER_A, roadmap.id);

      await updateMilestone(deps, USER_A, milestone.id, {
        completionMode: "hybrid",
      });
      const updatedMs = await getMilestone(deps, USER_A, milestone.id);
      expect(updatedMs.manualWeight).toBe(50);

      await archiveMilestone(deps, USER_A, milestone.id);
      await unarchiveMilestone(deps, USER_A, milestone.id);
      await softDeleteMilestone(deps, USER_A, milestone.id);
      await restoreMilestone(deps, USER_A, milestone.id);
    });
  });

  describe("Activities, Steps & Type Conversion", () => {
    it("defaults type to 'todo', manages completionState/completedAt, enforces immutable type on update, and restores with original id+type", async () => {
      const todo = await createActivity(deps, USER_A, { title: "Buy milk" });
      expect(todo.type).toBe("todo");
      expect(todo.completionState).toBe("open");
      expect(todo.completedAt).toBeNull();

      // Reject immutable type change via updateActivity
      await expect(
        updateActivity(deps, USER_A, todo.id, { type: "habit" }),
      ).rejects.toMatchObject({
        code: "IMMUTABLE_TYPE_VIOLATION",
        httpStatus: 422,
      });

      advanceClock(5000);
      const completed = await updateActivity(deps, USER_A, todo.id, {
        completionState: "completed",
        baseServerRevision: 1,
      });
      expect(completed.completionState).toBe("completed");
      expect(completed.completedAt?.toISOString()).toBe(
        "2026-12-01T10:00:05.000Z",
      );

      const reopened = await updateActivity(deps, USER_A, todo.id, {
        completionState: "open",
        baseServerRevision: 2,
      });
      expect(reopened.completedAt).toBeNull();

      await archiveActivity(deps, USER_A, todo.id);
      await unarchiveActivity(deps, USER_A, todo.id);
      await softDeleteActivity(deps, USER_A, todo.id);
      const restored = await restoreActivity(deps, USER_A, todo.id);
      expect(restored.id).toBe(todo.id);
      expect(restored.type).toBe("todo");
      expect(restored.deletedAt).toBeNull();
    });

    it("executes convertActivityType atomically: soft-deletes original, creates new UUID with target type, and writes 2 change_log entries", async () => {
      const habit = await createActivity(deps, USER_A, {
        title: "Read 20 pages",
        type: "habit",
        habitTimezone: "Asia/Tehran",
        habitMeasurement: "quantity",
        habitTargetValue: 20,
        habitTargetUnit: "pages",
      });

      const logCountBefore = uow.getAllChangeLog().length;
      const { previousActivity, createdActivity } = await convertActivityType(
        deps,
        USER_A,
        habit.id,
        { targetType: "task", baseServerRevision: 1 },
      );

      expect(previousActivity.id).toBe(habit.id);
      expect(previousActivity.deletedAt).not.toBeNull();
      expect(previousActivity.serverRevision).toBe(2);

      expect(createdActivity.id).not.toBe(habit.id);
      expect(createdActivity.type).toBe("task");
      expect(createdActivity.title).toBe("Read 20 pages");
      expect(createdActivity.serverRevision).toBe(1);
      // Habit-only fields must be cleared when converting to non-habit
      expect(createdActivity.habitTimezone).toBeNull();
      expect(createdActivity.habitMeasurement).toBeNull();
      expect(createdActivity.habitTargetValue).toBeNull();

      // Old activity is excluded from active reads, new one is active
      await expect(getActivity(deps, USER_A, habit.id)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      const fetchedNew = await getActivity(deps, USER_A, createdActivity.id);
      expect(fetchedNew.type).toBe("task");

      const newLogs = uow.getAllChangeLog().slice(logCountBefore);
      expect(newLogs).toHaveLength(2);
      expect(newLogs[0]).toMatchObject({
        entityType: "activity",
        entityId: habit.id,
        operationKind: "delete",
        entityRevision: 2,
      });
      expect(newLogs[1]).toMatchObject({
        entityType: "activity",
        entityId: createdActivity.id,
        relatedEntityId: habit.id,
        operationKind: "create",
        entityRevision: 1,
      });

      // OCC failure on stale conversion rolls back cleanly (no partial creation)
      await expect(
        convertActivityType(deps, USER_A, createdActivity.id, {
          targetType: "todo",
          baseServerRevision: 99,
        }),
      ).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
      expect(await listActivities(deps, USER_A)).toHaveLength(1);
    });

    it("manages ActivitySteps with parent validation and change_log relatedEntityId", async () => {
      const activity = await createActivity(deps, USER_A, {
        title: "Prepare Release",
      });
      const step1 = await createActivityStep(deps, USER_A, activity.id, {
        title: "Write changelog",
      });
      const step2 = await createActivityStep(deps, USER_A, activity.id, {
        title: "Tag release",
      });
      expect(step2.sortKey > step1.sortKey).toBe(true);

      const updated = await updateActivityStep(deps, USER_A, step1.id, {
        isCompleted: true,
        baseServerRevision: 1,
      });
      expect(updated.isCompleted).toBe(true);

      await softDeleteActivityStep(deps, USER_A, step1.id);
      expect(await listActivitySteps(deps, USER_A, activity.id)).toHaveLength(1);

      const restored = await restoreActivityStep(deps, USER_A, step1.id);
      expect(restored.deletedAt).toBeNull();
      expect(await listActivitySteps(deps, USER_A, activity.id)).toHaveLength(2);

      const stepLogs = uow
        .getAllChangeLog()
        .filter((e) => e.entityType === "activity_step");
      expect(stepLogs.map((e) => e.operationKind)).toEqual([
        "create",
        "create",
        "update",
        "delete",
        "restore",
      ]);
      expect(stepLogs.every((e) => e.relatedEntityId === activity.id)).toBe(
        true,
      );
    });
  });

  describe("Notes & convertNoteToActivity", () => {
    it("creates, updates, archives, soft-deletes, restores, and converts a Note to an Activity atomically", async () => {
      const note = await createNote(deps, USER_A, {
        title: "Book Idea",
        content: "Outline chapters 1-3",
        noteKind: "idea",
        isPinned: true,
      });
      await updateNote(deps, USER_A, note.id, { content: "Outline chapters 1-5" });
      await archiveNote(deps, USER_A, note.id);
      await unarchiveNote(deps, USER_A, note.id);
      await softDeleteNote(deps, USER_A, note.id);
      const restored = await restoreNote(deps, USER_A, note.id);
      expect(restored.id).toBe(note.id);
      expect(await listNotes(deps, USER_A, { noteKind: "idea" })).toHaveLength(1);

      const logCountBefore = uow.getAllChangeLog().length;
      const result = await convertNoteToActivity(deps, USER_A, note.id, {
        type: "task",
        plannedForDate: "2026-12-02",
        priority: 2,
      });

      expect(result.activity.title).toBe("Book Idea");
      expect(result.activity.type).toBe("task");
      expect(result.activity.description).toBe("Outline chapters 1-5");
      expect(result.activity.plannedForDate).toBe("2026-12-02");
      expect(result.note.convertedActivityId).toBe(result.activity.id);
      expect(result.note.serverRevision).toBe(restored.serverRevision + 1);

      const fetchedNote = await getNote(deps, USER_A, note.id);
      expect(fetchedNote.convertedActivityId).toBe(result.activity.id);

      const newLogs = uow.getAllChangeLog().slice(logCountBefore);
      expect(newLogs).toHaveLength(2);
      expect(newLogs[0]).toMatchObject({
        entityType: "activity",
        entityId: result.activity.id,
        relatedEntityId: note.id,
        operationKind: "create",
      });
      expect(newLogs[1]).toMatchObject({
        entityType: "note",
        entityId: note.id,
        relatedEntityId: result.activity.id,
        operationKind: "update",
      });

      // Second conversion attempt fails cleanly
      await expect(
        convertNoteToActivity(deps, USER_A, note.id),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe("Relations (14 M:N junction tables & Tombstone lifecycle)", () => {
    it("supports link, unlink (soft tombstone), re-link (revision bump + deletedAt cleared), weight rules, and cross-tenant checks", async () => {
      const goal = await createGoal(deps, USER_A, { title: "Goal" });
      const vision = await createVision(deps, USER_A, { title: "Vision" });
      const activity = await createActivity(deps, USER_A, { title: "Task" });
      const otherUserGoal = await createGoal(deps, USER_B, { title: "Other" });

      // Weight rejected on unweighted relation (goal_visions)
      await expect(
        linkRelation(deps, USER_A, {
          relationKind: "goal_visions",
          sourceId: goal.id,
          targetId: vision.id,
          weight: 50,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      // Cross-tenant endpoint rejected
      await expect(
        linkRelation(deps, USER_A, {
          relationKind: "activity_goals",
          sourceId: activity.id,
          targetId: otherUserGoal.id,
          weight: 40,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      // Link weighted relation
      const link1 = await linkRelation(deps, USER_A, {
        relationKind: "activity_goals",
        sourceId: activity.id,
        targetId: goal.id,
        weight: 60,
      });
      expect(link1.serverRevision).toBe(1);
      expect(link1.deletedAt).toBeNull();
      expect(link1.weight).toBe(60);

      // Unlink sets deletedAt and increments revision (never hard deletes)
      const unlinked = await unlinkRelation(deps, USER_A, {
        relationKind: "activity_goals",
        sourceId: activity.id,
        targetId: goal.id,
      });
      expect(unlinked.deletedAt).not.toBeNull();
      expect(unlinked.serverRevision).toBe(2);
      expect(
        await listRelations(deps, USER_A, {
          relationKind: "activity_goals",
          sourceId: activity.id,
        }),
      ).toHaveLength(0);
      expect(
        await listRelations(deps, USER_A, {
          relationKind: "activity_goals",
          sourceId: activity.id,
          includeDeleted: true,
        }),
      ).toHaveLength(1);

      // Re-link clears deletedAt, updates weight, increments serverRevision to 3
      const relinked = await linkRelation(deps, USER_A, {
        relationKind: "activity_goals",
        sourceId: activity.id,
        targetId: goal.id,
        weight: 100,
      });
      expect(relinked.deletedAt).toBeNull();
      expect(relinked.weight).toBe(100);
      expect(relinked.serverRevision).toBe(3);

      const relLogs = uow
        .getAllChangeLog()
        .filter((e) => e.entityType === "activity_goals");
      expect(relLogs).toHaveLength(3);
      expect(relLogs.map((l) => l.operationKind)).toEqual([
        "link",
        "unlink",
        "link",
      ]);
      expect(relLogs[0]?.entityId).toBe(activity.id);
      expect(relLogs[0]?.relatedEntityId).toBe(goal.id);
    });

    it("rejects linking a soft-deleted endpoint and supports querying by targetId", async () => {
      const lifeArea = await createLifeArea(deps, USER_A, { name: "Learning" });
      const note = await createNote(deps, USER_A, { content: "Study notes" });
      const link = await linkRelation(deps, USER_A, {
        relationKind: "note_life_areas",
        sourceId: note.id,
        targetId: lifeArea.id,
      });
      expect(link.weight).toBeNull();

      const byTarget = await listRelations(deps, USER_A, {
        relationKind: "note_life_areas",
        targetId: lifeArea.id,
      });
      expect(byTarget).toHaveLength(1);

      await softDeleteNote(deps, USER_A, note.id);
      await expect(
        linkRelation(deps, USER_A, {
          relationKind: "note_life_areas",
          sourceId: note.id,
          targetId: lifeArea.id,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe("Remaining getters & edge cases", () => {
    it("reads LifeArea, Tag, Vision and verifies list filters", async () => {
      const la = await createLifeArea(deps, USER_A, { name: "Focus Area" });
      const tag = await createTag(deps, USER_A, { name: "DeepWork" });
      const vision = await createVision(deps, USER_A, { title: "Long Term" });

      expect((await getLifeArea(deps, USER_A, la.id)).id).toBe(la.id);
      expect((await getTag(deps, USER_A, tag.id)).id).toBe(tag.id);
      expect((await getVision(deps, USER_A, vision.id)).id).toBe(vision.id);

      expect(await listLifeAreas(deps, USER_A)).toHaveLength(1);
      expect(await listTags(deps, USER_A)).toHaveLength(1);
      expect(await listVisions(deps, USER_A)).toHaveLength(1);

      // Note with empty title and content fails convertNoteToActivity with ValidationError
      const emptyNote = await createNote(deps, USER_A, { content: "   " });
      await expect(
        convertNoteToActivity(deps, USER_A, emptyNote.id),
      ).rejects.toBeInstanceOf(ValidationError);

      // Restoring non-deleted entity throws INVALID_LIFECYCLE_TRANSITION
      await expect(restoreLifeArea(deps, USER_A, la.id)).rejects.toBeInstanceOf(
        InvariantViolationError,
      );
    });
  });
});
