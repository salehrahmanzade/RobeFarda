import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type {
  FindByIdOptions,
  LinkRelationParams,
  RelationRepository,
  UnlinkRelationParams,
} from "../../application/ports";
import {
  type DomainRelationKind,
  type NormalizedRelationLink,
  assertWeightAllowedForRelation,
} from "../../domain/entities";
import { ForbiddenError, NotFoundError } from "../../domain/errors";
import {
  activities,
  activityGoals,
  activityLifeAreas,
  activityMilestones,
  activityProjects,
  activityTags,
  activityVisions,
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
  tags,
  visions,
} from "../db/schema";
import { toNullableNumber, toNullableNumericString } from "./mappers";
import type { DbExecutor } from "./repository-helpers";

interface EndpointSpec {
  readonly entityType: string;
  readonly table: PgTable;
  readonly userId: PgColumn;
  readonly id: PgColumn;
  readonly deletedAt: PgColumn;
}

const ENDPOINTS = {
  goal: {
    entityType: "goal",
    table: goals,
    userId: goals.userId,
    id: goals.id,
    deletedAt: goals.deletedAt,
  },
  vision: {
    entityType: "vision",
    table: visions,
    userId: visions.userId,
    id: visions.id,
    deletedAt: visions.deletedAt,
  },
  life_area: {
    entityType: "life_area",
    table: lifeAreas,
    userId: lifeAreas.userId,
    id: lifeAreas.id,
    deletedAt: lifeAreas.deletedAt,
  },
  project: {
    entityType: "project",
    table: projects,
    userId: projects.userId,
    id: projects.id,
    deletedAt: projects.deletedAt,
  },
  milestone: {
    entityType: "milestone",
    table: milestones,
    userId: milestones.userId,
    id: milestones.id,
    deletedAt: milestones.deletedAt,
  },
  activity: {
    entityType: "activity",
    table: activities,
    userId: activities.userId,
    id: activities.id,
    deletedAt: activities.deletedAt,
  },
  tag: {
    entityType: "tag",
    table: tags,
    userId: tags.userId,
    id: tags.id,
    deletedAt: tags.deletedAt,
  },
  note: {
    entityType: "note",
    table: notes,
    userId: notes.userId,
    id: notes.id,
    deletedAt: notes.deletedAt,
  },
} as const satisfies Record<string, EndpointSpec>;

interface RelationHandler {
  readonly sourceEndpoint: EndpointSpec;
  readonly targetEndpoint: EndpointSpec;
  findLink(
    executor: DbExecutor,
    userId: string,
    sourceId: string,
    targetId: string,
    options?: FindByIdOptions,
  ): Promise<NormalizedRelationLink | null>;
  listForSource(
    executor: DbExecutor,
    userId: string,
    sourceId: string | readonly string[],
    options?: FindByIdOptions,
  ): Promise<readonly NormalizedRelationLink[]>;
  listForTarget(
    executor: DbExecutor,
    userId: string,
    targetId: string | readonly string[],
    options?: FindByIdOptions,
  ): Promise<readonly NormalizedRelationLink[]>;
  upsert(executor: DbExecutor, params: LinkRelationParams): Promise<NormalizedRelationLink>;
  softUnlink(executor: DbExecutor, params: UnlinkRelationParams): Promise<NormalizedRelationLink>;
}

interface CommonRelationCols {
  readonly userId: PgColumn;
  readonly sourceCol: PgColumn;
  readonly targetCol: PgColumn;
  readonly weightCol: PgColumn | null;
  readonly createdAt: PgColumn;
  readonly updatedAt: PgColumn;
  readonly deletedAt: PgColumn;
  readonly serverRevision: PgColumn;
}

function mapLinkRow(
  relationKind: DomainRelationKind,
  row: {
    readonly userId: unknown;
    readonly sourceId: unknown;
    readonly targetId: unknown;
    readonly weight?: unknown;
    readonly createdAt: unknown;
    readonly updatedAt: unknown;
    readonly deletedAt: unknown;
    readonly serverRevision: unknown;
  },
): NormalizedRelationLink {
  return {
    relationKind,
    userId: String(row.userId),
    sourceId: String(row.sourceId),
    targetId: String(row.targetId),
    weight:
      typeof row.weight === "string" || typeof row.weight === "number"
        ? toNullableNumber(row.weight)
        : null,
    createdAt: row.createdAt as Date,
    updatedAt: row.updatedAt as Date,
    deletedAt: row.deletedAt instanceof Date ? row.deletedAt : null,
    serverRevision: Number(row.serverRevision),
  };
}

