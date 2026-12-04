import { and, asc, eq, sql } from "drizzle-orm";
import type {
  GoalRepository,
  MilestoneRepository,
  ProjectRepository,
  RoadmapRepository,
} from "../../application/ports";
import { goals, milestones, projects, roadmaps } from "../db/schema";
import {
  mapGoalRow,
  mapMilestoneRow,
  mapProjectRow,
  mapRoadmapRow,
  toNullableNumericString,
} from "./mappers";
import {
  type DbExecutor,
  buildFindByIdCondition,
  buildListConditions,
  buildRevisionMutationWhere,
  executeCheckedInsert,
  executeCheckedRevisionMutation,
  sortKeyAsc,
} from "./repository-helpers";

const GOAL_COLS = {
  userId: goals.userId,
  id: goals.id,
  deletedAt: goals.deletedAt,
  serverRevision: goals.serverRevision,
};

const ROADMAP_COLS = {
  userId: roadmaps.userId,
  id: roadmaps.id,
  deletedAt: roadmaps.deletedAt,
  serverRevision: roadmaps.serverRevision,
};

const MILESTONE_COLS = {
  userId: milestones.userId,
  id: milestones.id,
  deletedAt: milestones.deletedAt,
  serverRevision: milestones.serverRevision,
};

const PROJECT_COLS = {
  userId: projects.userId,
  id: projects.id,
  deletedAt: projects.deletedAt,
  serverRevision: projects.serverRevision,
};

