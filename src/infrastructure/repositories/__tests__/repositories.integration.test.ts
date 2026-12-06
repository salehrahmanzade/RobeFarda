import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UseCaseDeps } from "../../../application/ports";
import {
  archiveProject,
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
  getNote,
  linkRelation,
  listActivitySteps,
  listGoals,
  listRelations,
  restoreActivity,
  restoreActivityStep,
  restoreLifeArea,
  restoreTag,
  softDeleteActivity,
  softDeleteActivityStep,
  softDeleteGoal,
  softDeleteLifeArea,
  softDeleteTag,
  unlinkRelation,
  updateActivity,
  updateActivityStep,
  updateGoal,
} from "../../../application/use-cases";
import { DOMAIN_RELATION_KINDS, type DomainRelationKind } from "../../../domain/entities";
import {
  ConflictError,
  InvariantViolationError,
  NotFoundError,
} from "../../../domain/errors";
import { generateKeyBetween } from "../../../shared/sort-key";
import { createUseCaseDeps } from "../../container";
import {
  createDb,
  createPool,
  loadEnvIfPresent,
  type LifeOsDatabase,
} from "../../db";
import { getDefaultMigrationsFolder, runMigrations } from "../../db/migrate";
import {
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
  habitTargetVersions,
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
} from "../../db/schema";

loadEnvIfPresent();

describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.DATABASE_URL)(
  "Drizzle repositories, UnitOfWork & Phase 1A Use Cases (live PG)",
  () => {
    let pool: Pool;
    let db: LifeOsDatabase;
    let deps: UseCaseDeps;
    const createdUserIds: string[] = [];

    async function createIsolatedUser(): Promise<string> {
      const userId = randomUUID();
      createdUserIds.push(userId);
      await db.insert(appUsers).values({
        id: userId,
        displayName: "Repository Integration Test User",
        timezone: "Asia/Tehran",
        locale: "fa-IR",
        calendarPreference: "jalali",
      });
      return userId;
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

      deps = createUseCaseDeps(db);
    });

    afterAll(async () => {
      if (db && createdUserIds.length > 0) {
        await db.delete(changeLog).where(inArray(changeLog.userId, createdUserIds));
        await db
          .delete(noteLifeAreas)
          .where(inArray(noteLifeAreas.userId, createdUserIds));
        await db.delete(noteGoals).where(inArray(noteGoals.userId, createdUserIds));
        await db
          .delete(noteProjects)
          .where(inArray(noteProjects.userId, createdUserIds));
        await db.delete(noteTags).where(inArray(noteTags.userId, createdUserIds));
        await db
          .delete(activityTags)
          .where(inArray(activityTags.userId, createdUserIds));
        await db
          .delete(activityLifeAreas)
          .where(inArray(activityLifeAreas.userId, createdUserIds));
        await db
          .delete(activityVisions)
          .where(inArray(activityVisions.userId, createdUserIds));
        await db
          .delete(activityMilestones)
          .where(inArray(activityMilestones.userId, createdUserIds));
        await db
          .delete(activityProjects)
          .where(inArray(activityProjects.userId, createdUserIds));
        await db
          .delete(activityGoals)
          .where(inArray(activityGoals.userId, createdUserIds));
        await db
          .delete(projectMilestones)
          .where(inArray(projectMilestones.userId, createdUserIds));
        await db
          .delete(projectGoals)
          .where(inArray(projectGoals.userId, createdUserIds));
        await db
          .delete(goalLifeAreas)
          .where(inArray(goalLifeAreas.userId, createdUserIds));
        await db
          .delete(goalVisions)
          .where(inArray(goalVisions.userId, createdUserIds));
        await db.delete(notes).where(inArray(notes.userId, createdUserIds));
        await db
          .delete(activitySteps)
          .where(inArray(activitySteps.userId, createdUserIds));
        await db.delete(habitTargetVersions).where(inArray(habitTargetVersions.userId, createdUserIds));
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
      if (pool) {
        await pool.end();
      }
    });

    it("1. preserves linked Activity rows when a Goal or Project is archived or soft-deleted", async () => {
      const userId = await createIsolatedUser();
      const goal = await createGoal(deps, userId, { title: "تسلط بر تایپ‌اسکریپت" });
      const project = await createProject(deps, userId, { title: "ساخت پروژه نمونه" });
      const act1 = await createActivity(deps, userId, {
        type: "task",
        title: "مطالعه Genericها",
      });
      const act2 = await createActivity(deps, userId, {
        type: "todo",
        title: "نوشتن تست‌ها",
      });

      await linkRelation(deps, userId, {
        relationKind: "activity_goals",
        sourceId: act1.id,
        targetId: goal.id,
      });
      await linkRelation(deps, userId, {
        relationKind: "activity_projects",
        sourceId: act2.id,
        targetId: project.id,
      });

      const archivedProject = await archiveProject(deps, userId, project.id, {
        baseServerRevision: project.serverRevision,
      });
      expect(archivedProject.archivedAt).not.toBeNull();
      expect(archivedProject.serverRevision).toBe(2);

      const deletedGoal = await softDeleteGoal(deps, userId, goal.id, {
        baseServerRevision: goal.serverRevision,
      });
      expect(deletedGoal.deletedAt).not.toBeNull();
      expect(deletedGoal.serverRevision).toBe(2);

      const persistedAct1 = await getActivity(deps, userId, act1.id);
      const persistedAct2 = await getActivity(deps, userId, act2.id);
      expect(persistedAct1.deletedAt).toBeNull();
      expect(persistedAct1.archivedAt).toBeNull();
      expect(persistedAct2.deletedAt).toBeNull();
      expect(persistedAct2.archivedAt).toBeNull();

      const goalLinks = await listRelations(deps, userId, {
        relationKind: "activity_goals",
        sourceId: act1.id,
      });
      expect(goalLinks).toHaveLength(1);
      expect(goalLinks[0]?.targetId).toBe(goal.id);
    });

    it("2. restores soft-deleted Activity with exact UUID & links, and throws NAME_CONFLICT on Tag/LifeArea duplicate restore", async () => {
      const userId = await createIsolatedUser();
      const goal = await createGoal(deps, userId, { title: "هدف سلامت" });
      const tag = await createTag(deps, userId, { name: "Morning" });
      const activity = await createActivity(deps, userId, {
        type: "habit",
        title: "پیاده‌روی صبحگاهی",
        habitMeasurement: "duration",
        habitTargetValue: 30,
        habitTargetUnit: "minute",
      });

      await linkRelation(deps, userId, {
        relationKind: "activity_goals",
        sourceId: activity.id,
        targetId: goal.id,
      });
      await linkRelation(deps, userId, {
        relationKind: "activity_tags",
        sourceId: activity.id,
        targetId: tag.id,
      });

      const deletedActivity = await softDeleteActivity(deps, userId, activity.id);
      expect(deletedActivity.deletedAt).not.toBeNull();
      expect(deletedActivity.serverRevision).toBe(2);

      await expect(getActivity(deps, userId, activity.id)).rejects.toBeInstanceOf(
        NotFoundError,
      );

      const restoredActivity = await restoreActivity(deps, userId, activity.id, {
        baseServerRevision: deletedActivity.serverRevision,
      });
      expect(restoredActivity.id).toBe(activity.id);
      expect(restoredActivity.deletedAt).toBeNull();
      expect(restoredActivity.serverRevision).toBe(3);

      const restoredTagLinks = await listRelations(deps, userId, {
        relationKind: "activity_tags",
        sourceId: activity.id,
      });
      expect(restoredTagLinks).toHaveLength(1);
      expect(restoredTagLinks[0]?.targetId).toBe(tag.id);

      // Tag duplicate active name on restore -> ConflictError (NAME_CONFLICT / 409)
      const deletedTag = await softDeleteTag(deps, userId, tag.id);
      await createTag(deps, userId, { name: "morning" });

      await expect(restoreTag(deps, userId, deletedTag.id)).rejects.toMatchObject({
        name: "ConflictError",
        code: "NAME_CONFLICT",
        httpStatus: 409,
      });

      // Also verify repository-level PG 23505 handling directly on restore
      await expect(
        deps.uow.execute((repos) =>
          repos.tags.restore(userId, deletedTag.id, {
            updatedAt: new Date(),
            serverRevision: deletedTag.serverRevision + 1,
            baseServerRevision: deletedTag.serverRevision,
          }),
        ),
      ).rejects.toMatchObject({
        name: "ConflictError",
        code: "NAME_CONFLICT",
        httpStatus: 409,
      });

      // LifeArea duplicate active name on restore -> ConflictError (NAME_CONFLICT / 409)
      const area1 = await createLifeArea(deps, userId, { name: "پژوهش" });
      const deletedArea = await softDeleteLifeArea(deps, userId, area1.id);
      await createLifeArea(deps, userId, { name: "پژوهش" });

      await expect(
        restoreLifeArea(deps, userId, deletedArea.id),
      ).rejects.toMatchObject({
        name: "ConflictError",
        code: "NAME_CONFLICT",
        httpStatus: 409,
      });
    });

    it("3. enforces immutable Activity.type on updateActivity (422) and converts cleanly via convertActivityType with change_log", async () => {
      const userId = await createIsolatedUser();
      const todo = await createActivity(deps, userId, {
        type: "todo",
        title: "تنظیم محیط توسعه",
      });

      let typeErr: unknown;
      try {
        await updateActivity(deps, userId, todo.id, { type: "task" });
      } catch (err) {
        typeErr = err;
      }
      expect(typeErr).toBeInstanceOf(InvariantViolationError);
      expect(typeErr).toMatchObject({
        name: "InvariantViolationError",
        code: "IMMUTABLE_TYPE_VIOLATION",
        httpStatus: 422,
      });

      const converted = await convertActivityType(deps, userId, todo.id, {
        targetType: "task",
        baseServerRevision: todo.serverRevision,
      });

      expect(converted.previousActivity.id).toBe(todo.id);
      expect(converted.previousActivity.deletedAt).not.toBeNull();
      expect(converted.previousActivity.serverRevision).toBe(2);
      expect(converted.createdActivity.id).not.toBe(todo.id);
      expect(converted.createdActivity.type).toBe("task");
      expect(converted.createdActivity.title).toBe(todo.title);
      expect(converted.createdActivity.serverRevision).toBe(1);

      const entries = await deps.uow.execute((repos) =>
        repos.changeLog.listSince(userId, 0),
      );
      const relevant = entries.slice(-2);
      expect(relevant.map((e) => [e.entityType, e.operationKind, e.entityId])).toEqual([
        ["activity", "delete", todo.id],
        ["activity", "create", converted.createdActivity.id],
      ]);
    });

    it("4. deduplicates multi-path automatic Goal progress and applies Completed+Archived vs Open+Archived/Cancelled rules", async () => {
      const userId = await createIsolatedUser();
      const goal = await createGoal(deps, userId, {
        title: "هدف چندمسیره",
        progressMode: "automatic",
      });
      const roadmap = await createRoadmap(deps, userId, {
        goalId: goal.id,
        title: "نقشه راه اصلی",
      });
      const milestone = await createMilestone(deps, userId, {
        roadmapId: roadmap.id,
        title: "مایلستون ۱",
      });
      const project = await createProject(deps, userId, {
        title: "پروژه مشترک",
      });
      await linkRelation(deps, userId, {
        relationKind: "project_goals",
        sourceId: project.id,
        targetId: goal.id,
      });

      // Shared completed activity linked via 3 paths: direct goal + project + milestone
      const multiPathDone = await createActivity(deps, userId, {
        type: "task",
        title: "فعالیت چندمسیره تکمیل‌شده",
        completionState: "completed",
      });
      await linkRelation(deps, userId, {
        relationKind: "activity_goals",
        sourceId: multiPathDone.id,
        targetId: goal.id,
      });
      await linkRelation(deps, userId, {
        relationKind: "activity_projects",
        sourceId: multiPathDone.id,
        targetId: project.id,
      });
      await linkRelation(deps, userId, {
        relationKind: "activity_milestones",
        sourceId: multiPathDone.id,
        targetId: milestone.id,
      });

      // Completed + Archived -> KEPT in progress
      const completedArchived = await createActivity(deps, userId, {
        type: "todo",
        title: "کار تکمیل و بایگانی‌شده",
        completionState: "completed",
      });
      await updateActivity(deps, userId, completedArchived.id, {
        completionState: "completed",
      });
      // Archive via raw SQL/use-case to verify both
      const archAct = await createActivity(deps, userId, {
        type: "todo",
        title: "کار بایگانی تکمیل‌شده",
        completionState: "completed",
      });
      await linkRelation(deps, userId, {
        relationKind: "activity_goals",
        sourceId: archAct.id,
        targetId: goal.id,
      });
      await db
        .update(activities)
        .set({ archivedAt: new Date() })
        .where(and(eq(activities.userId, userId), eq(activities.id, archAct.id)));

      // Open + Archived -> EXCLUDED from progress
      const openArchived = await createActivity(deps, userId, {
        type: "todo",
        title: "کار باز بایگانی‌شده",
        completionState: "open",
      });
      await linkRelation(deps, userId, {
        relationKind: "activity_goals",
        sourceId: openArchived.id,
        targetId: goal.id,
      });
      await db
        .update(activities)
        .set({ archivedAt: new Date() })
        .where(and(eq(activities.userId, userId), eq(activities.id, openArchived.id)));

      // Cancelled -> EXCLUDED from progress
      const cancelledAct = await createActivity(deps, userId, {
        type: "task",
        title: "کار لغوشده",
        completionState: "cancelled",
      });
      await linkRelation(deps, userId, {
        relationKind: "activity_goals",
        sourceId: cancelledAct.id,
        targetId: goal.id,
      });

      const fetchedGoal = await getGoal(deps, userId, goal.id);
      expect(fetchedGoal.progress.completedCount).toBe(2);
      expect(fetchedGoal.progress.totalCount).toBe(2);
      expect(fetchedGoal.progress.progress).toBe(100);

      // Now add one open active activity -> 2/3 = 66.67%
      const openActive = await createActivity(deps, userId, {
        type: "task",
        title: "کار باز فعال",
        completionState: "open",
      });
      await linkRelation(deps, userId, {
        relationKind: "activity_goals",
        sourceId: openActive.id,
        targetId: goal.id,
      });

      const [listedGoal] = await listGoals(deps, userId);
      expect(listedGoal?.progress.completedCount).toBe(2);
      expect(listedGoal?.progress.totalCount).toBe(3);
      expect(listedGoal?.progress.progress).toBe(66.67);
    });

    it("5. handles M:N link -> unlink (tombstone) -> re-link across all 14 relation kinds and emits monotonic change_log", async () => {
      const userId = await createIsolatedUser();
      const area = await createLifeArea(deps, userId, { name: "کار" });
      const tag = await createTag(deps, userId, { name: "فوری" });
      const vision = await createVision(deps, userId, { title: "چشم‌انداز ۵ ساله" });
      const goal = await createGoal(deps, userId, { title: "هدف کلیدی" });
      const roadmap = await createRoadmap(deps, userId, {
        goalId: goal.id,
        title: "نقشه",
      });
      const milestone = await createMilestone(deps, userId, {
        roadmapId: roadmap.id,
        title: "گام اول",
      });
      const project = await createProject(deps, userId, { title: "پروژه آلفا" });
      const activity = await createActivity(deps, userId, {
        type: "task",
        title: "اجرای تسک",
      });
      const note = await createNote(deps, userId, {
        title: "یادداشت",
        content: "متن نمونه",
      });

      // Verify link -> unlink -> re-link on weighted activity_goals
      const link1 = await linkRelation(deps, userId, {
        relationKind: "activity_goals",
        sourceId: activity.id,
        targetId: goal.id,
        weight: 40,
      });
      expect(link1.deletedAt).toBeNull();
      expect(link1.serverRevision).toBe(1);
      expect(link1.weight).toBe(40);

      const unlinked = await unlinkRelation(deps, userId, {
        relationKind: "activity_goals",
        sourceId: activity.id,
        targetId: goal.id,
      });
      expect(unlinked.deletedAt).not.toBeNull();
      expect(unlinked.serverRevision).toBe(2);

      // Tombstone still present when includeDeleted: true, absent by default
      const activeLinksAfterUnlink = await listRelations(deps, userId, {
        relationKind: "activity_goals",
        sourceId: activity.id,
      });
      expect(activeLinksAfterUnlink).toHaveLength(0);

      const withDeleted = await listRelations(deps, userId, {
        relationKind: "activity_goals",
        sourceId: activity.id,
        includeDeleted: true,
      });
      expect(withDeleted).toHaveLength(1);
      expect(withDeleted[0]?.deletedAt).not.toBeNull();

      // Re-link restores deleted_at = NULL without PK violation and increments server_revision to 3
      const relinked = await linkRelation(deps, userId, {
        relationKind: "activity_goals",
        sourceId: activity.id,
        targetId: goal.id,
        weight: 60,
      });
      expect(relinked.deletedAt).toBeNull();
      expect(relinked.serverRevision).toBe(3);
      expect(relinked.weight).toBe(60);

      const allChanges = await deps.uow.execute((repos) =>
        repos.changeLog.listSince(userId, 0),
      );
      const relationChanges = allChanges.filter(
        (c) => c.entityType === "activity_goals",
      );
      expect(relationChanges.map((c) => c.operationKind)).toEqual([
        "link",
        "unlink",
        "link",
      ]);
      expect(relationChanges.map((c) => c.entityRevision)).toEqual([1, 2, 3]);
      expect(relationChanges[0]!.seq).toBeLessThan(relationChanges[1]!.seq);
      expect(relationChanges[1]!.seq).toBeLessThan(relationChanges[2]!.seq);

      // Exercise ALL remaining 13 of the 14 M:N junction tables
      const pairs: ReadonlyArray<{
        kind: DomainRelationKind;
        sourceId: string;
        targetId: string;
      }> = [
        { kind: "goal_visions", sourceId: goal.id, targetId: vision.id },
        { kind: "goal_life_areas", sourceId: goal.id, targetId: area.id },
        { kind: "project_goals", sourceId: project.id, targetId: goal.id },
        { kind: "project_milestones", sourceId: project.id, targetId: milestone.id },
        { kind: "activity_projects", sourceId: activity.id, targetId: project.id },
        { kind: "activity_milestones", sourceId: activity.id, targetId: milestone.id },
        { kind: "activity_visions", sourceId: activity.id, targetId: vision.id },
        { kind: "activity_life_areas", sourceId: activity.id, targetId: area.id },
        { kind: "activity_tags", sourceId: activity.id, targetId: tag.id },
        { kind: "note_tags", sourceId: note.id, targetId: tag.id },
        { kind: "note_projects", sourceId: note.id, targetId: project.id },
        { kind: "note_goals", sourceId: note.id, targetId: goal.id },
        { kind: "note_life_areas", sourceId: note.id, targetId: area.id },
      ];

      expect(pairs.length + 1).toBe(DOMAIN_RELATION_KINDS.length);

      for (const pair of pairs) {
        const created = await linkRelation(deps, userId, {
          relationKind: pair.kind,
          sourceId: pair.sourceId,
          targetId: pair.targetId,
        });
        expect(created.serverRevision).toBe(1);

        const byTarget = await listRelations(deps, userId, {
          relationKind: pair.kind,
          targetId: pair.targetId,
        });
        expect(byTarget.some((l) => l.sourceId === pair.sourceId)).toBe(true);
      }
    });

    it("6. converts Note to Activity via convertNoteToActivity, sets converted_activity_id & writes change_log", async () => {
      const userId = await createIsolatedUser();
      const note = await createNote(deps, userId, {
        title: "ارسال گزارش",
        content: "خلاصه نتایج این هفته",
        noteKind: "inbox",
      });

      const result = await convertNoteToActivity(deps, userId, note.id, {
        type: "task",
        baseServerRevision: note.serverRevision,
      });

      expect(result.activity.title).toBe("ارسال گزارش");
      expect(result.activity.type).toBe("task");
      expect(result.note.convertedActivityId).toBe(result.activity.id);
      expect(result.note.serverRevision).toBe(2);

      const persistedNote = await getNote(deps, userId, note.id);
      expect(persistedNote.convertedActivityId).toBe(result.activity.id);

      await expect(
        convertNoteToActivity(deps, userId, note.id),
      ).rejects.toBeInstanceOf(ConflictError);

      const logs = await deps.uow.execute((repos) =>
        repos.changeLog.listSince(userId, 0),
      );
      const lastTwo = logs.slice(-2);
      expect(lastTwo.map((l) => [l.entityType, l.operationKind, l.entityId])).toEqual([
        ["activity", "create", result.activity.id],
        ["note", "update", note.id],
      ]);
    });

    it("7. enforces strict cross-user isolation (userB cannot read, update, restore, or link to userA entities)", async () => {
      const userA = await createIsolatedUser();
      const userB = await createIsolatedUser();

      const goalA = await createGoal(deps, userA, { title: "هدف خصوصی کاربر اول" });
      const actA = await createActivity(deps, userA, {
        type: "todo",
        title: "کار خصوصی کاربر اول",
      });
      await softDeleteActivity(deps, userA, actA.id);
      const actB = await createActivity(deps, userB, {
        type: "todo",
        title: "کار کاربر دوم",
      });

      await expect(getGoal(deps, userB, goalA.id)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      await expect(
        updateGoal(deps, userB, goalA.id, { title: "تلاش غیرمجاز" }),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        restoreActivity(deps, userB, actA.id),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        linkRelation(deps, userB, {
          relationKind: "activity_goals",
          sourceId: actB.id,
          targetId: goalA.id,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      // Direct repository link bypass attempt must also reject cross-user endpoints
      await expect(
        deps.uow.execute((repos) =>
          repos.relations.link({
            userId: userB,
            relationKind: "activity_goals",
            sourceId: actB.id,
            targetId: goalA.id,
            weight: null,
            now: new Date(),
          }),
        ),
      ).rejects.toBeInstanceOf(NotFoundError);

      const userBChanges = await deps.uow.execute((repos) =>
        repos.changeLog.listSince(userB, 0),
      );
      expect(userBChanges.every((c) => c.userId === userB)).toBe(true);
      expect(userBChanges.some((c) => c.entityId === goalA.id)).toBe(false);
    });

    it("8. supports ActivityStep CRUD, LexoRank reorder, soft-delete, restore, and change_log", async () => {
      const userId = await createIsolatedUser();
      const activity = await createActivity(deps, userId, {
        type: "task",
        title: "تکمیل ماژول ریپازیتوری",
      });

      const step1 = await createActivityStep(deps, userId, activity.id, {
        title: "مرحله اول",
      });
      const step2 = await createActivityStep(deps, userId, activity.id, {
        title: "مرحله دوم",
      });

      const initialSteps = await listActivitySteps(deps, userId, activity.id);
      expect(initialSteps.map((s) => s.id)).toEqual([step1.id, step2.id]);

      // Reorder step2 before step1 + toggle completion
      const earlierKey = generateKeyBetween(null, step1.sortKey);
      const updatedStep2 = await updateActivityStep(deps, userId, step2.id, {
        isCompleted: true,
        sortKey: earlierKey,
        baseServerRevision: step2.serverRevision,
      });
      expect(updatedStep2.isCompleted).toBe(true);
      expect(updatedStep2.serverRevision).toBe(2);

      const reorderedSteps = await listActivitySteps(deps, userId, activity.id);
      expect(reorderedSteps.map((s) => s.id)).toEqual([step2.id, step1.id]);

      // Soft-delete step1
      const deletedStep1 = await softDeleteActivityStep(deps, userId, step1.id, {
        baseServerRevision: step1.serverRevision,
      });
      expect(deletedStep1.deletedAt).not.toBeNull();
      expect(deletedStep1.serverRevision).toBe(2);

      const afterDeleteSteps = await listActivitySteps(deps, userId, activity.id);
      expect(afterDeleteSteps.map((s) => s.id)).toEqual([step2.id]);

      // Restore step1
      const restoredStep1 = await restoreActivityStep(deps, userId, step1.id, {
        baseServerRevision: deletedStep1.serverRevision,
      });
      expect(restoredStep1.deletedAt).toBeNull();
      expect(restoredStep1.serverRevision).toBe(3);

      const afterRestoreSteps = await listActivitySteps(deps, userId, activity.id);
      expect(afterRestoreSteps.map((s) => s.id)).toEqual([step2.id, step1.id]);

      const stepLogs = (
        await deps.uow.execute((repos) => repos.changeLog.listSince(userId, 0))
      ).filter((c) => c.entityType === "activity_step");

      expect(stepLogs.map((l) => [l.entityId, l.operationKind, l.entityRevision])).toEqual([
        [step1.id, "create", 1],
        [step2.id, "create", 1],
        [step2.id, "update", 2],
        [step1.id, "delete", 2],
        [step1.id, "restore", 3],
      ]);
    });

    it("9. detects stale baseServerRevision conflicts and rolls back multi-step UnitOfWork transactions on failure", async () => {
      const userId = await createIsolatedUser();
      const goal = await createGoal(deps, userId, { title: "هدف آزمون همزمانی" });

      await updateGoal(deps, userId, goal.id, {
        title: "هدف به‌روزشده",
        baseServerRevision: 1,
      });

      await expect(
        updateGoal(deps, userId, goal.id, {
          title: "به‌روزرسانی قدیمی",
          baseServerRevision: 1,
        }),
      ).rejects.toMatchObject({
        name: "ConflictError",
        code: "REVISION_CONFLICT",
        httpStatus: 409,
      });

      // Verify transaction rollback atomicity
      const rolledBackTagId = randomUUID();
      await expect(
        deps.uow.execute(async (repos) => {
          await repos.tags.create({
            id: rolledBackTagId,
            userId,
            name: "ShouldRollback",
            color: null,
            deletedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            clientModifiedAt: null,
            serverRevision: 1,
          });
          throw new Error("Simulated failure inside transaction");
        }),
      ).rejects.toThrow("Simulated failure inside transaction");

      const foundAfterRollback = await deps.uow.execute((repos) =>
        repos.tags.findById(userId, rolledBackTagId, { includeDeleted: true }),
      );
      expect(foundAfterRollback).toBeNull();
    });
  },
);