function createCommonQueries(
  relationKind: DomainRelationKind,
  table: PgTable,
  cols: CommonRelationCols,
) {
  const selectProjection = {
    userId: cols.userId,
    sourceId: cols.sourceCol,
    targetId: cols.targetCol,
    ...(cols.weightCol ? { weight: cols.weightCol } : {}),
    createdAt: cols.createdAt,
    updatedAt: cols.updatedAt,
    deletedAt: cols.deletedAt,
    serverRevision: cols.serverRevision,
  };

  return {
    async findLink(
      executor: DbExecutor,
      userId: string,
      sourceId: string,
      targetId: string,
      options?: FindByIdOptions,
    ): Promise<NormalizedRelationLink | null> {
      const conditions = [
        eq(cols.userId, userId),
        eq(cols.sourceCol, sourceId),
        eq(cols.targetCol, targetId),
      ];
      if (!(options?.includeDeleted ?? false)) {
        conditions.push(isNull(cols.deletedAt));
      }
      const [row] = await executor
        .select(selectProjection)
        .from(table)
        .where(and(...conditions))
        .limit(1);
      return row ? mapLinkRow(relationKind, row) : null;
    },

    async listForSource(
      executor: DbExecutor,
      userId: string,
      sourceId: string | readonly string[],
      options?: FindByIdOptions,
    ): Promise<readonly NormalizedRelationLink[]> {
      const conditions = [eq(cols.userId, userId), typeof sourceId === "string" ? eq(cols.sourceCol, sourceId) : inArray(cols.sourceCol, sourceId)];
      if (!(options?.includeDeleted ?? false)) {
        conditions.push(isNull(cols.deletedAt));
      }
      const rows = await executor
        .select(selectProjection)
        .from(table)
        .where(and(...conditions));
      return rows.map((row) => mapLinkRow(relationKind, row));
    },

    async listForTarget(
      executor: DbExecutor,
      userId: string,
      targetId: string | readonly string[],
      options?: FindByIdOptions,
    ): Promise<readonly NormalizedRelationLink[]> {
      const conditions = [eq(cols.userId, userId), typeof targetId === "string" ? eq(cols.targetCol, targetId) : inArray(cols.targetCol, targetId)];
      if (!(options?.includeDeleted ?? false)) {
        conditions.push(isNull(cols.deletedAt));
      }
      const rows = await executor
        .select(selectProjection)
        .from(table)
        .where(and(...conditions));
      return rows.map((row) => mapLinkRow(relationKind, row));
    },
  };
}

function makeRelationHandler(params: {
  readonly relationKind: DomainRelationKind;
  readonly sourceEndpoint: EndpointSpec;
  readonly targetEndpoint: EndpointSpec;
  readonly table: PgTable;
  readonly cols: CommonRelationCols;
  readonly upsert: (
    executor: DbExecutor,
    input: LinkRelationParams,
  ) => Promise<NormalizedRelationLink>;
  readonly softUnlink: (
    executor: DbExecutor,
    input: UnlinkRelationParams,
  ) => Promise<NormalizedRelationLink>;
}): RelationHandler {
  const queries = createCommonQueries(params.relationKind, params.table, params.cols);
  return {
    sourceEndpoint: params.sourceEndpoint,
    targetEndpoint: params.targetEndpoint,
    ...queries,
    upsert: params.upsert,
    softUnlink: params.softUnlink,
  };
}

function ensureUpsertOwner<T>(
  rows: readonly T[],
  relationKind: DomainRelationKind,
  sourceId: string,
  targetId: string,
): T {
  const row = rows[0];
  if (!row) {
    throw new ForbiddenError(
      `Cannot link '${relationKind}' for ${sourceId}:${targetId} owned by another user`,
      { code: "TENANT_MISMATCH", details: { relationKind, sourceId, targetId } },
    );
  }
  return row;
}