export function createDrizzleGoalRepository(executor: DbExecutor): GoalRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(goals)
        .where(
          buildFindByIdCondition(goals.userId, goals.id, goals.deletedAt, userId, id, options),
        )
        .limit(1);
      return row ? mapGoalRow(row) : null;
    },

    async list(userId, query) {
      const conditions = buildListConditions(
        goals.userId,
        goals.deletedAt,
        goals.archivedAt,
        goals.sortKey,
        goals.id,
        userId,
        query,
      );
      if (query?.status !== undefined) {
        conditions.push(eq(goals.status, query.status));
      }
      const baseQuery = executor
        .select()
        .from(goals)
        .where(and(...conditions))
        .orderBy(sortKeyAsc(goals.sortKey), asc(goals.id));
      const rows =
        query?.limit !== undefined ? await baseQuery.limit(query.limit) : await baseQuery;
      return rows.map(mapGoalRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "goal",
        id: entity.id,
        runInsert: () =>
          executor
            .insert(goals)
            .values({
              id: entity.id,
              userId: entity.userId,
              title: entity.title,
              description: entity.description,
              why: entity.why,
              imageAttachmentId: entity.imageAttachmentId,
              startAt: entity.startAt,
              targetAt: entity.targetAt,
              progressMode: entity.progressMode,
              manualProgress: toNullableNumericString(entity.manualProgress),
              status: entity.status,
              sortKey: entity.sortKey,
              archivedAt: entity.archivedAt,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapGoalRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: goals,
        cols: GOAL_COLS,
        entityType: "goal",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        runUpdate: () =>
          executor
            .update(goals)
            .set({
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.description !== undefined ? { description: patch.description } : {}),
              ...(patch.why !== undefined ? { why: patch.why } : {}),
              ...(patch.imageAttachmentId !== undefined
                ? { imageAttachmentId: patch.imageAttachmentId }
                : {}),
              ...(patch.startAt !== undefined ? { startAt: patch.startAt } : {}),
              ...(patch.targetAt !== undefined ? { targetAt: patch.targetAt } : {}),
              ...(patch.progressMode !== undefined ? { progressMode: patch.progressMode } : {}),
              ...(patch.manualProgress !== undefined
                ? { manualProgress: toNullableNumericString(patch.manualProgress) }
                : {}),
              ...(patch.status !== undefined ? { status: patch.status } : {}),
              ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${goals.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: GOAL_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapGoalRow(row);
    },

    async archive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: goals,
        cols: GOAL_COLS,
        entityType: "goal",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(goals)
            .set({
              archivedAt: params.archivedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${goals.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: GOAL_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapGoalRow(row);
    },

    async unarchive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: goals,
        cols: GOAL_COLS,
        entityType: "goal",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(goals)
            .set({
              archivedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${goals.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: GOAL_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapGoalRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: goals,
        cols: GOAL_COLS,
        entityType: "goal",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(goals)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${goals.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: GOAL_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapGoalRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: goals,
        cols: GOAL_COLS,
        entityType: "goal",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(goals)
            .set({
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${goals.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: GOAL_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapGoalRow(row);
    },
  };
}

export function createDrizzleRoadmapRepository(executor: DbExecutor): RoadmapRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(roadmaps)
        .where(
          buildFindByIdCondition(
            roadmaps.userId,
            roadmaps.id,
            roadmaps.deletedAt,
            userId,
            id,
            options,
          ),
        )
        .limit(1);
      return row ? mapRoadmapRow(row) : null;
    },

    async list(userId, query) {
      const conditions = buildListConditions(
        roadmaps.userId,
        roadmaps.deletedAt,
        roadmaps.archivedAt,
        roadmaps.sortKey,
        roadmaps.id,
        userId,
        query,
      );
      if (query?.goalId !== undefined) {
        conditions.push(eq(roadmaps.goalId, query.goalId));
      }
      if (query?.status !== undefined) {
        conditions.push(eq(roadmaps.status, query.status));
      }
      const baseQuery = executor
        .select()
        .from(roadmaps)
        .where(and(...conditions))
        .orderBy(sortKeyAsc(roadmaps.sortKey), asc(roadmaps.id));
      const rows =
        query?.limit !== undefined ? await baseQuery.limit(query.limit) : await baseQuery;
      return rows.map(mapRoadmapRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "roadmap",
        id: entity.id,
        runInsert: () =>
          executor
            .insert(roadmaps)
            .values({
              id: entity.id,
              userId: entity.userId,
              goalId: entity.goalId,
              title: entity.title,
              description: entity.description,
              sortKey: entity.sortKey,
              weight: toNullableNumericString(entity.weight),
              progressMode: entity.progressMode,
              manualProgress: toNullableNumericString(entity.manualProgress),
              status: entity.status,
              startAt: entity.startAt,
              targetAt: entity.targetAt,
              archivedAt: entity.archivedAt,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapRoadmapRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: roadmaps,
        cols: ROADMAP_COLS,
        entityType: "roadmap",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        runUpdate: () =>
          executor
            .update(roadmaps)
            .set({
              ...(patch.goalId !== undefined ? { goalId: patch.goalId } : {}),
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.description !== undefined ? { description: patch.description } : {}),
              ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
              ...(patch.weight !== undefined
                ? { weight: toNullableNumericString(patch.weight) }
                : {}),
              ...(patch.progressMode !== undefined ? { progressMode: patch.progressMode } : {}),
              ...(patch.manualProgress !== undefined
                ? { manualProgress: toNullableNumericString(patch.manualProgress) }
                : {}),
              ...(patch.status !== undefined ? { status: patch.status } : {}),
              ...(patch.startAt !== undefined ? { startAt: patch.startAt } : {}),
              ...(patch.targetAt !== undefined ? { targetAt: patch.targetAt } : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${roadmaps.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ROADMAP_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapRoadmapRow(row);
    },

    async archive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: roadmaps,
        cols: ROADMAP_COLS,
        entityType: "roadmap",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(roadmaps)
            .set({
              archivedAt: params.archivedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${roadmaps.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ROADMAP_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapRoadmapRow(row);
    },

    async unarchive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: roadmaps,
        cols: ROADMAP_COLS,
        entityType: "roadmap",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(roadmaps)
            .set({
              archivedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${roadmaps.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ROADMAP_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapRoadmapRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: roadmaps,
        cols: ROADMAP_COLS,
        entityType: "roadmap",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(roadmaps)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${roadmaps.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ROADMAP_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapRoadmapRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: roadmaps,
        cols: ROADMAP_COLS,
        entityType: "roadmap",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(roadmaps)
            .set({
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${roadmaps.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ROADMAP_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapRoadmapRow(row);
    },
  };
}

export function createDrizzleMilestoneRepository(executor: DbExecutor): MilestoneRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(milestones)
        .where(
          buildFindByIdCondition(
            milestones.userId,
            milestones.id,
            milestones.deletedAt,
            userId,
            id,
            options,
          ),
        )
        .limit(1);
      return row ? mapMilestoneRow(row) : null;
    },

    async list(userId, query) {
      const conditions = buildListConditions(
        milestones.userId,
        milestones.deletedAt,
        milestones.archivedAt,
        milestones.sortKey,
        milestones.id,
        userId,
        query,
      );
      if (query?.roadmapId !== undefined) {
        conditions.push(eq(milestones.roadmapId, query.roadmapId));
      }
      if (query?.status !== undefined) {
        conditions.push(eq(milestones.status, query.status));
      }
      const baseQuery = executor
        .select()
        .from(milestones)
        .where(and(...conditions))
        .orderBy(sortKeyAsc(milestones.sortKey), asc(milestones.id));
      const rows =
        query?.limit !== undefined ? await baseQuery.limit(query.limit) : await baseQuery;
      return rows.map(mapMilestoneRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "milestone",
        id: entity.id,
        runInsert: () =>
          executor
            .insert(milestones)
            .values({
              id: entity.id,
              userId: entity.userId,
              roadmapId: entity.roadmapId,
              title: entity.title,
              description: entity.description,
              sortKey: entity.sortKey,
              weight: toNullableNumericString(entity.weight),
              completionMode: entity.completionMode,
              manualProgress: toNullableNumericString(entity.manualProgress),
              manualWeight: toNullableNumericString(entity.manualWeight),
              status: entity.status,
              targetAt: entity.targetAt,
              archivedAt: entity.archivedAt,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapMilestoneRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: milestones,
        cols: MILESTONE_COLS,
        entityType: "milestone",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        runUpdate: () =>
          executor
            .update(milestones)
            .set({
              ...(patch.roadmapId !== undefined ? { roadmapId: patch.roadmapId } : {}),
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.description !== undefined ? { description: patch.description } : {}),
              ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
              ...(patch.weight !== undefined
                ? { weight: toNullableNumericString(patch.weight) }
                : {}),
              ...(patch.completionMode !== undefined
                ? { completionMode: patch.completionMode }
                : {}),
              ...(patch.manualProgress !== undefined
                ? { manualProgress: toNullableNumericString(patch.manualProgress) }
                : {}),
              ...(patch.manualWeight !== undefined
                ? { manualWeight: toNullableNumericString(patch.manualWeight) }
                : {}),
              ...(patch.status !== undefined ? { status: patch.status } : {}),
              ...(patch.targetAt !== undefined ? { targetAt: patch.targetAt } : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${milestones.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: MILESTONE_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapMilestoneRow(row);
    },

    async archive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: milestones,
        cols: MILESTONE_COLS,
        entityType: "milestone",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(milestones)
            .set({
              archivedAt: params.archivedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${milestones.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: MILESTONE_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapMilestoneRow(row);
    },

    async unarchive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: milestones,
        cols: MILESTONE_COLS,
        entityType: "milestone",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(milestones)
            .set({
              archivedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${milestones.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: MILESTONE_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapMilestoneRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: milestones,
        cols: MILESTONE_COLS,
        entityType: "milestone",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(milestones)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${milestones.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: MILESTONE_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapMilestoneRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: milestones,
        cols: MILESTONE_COLS,
        entityType: "milestone",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(milestones)
            .set({
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${milestones.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: MILESTONE_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapMilestoneRow(row);
    },
  };
}

export function createDrizzleProjectRepository(executor: DbExecutor): ProjectRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(projects)
        .where(
          buildFindByIdCondition(
            projects.userId,
            projects.id,
            projects.deletedAt,
            userId,
            id,
            options,
          ),
        )
        .limit(1);
      return row ? mapProjectRow(row) : null;
    },

    async list(userId, query) {
      const conditions = buildListConditions(
        projects.userId,
        projects.deletedAt,
        projects.archivedAt,
        projects.sortKey,
        projects.id,
        userId,
        query,
      );
      if (query?.status !== undefined) {
        conditions.push(eq(projects.status, query.status));
      }
      const baseQuery = executor
        .select()
        .from(projects)
        .where(and(...conditions))
        .orderBy(sortKeyAsc(projects.sortKey), asc(projects.id));
      const rows =
        query?.limit !== undefined ? await baseQuery.limit(query.limit) : await baseQuery;
      return rows.map(mapProjectRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "project",
        id: entity.id,
        runInsert: () =>
          executor
            .insert(projects)
            .values({
              id: entity.id,
              userId: entity.userId,
              title: entity.title,
              description: entity.description,
              startAt: entity.startAt,
              targetAt: entity.targetAt,
              progressMode: entity.progressMode,
              manualProgress: toNullableNumericString(entity.manualProgress),
              status: entity.status,
              sortKey: entity.sortKey,
              archivedAt: entity.archivedAt,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapProjectRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: projects,
        cols: PROJECT_COLS,
        entityType: "project",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        runUpdate: () =>
          executor
            .update(projects)
            .set({
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.description !== undefined ? { description: patch.description } : {}),
              ...(patch.startAt !== undefined ? { startAt: patch.startAt } : {}),
              ...(patch.targetAt !== undefined ? { targetAt: patch.targetAt } : {}),
              ...(patch.progressMode !== undefined ? { progressMode: patch.progressMode } : {}),
              ...(patch.manualProgress !== undefined
                ? { manualProgress: toNullableNumericString(patch.manualProgress) }
                : {}),
              ...(patch.status !== undefined ? { status: patch.status } : {}),
              ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${projects.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: PROJECT_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapProjectRow(row);
    },

    async archive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: projects,
        cols: PROJECT_COLS,
        entityType: "project",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(projects)
            .set({
              archivedAt: params.archivedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${projects.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: PROJECT_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapProjectRow(row);
    },

    async unarchive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: projects,
        cols: PROJECT_COLS,
        entityType: "project",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(projects)
            .set({
              archivedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${projects.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: PROJECT_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapProjectRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: projects,
        cols: PROJECT_COLS,
        entityType: "project",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(projects)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${projects.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: PROJECT_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapProjectRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: projects,
        cols: PROJECT_COLS,
        entityType: "project",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(projects)
            .set({
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${projects.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: PROJECT_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapProjectRow(row);
    },
  };
}