function ensureUnlinkedRow<T>(
  rows: readonly T[],
  relationKind: DomainRelationKind,
  sourceId: string,
  targetId: string,
): T {
  const row = rows[0];
  if (!row) {
    throw NotFoundError.forEntity(relationKind, `${sourceId}:${targetId}`);
  }
  return row;
}

const RELATION_HANDLERS: Readonly<Record<DomainRelationKind, RelationHandler>> = {
  goal_visions: makeRelationHandler({
    relationKind: "goal_visions",
    sourceEndpoint: ENDPOINTS.goal,
    targetEndpoint: ENDPOINTS.vision,
    table: goalVisions,
    cols: {
      userId: goalVisions.userId,
      sourceCol: goalVisions.goalId,
      targetCol: goalVisions.visionId,
      weightCol: null,
      createdAt: goalVisions.createdAt,
      updatedAt: goalVisions.updatedAt,
      deletedAt: goalVisions.deletedAt,
      serverRevision: goalVisions.serverRevision,
    },
    async upsert(executor, p) {
      const rows = await executor
        .insert(goalVisions)
        .values({
          userId: p.userId,
          goalId: p.sourceId,
          visionId: p.targetId,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [goalVisions.goalId, goalVisions.visionId],
          set: {
            deletedAt: null,
            updatedAt: p.now,
            serverRevision: sql`${goalVisions.serverRevision} + 1`,
          },
          setWhere: eq(goalVisions.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("goal_visions", {
        ...row,
        sourceId: row.goalId,
        targetId: row.visionId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(goalVisions)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${goalVisions.serverRevision} + 1`,
        })
        .where(
          and(
            eq(goalVisions.userId, p.userId),
            eq(goalVisions.goalId, p.sourceId),
            eq(goalVisions.visionId, p.targetId),
            isNull(goalVisions.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("goal_visions", {
        ...row,
        sourceId: row.goalId,
        targetId: row.visionId,
      });
    },
  }),

  goal_life_areas: makeRelationHandler({
    relationKind: "goal_life_areas",
    sourceEndpoint: ENDPOINTS.goal,
    targetEndpoint: ENDPOINTS.life_area,
    table: goalLifeAreas,
    cols: {
      userId: goalLifeAreas.userId,
      sourceCol: goalLifeAreas.goalId,
      targetCol: goalLifeAreas.lifeAreaId,
      weightCol: null,
      createdAt: goalLifeAreas.createdAt,
      updatedAt: goalLifeAreas.updatedAt,
      deletedAt: goalLifeAreas.deletedAt,
      serverRevision: goalLifeAreas.serverRevision,
    },
    async upsert(executor, p) {
      const rows = await executor
        .insert(goalLifeAreas)
        .values({
          userId: p.userId,
          goalId: p.sourceId,
          lifeAreaId: p.targetId,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [goalLifeAreas.goalId, goalLifeAreas.lifeAreaId],
          set: {
            deletedAt: null,
            updatedAt: p.now,
            serverRevision: sql`${goalLifeAreas.serverRevision} + 1`,
          },
          setWhere: eq(goalLifeAreas.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("goal_life_areas", {
        ...row,
        sourceId: row.goalId,
        targetId: row.lifeAreaId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(goalLifeAreas)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${goalLifeAreas.serverRevision} + 1`,
        })
        .where(
          and(
            eq(goalLifeAreas.userId, p.userId),
            eq(goalLifeAreas.goalId, p.sourceId),
            eq(goalLifeAreas.lifeAreaId, p.targetId),
            isNull(goalLifeAreas.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("goal_life_areas", {
        ...row,
        sourceId: row.goalId,
        targetId: row.lifeAreaId,
      });
    },
  }),

  project_goals: makeRelationHandler({
    relationKind: "project_goals",
    sourceEndpoint: ENDPOINTS.project,
    targetEndpoint: ENDPOINTS.goal,
    table: projectGoals,
    cols: {
      userId: projectGoals.userId,
      sourceCol: projectGoals.projectId,
      targetCol: projectGoals.goalId,
      weightCol: projectGoals.weight,
      createdAt: projectGoals.createdAt,
      updatedAt: projectGoals.updatedAt,
      deletedAt: projectGoals.deletedAt,
      serverRevision: projectGoals.serverRevision,
    },
    async upsert(executor, p) {
      const weight = toNullableNumericString(p.weight);
      const rows = await executor
        .insert(projectGoals)
        .values({
          userId: p.userId,
          projectId: p.sourceId,
          goalId: p.targetId,
          weight,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [projectGoals.projectId, projectGoals.goalId],
          set: {
            deletedAt: null,
            weight,
            updatedAt: p.now,
            serverRevision: sql`${projectGoals.serverRevision} + 1`,
          },
          setWhere: eq(projectGoals.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("project_goals", {
        ...row,
        sourceId: row.projectId,
        targetId: row.goalId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(projectGoals)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${projectGoals.serverRevision} + 1`,
        })
        .where(
          and(
            eq(projectGoals.userId, p.userId),
            eq(projectGoals.projectId, p.sourceId),
            eq(projectGoals.goalId, p.targetId),
            isNull(projectGoals.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("project_goals", {
        ...row,
        sourceId: row.projectId,
        targetId: row.goalId,
      });
    },
  }),

  project_milestones: makeRelationHandler({
    relationKind: "project_milestones",
    sourceEndpoint: ENDPOINTS.project,
    targetEndpoint: ENDPOINTS.milestone,
    table: projectMilestones,
    cols: {
      userId: projectMilestones.userId,
      sourceCol: projectMilestones.projectId,
      targetCol: projectMilestones.milestoneId,
      weightCol: projectMilestones.weight,
      createdAt: projectMilestones.createdAt,
      updatedAt: projectMilestones.updatedAt,
      deletedAt: projectMilestones.deletedAt,
      serverRevision: projectMilestones.serverRevision,
    },
    async upsert(executor, p) {
      const weight = toNullableNumericString(p.weight);
      const rows = await executor
        .insert(projectMilestones)
        .values({
          userId: p.userId,
          projectId: p.sourceId,
          milestoneId: p.targetId,
          weight,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [projectMilestones.projectId, projectMilestones.milestoneId],
          set: {
            deletedAt: null,
            weight,
            updatedAt: p.now,
            serverRevision: sql`${projectMilestones.serverRevision} + 1`,
          },
          setWhere: eq(projectMilestones.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("project_milestones", {
        ...row,
        sourceId: row.projectId,
        targetId: row.milestoneId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(projectMilestones)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${projectMilestones.serverRevision} + 1`,
        })
        .where(
          and(
            eq(projectMilestones.userId, p.userId),
            eq(projectMilestones.projectId, p.sourceId),
            eq(projectMilestones.milestoneId, p.targetId),
            isNull(projectMilestones.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("project_milestones", {
        ...row,
        sourceId: row.projectId,
        targetId: row.milestoneId,
      });
    },
  }),

  activity_goals: makeRelationHandler({
    relationKind: "activity_goals",
    sourceEndpoint: ENDPOINTS.activity,
    targetEndpoint: ENDPOINTS.goal,
    table: activityGoals,
    cols: {
      userId: activityGoals.userId,
      sourceCol: activityGoals.activityId,
      targetCol: activityGoals.goalId,
      weightCol: activityGoals.weight,
      createdAt: activityGoals.createdAt,
      updatedAt: activityGoals.updatedAt,
      deletedAt: activityGoals.deletedAt,
      serverRevision: activityGoals.serverRevision,
    },
    async upsert(executor, p) {
      const weight = toNullableNumericString(p.weight);
      const rows = await executor
        .insert(activityGoals)
        .values({
          userId: p.userId,
          activityId: p.sourceId,
          goalId: p.targetId,
          weight,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [activityGoals.activityId, activityGoals.goalId],
          set: {
            deletedAt: null,
            weight,
            updatedAt: p.now,
            serverRevision: sql`${activityGoals.serverRevision} + 1`,
          },
          setWhere: eq(activityGoals.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_goals", {
        ...row,
        sourceId: row.activityId,
        targetId: row.goalId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(activityGoals)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${activityGoals.serverRevision} + 1`,
        })
        .where(
          and(
            eq(activityGoals.userId, p.userId),
            eq(activityGoals.activityId, p.sourceId),
            eq(activityGoals.goalId, p.targetId),
            isNull(activityGoals.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_goals", {
        ...row,
        sourceId: row.activityId,
        targetId: row.goalId,
      });
    },
  }),

  activity_projects: makeRelationHandler({
    relationKind: "activity_projects",
    sourceEndpoint: ENDPOINTS.activity,
    targetEndpoint: ENDPOINTS.project,
    table: activityProjects,
    cols: {
      userId: activityProjects.userId,
      sourceCol: activityProjects.activityId,
      targetCol: activityProjects.projectId,
      weightCol: activityProjects.weight,
      createdAt: activityProjects.createdAt,
      updatedAt: activityProjects.updatedAt,
      deletedAt: activityProjects.deletedAt,
      serverRevision: activityProjects.serverRevision,
    },
    async upsert(executor, p) {
      const weight = toNullableNumericString(p.weight);
      const rows = await executor
        .insert(activityProjects)
        .values({
          userId: p.userId,
          activityId: p.sourceId,
          projectId: p.targetId,
          weight,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [activityProjects.activityId, activityProjects.projectId],
          set: {
            deletedAt: null,
            weight,
            updatedAt: p.now,
            serverRevision: sql`${activityProjects.serverRevision} + 1`,
          },
          setWhere: eq(activityProjects.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_projects", {
        ...row,
        sourceId: row.activityId,
        targetId: row.projectId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(activityProjects)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${activityProjects.serverRevision} + 1`,
        })
        .where(
          and(
            eq(activityProjects.userId, p.userId),
            eq(activityProjects.activityId, p.sourceId),
            eq(activityProjects.projectId, p.targetId),
            isNull(activityProjects.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_projects", {
        ...row,
        sourceId: row.activityId,
        targetId: row.projectId,
      });
    },
  }),

  activity_milestones: makeRelationHandler({
    relationKind: "activity_milestones",
    sourceEndpoint: ENDPOINTS.activity,
    targetEndpoint: ENDPOINTS.milestone,
    table: activityMilestones,
    cols: {
      userId: activityMilestones.userId,
      sourceCol: activityMilestones.activityId,
      targetCol: activityMilestones.milestoneId,
      weightCol: activityMilestones.weight,
      createdAt: activityMilestones.createdAt,
      updatedAt: activityMilestones.updatedAt,
      deletedAt: activityMilestones.deletedAt,
      serverRevision: activityMilestones.serverRevision,
    },
    async upsert(executor, p) {
      const weight = toNullableNumericString(p.weight);
      const rows = await executor
        .insert(activityMilestones)
        .values({
          userId: p.userId,
          activityId: p.sourceId,
          milestoneId: p.targetId,
          weight,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [activityMilestones.activityId, activityMilestones.milestoneId],
          set: {
            deletedAt: null,
            weight,
            updatedAt: p.now,
            serverRevision: sql`${activityMilestones.serverRevision} + 1`,
          },
          setWhere: eq(activityMilestones.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_milestones", {
        ...row,
        sourceId: row.activityId,
        targetId: row.milestoneId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(activityMilestones)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${activityMilestones.serverRevision} + 1`,
        })
        .where(
          and(
            eq(activityMilestones.userId, p.userId),
            eq(activityMilestones.activityId, p.sourceId),
            eq(activityMilestones.milestoneId, p.targetId),
            isNull(activityMilestones.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_milestones", {
        ...row,
        sourceId: row.activityId,
        targetId: row.milestoneId,
      });
    },
  }),

  activity_visions: makeRelationHandler({
    relationKind: "activity_visions",
    sourceEndpoint: ENDPOINTS.activity,
    targetEndpoint: ENDPOINTS.vision,
    table: activityVisions,
    cols: {
      userId: activityVisions.userId,
      sourceCol: activityVisions.activityId,
      targetCol: activityVisions.visionId,
      weightCol: null,
      createdAt: activityVisions.createdAt,
      updatedAt: activityVisions.updatedAt,
      deletedAt: activityVisions.deletedAt,
      serverRevision: activityVisions.serverRevision,
    },
    async upsert(executor, p) {
      const rows = await executor
        .insert(activityVisions)
        .values({
          userId: p.userId,
          activityId: p.sourceId,
          visionId: p.targetId,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [activityVisions.activityId, activityVisions.visionId],
          set: {
            deletedAt: null,
            updatedAt: p.now,
            serverRevision: sql`${activityVisions.serverRevision} + 1`,
          },
          setWhere: eq(activityVisions.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_visions", {
        ...row,
        sourceId: row.activityId,
        targetId: row.visionId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(activityVisions)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${activityVisions.serverRevision} + 1`,
        })
        .where(
          and(
            eq(activityVisions.userId, p.userId),
            eq(activityVisions.activityId, p.sourceId),
            eq(activityVisions.visionId, p.targetId),
            isNull(activityVisions.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_visions", {
        ...row,
        sourceId: row.activityId,
        targetId: row.visionId,
      });
    },
  }),

  activity_life_areas: makeRelationHandler({
    relationKind: "activity_life_areas",
    sourceEndpoint: ENDPOINTS.activity,
    targetEndpoint: ENDPOINTS.life_area,
    table: activityLifeAreas,
    cols: {
      userId: activityLifeAreas.userId,
      sourceCol: activityLifeAreas.activityId,
      targetCol: activityLifeAreas.lifeAreaId,
      weightCol: null,
      createdAt: activityLifeAreas.createdAt,
      updatedAt: activityLifeAreas.updatedAt,
      deletedAt: activityLifeAreas.deletedAt,
      serverRevision: activityLifeAreas.serverRevision,
    },
    async upsert(executor, p) {
      const rows = await executor
        .insert(activityLifeAreas)
        .values({
          userId: p.userId,
          activityId: p.sourceId,
          lifeAreaId: p.targetId,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [activityLifeAreas.activityId, activityLifeAreas.lifeAreaId],
          set: {
            deletedAt: null,
            updatedAt: p.now,
            serverRevision: sql`${activityLifeAreas.serverRevision} + 1`,
          },
          setWhere: eq(activityLifeAreas.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_life_areas", {
        ...row,
        sourceId: row.activityId,
        targetId: row.lifeAreaId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(activityLifeAreas)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${activityLifeAreas.serverRevision} + 1`,
        })
        .where(
          and(
            eq(activityLifeAreas.userId, p.userId),
            eq(activityLifeAreas.activityId, p.sourceId),
            eq(activityLifeAreas.lifeAreaId, p.targetId),
            isNull(activityLifeAreas.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_life_areas", {
        ...row,
        sourceId: row.activityId,
        targetId: row.lifeAreaId,
      });
    },
  }),

  activity_tags: makeRelationHandler({
    relationKind: "activity_tags",
    sourceEndpoint: ENDPOINTS.activity,
    targetEndpoint: ENDPOINTS.tag,
    table: activityTags,
    cols: {
      userId: activityTags.userId,
      sourceCol: activityTags.activityId,
      targetCol: activityTags.tagId,
      weightCol: null,
      createdAt: activityTags.createdAt,
      updatedAt: activityTags.updatedAt,
      deletedAt: activityTags.deletedAt,
      serverRevision: activityTags.serverRevision,
    },
    async upsert(executor, p) {
      const rows = await executor
        .insert(activityTags)
        .values({
          userId: p.userId,
          activityId: p.sourceId,
          tagId: p.targetId,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [activityTags.activityId, activityTags.tagId],
          set: {
            deletedAt: null,
            updatedAt: p.now,
            serverRevision: sql`${activityTags.serverRevision} + 1`,
          },
          setWhere: eq(activityTags.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_tags", {
        ...row,
        sourceId: row.activityId,
        targetId: row.tagId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(activityTags)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${activityTags.serverRevision} + 1`,
        })
        .where(
          and(
            eq(activityTags.userId, p.userId),
            eq(activityTags.activityId, p.sourceId),
            eq(activityTags.tagId, p.targetId),
            isNull(activityTags.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("activity_tags", {
        ...row,
        sourceId: row.activityId,
        targetId: row.tagId,
      });
    },
  }),

  note_tags: makeRelationHandler({
    relationKind: "note_tags",
    sourceEndpoint: ENDPOINTS.note,
    targetEndpoint: ENDPOINTS.tag,
    table: noteTags,
    cols: {
      userId: noteTags.userId,
      sourceCol: noteTags.noteId,
      targetCol: noteTags.tagId,
      weightCol: null,
      createdAt: noteTags.createdAt,
      updatedAt: noteTags.updatedAt,
      deletedAt: noteTags.deletedAt,
      serverRevision: noteTags.serverRevision,
    },
    async upsert(executor, p) {
      const rows = await executor
        .insert(noteTags)
        .values({
          userId: p.userId,
          noteId: p.sourceId,
          tagId: p.targetId,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [noteTags.noteId, noteTags.tagId],
          set: {
            deletedAt: null,
            updatedAt: p.now,
            serverRevision: sql`${noteTags.serverRevision} + 1`,
          },
          setWhere: eq(noteTags.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("note_tags", {
        ...row,
        sourceId: row.noteId,
        targetId: row.tagId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(noteTags)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${noteTags.serverRevision} + 1`,
        })
        .where(
          and(
            eq(noteTags.userId, p.userId),
            eq(noteTags.noteId, p.sourceId),
            eq(noteTags.tagId, p.targetId),
            isNull(noteTags.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("note_tags", {
        ...row,
        sourceId: row.noteId,
        targetId: row.tagId,
      });
    },
  }),

  note_projects: makeRelationHandler({
    relationKind: "note_projects",
    sourceEndpoint: ENDPOINTS.note,
    targetEndpoint: ENDPOINTS.project,
    table: noteProjects,
    cols: {
      userId: noteProjects.userId,
      sourceCol: noteProjects.noteId,
      targetCol: noteProjects.projectId,
      weightCol: null,
      createdAt: noteProjects.createdAt,
      updatedAt: noteProjects.updatedAt,
      deletedAt: noteProjects.deletedAt,
      serverRevision: noteProjects.serverRevision,
    },
    async upsert(executor, p) {
      const rows = await executor
        .insert(noteProjects)
        .values({
          userId: p.userId,
          noteId: p.sourceId,
          projectId: p.targetId,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [noteProjects.noteId, noteProjects.projectId],
          set: {
            deletedAt: null,
            updatedAt: p.now,
            serverRevision: sql`${noteProjects.serverRevision} + 1`,
          },
          setWhere: eq(noteProjects.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("note_projects", {
        ...row,
        sourceId: row.noteId,
        targetId: row.projectId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(noteProjects)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${noteProjects.serverRevision} + 1`,
        })
        .where(
          and(
            eq(noteProjects.userId, p.userId),
            eq(noteProjects.noteId, p.sourceId),
            eq(noteProjects.projectId, p.targetId),
            isNull(noteProjects.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("note_projects", {
        ...row,
        sourceId: row.noteId,
        targetId: row.projectId,
      });
    },
  }),

  note_goals: makeRelationHandler({
    relationKind: "note_goals",
    sourceEndpoint: ENDPOINTS.note,
    targetEndpoint: ENDPOINTS.goal,
    table: noteGoals,
    cols: {
      userId: noteGoals.userId,
      sourceCol: noteGoals.noteId,
      targetCol: noteGoals.goalId,
      weightCol: null,
      createdAt: noteGoals.createdAt,
      updatedAt: noteGoals.updatedAt,
      deletedAt: noteGoals.deletedAt,
      serverRevision: noteGoals.serverRevision,
    },
    async upsert(executor, p) {
      const rows = await executor
        .insert(noteGoals)
        .values({
          userId: p.userId,
          noteId: p.sourceId,
          goalId: p.targetId,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [noteGoals.noteId, noteGoals.goalId],
          set: {
            deletedAt: null,
            updatedAt: p.now,
            serverRevision: sql`${noteGoals.serverRevision} + 1`,
          },
          setWhere: eq(noteGoals.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("note_goals", {
        ...row,
        sourceId: row.noteId,
        targetId: row.goalId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(noteGoals)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${noteGoals.serverRevision} + 1`,
        })
        .where(
          and(
            eq(noteGoals.userId, p.userId),
            eq(noteGoals.noteId, p.sourceId),
            eq(noteGoals.goalId, p.targetId),
            isNull(noteGoals.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("note_goals", {
        ...row,
        sourceId: row.noteId,
        targetId: row.goalId,
      });
    },
  }),

  note_life_areas: makeRelationHandler({
    relationKind: "note_life_areas",
    sourceEndpoint: ENDPOINTS.note,
    targetEndpoint: ENDPOINTS.life_area,
    table: noteLifeAreas,
    cols: {
      userId: noteLifeAreas.userId,
      sourceCol: noteLifeAreas.noteId,
      targetCol: noteLifeAreas.lifeAreaId,
      weightCol: null,
      createdAt: noteLifeAreas.createdAt,
      updatedAt: noteLifeAreas.updatedAt,
      deletedAt: noteLifeAreas.deletedAt,
      serverRevision: noteLifeAreas.serverRevision,
    },
    async upsert(executor, p) {
      const rows = await executor
        .insert(noteLifeAreas)
        .values({
          userId: p.userId,
          noteId: p.sourceId,
          lifeAreaId: p.targetId,
          createdAt: p.now,
          updatedAt: p.now,
          deletedAt: null,
          serverRevision: 1,
        })
        .onConflictDoUpdate({
          target: [noteLifeAreas.noteId, noteLifeAreas.lifeAreaId],
          set: {
            deletedAt: null,
            updatedAt: p.now,
            serverRevision: sql`${noteLifeAreas.serverRevision} + 1`,
          },
          setWhere: eq(noteLifeAreas.userId, p.userId),
        })
        .returning();
      const row = ensureUpsertOwner(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("note_life_areas", {
        ...row,
        sourceId: row.noteId,
        targetId: row.lifeAreaId,
      });
    },
    async softUnlink(executor, p) {
      const rows = await executor
        .update(noteLifeAreas)
        .set({
          deletedAt: p.now,
          updatedAt: p.now,
          serverRevision: sql`${noteLifeAreas.serverRevision} + 1`,
        })
        .where(
          and(
            eq(noteLifeAreas.userId, p.userId),
            eq(noteLifeAreas.noteId, p.sourceId),
            eq(noteLifeAreas.lifeAreaId, p.targetId),
            isNull(noteLifeAreas.deletedAt),
          ),
        )
        .returning();
      const row = ensureUnlinkedRow(rows, p.relationKind, p.sourceId, p.targetId);
      return mapLinkRow("note_life_areas", {
        ...row,
        sourceId: row.noteId,
        targetId: row.lifeAreaId,
      });
    },
  }),
};

async function assertActiveEndpoint(
  executor: DbExecutor,
  endpoint: EndpointSpec,
  userId: string,
  id: string,
): Promise<void> {
  const [found] = await executor
    .select({ id: endpoint.id })
    .from(endpoint.table)
    .where(
      and(
        eq(endpoint.userId, userId),
        eq(endpoint.id, id),
        isNull(endpoint.deletedAt),
      ),
    )
    .limit(1);

  if (!found) {
    throw NotFoundError.forEntity(endpoint.entityType, id);
  }
}

export function createDrizzleRelationRepository(
  executor: DbExecutor,
): RelationRepository {
  return {
    findLink(userId, relationKind, sourceId, targetId, options) {
      return RELATION_HANDLERS[relationKind].findLink(
        executor,
        userId,
        sourceId,
        targetId,
        options,
      );
    },

    listForSource(userId, relationKind, sourceId, options) {
      return RELATION_HANDLERS[relationKind].listForSource(
        executor,
        userId,
        sourceId,
        options,
      );
    },

    listForTarget(userId, relationKind, targetId, options) {
      return RELATION_HANDLERS[relationKind].listForTarget(
        executor,
        userId,
        targetId,
        options,
      );
    },

    async link(params) {
      assertWeightAllowedForRelation(params.relationKind, params.weight);
      const handler = RELATION_HANDLERS[params.relationKind];
      await assertActiveEndpoint(
        executor,
        handler.sourceEndpoint,
        params.userId,
        params.sourceId,
      );
      await assertActiveEndpoint(
        executor,
        handler.targetEndpoint,
        params.userId,
        params.targetId,
      );
      return handler.upsert(executor, params);
    },

    unlink(params) {
      return RELATION_HANDLERS[params.relationKind].softUnlink(executor, params);
    },
  };
}
