import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import type {
  ActivityRepository,
  ActivityStepRepository,
  NoteRepository,
} from "../../application/ports";
import { activities, activitySteps, notes } from "../db/schema";
import {
  mapActivityRow,
  mapActivityStepRow,
  mapNoteRow,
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

const ACTIVITY_COLS = {
  userId: activities.userId,
  id: activities.id,
  deletedAt: activities.deletedAt,
  serverRevision: activities.serverRevision,
};

const ACTIVITY_STEP_COLS = {
  userId: activitySteps.userId,
  id: activitySteps.id,
  deletedAt: activitySteps.deletedAt,
  serverRevision: activitySteps.serverRevision,
};

const NOTE_COLS = {
  userId: notes.userId,
  id: notes.id,
  deletedAt: notes.deletedAt,
  serverRevision: notes.serverRevision,
};

export function createDrizzleActivityRepository(executor: DbExecutor): ActivityRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(activities)
        .where(
          buildFindByIdCondition(
            activities.userId,
            activities.id,
            activities.deletedAt,
            userId,
            id,
            options,
          ),
        )
        .limit(1);
      return row ? mapActivityRow(row) : null;
    },

    async list(userId, query) {
      const conditions = buildListConditions(
        activities.userId,
        activities.deletedAt,
        activities.archivedAt,
        activities.sortKey,
        activities.id,
        userId,
        query?.inactiveOnly ? { ...query, includeArchived: true, includeDeleted: true } : query,
      );
      if (query?.inactiveOnly) {
        conditions.push(or(isNotNull(activities.archivedAt), isNotNull(activities.deletedAt))!);
      }
      if (query?.type !== undefined) {
        conditions.push(eq(activities.type, query.type));
      }
      if (query?.completionState !== undefined) {
        conditions.push(eq(activities.completionState, query.completionState));
      }
      if (query?.plannedForDate !== undefined) {
        conditions.push(eq(activities.plannedForDate, query.plannedForDate));
      }
      if (query?.isStarred !== undefined) {
        conditions.push(eq(activities.isStarred, query.isStarred));
      }

      const baseQuery = executor
        .select()
        .from(activities)
        .where(and(...conditions))
        .orderBy(sortKeyAsc(activities.sortKey), asc(activities.id));
      const rows =
        query?.limit !== undefined ? await baseQuery.limit(query.limit) : await baseQuery;
      return rows.map(mapActivityRow);
    },

    async listByRecurringGroup(userId, recurringGroupId, options) {
      const conditions = [
        eq(activities.userId, userId),
        eq(activities.recurringGroupId, recurringGroupId),
      ];
      if (!(options?.includeDeleted ?? false)) {
        conditions.push(isNull(activities.deletedAt));
      }
      if (!(options?.includeArchived ?? false)) {
        conditions.push(isNull(activities.archivedAt));
      }

      const rows = await executor
        .select()
        .from(activities)
        .where(and(...conditions))
        .orderBy(
          asc(activities.scheduledAt),
          sortKeyAsc(activities.sortKey),
          asc(activities.id),
        );
      return rows.map(mapActivityRow);
    },

    async listByRecurringGroupAndKeys(userId, recurringGroupId, occurrenceKeys) {
      if (occurrenceKeys.length === 0) {
        return [];
      }
      const rows = await executor
        .select()
        .from(activities)
        .where(
          and(
            eq(activities.userId, userId),
            eq(activities.recurringGroupId, recurringGroupId),
            inArray(activities.occurrenceKey, [...occurrenceKeys]),
          ),
        )
        .orderBy(
          asc(activities.scheduledAt),
          sortKeyAsc(activities.sortKey),
          asc(activities.id),
        );
      return rows.map(mapActivityRow);
    },

    async findLastSortKey(userId) {
      const [row] = await executor
        .select({ sortKey: activities.sortKey })
        .from(activities)
        .where(and(eq(activities.userId, userId), isNull(activities.deletedAt)))
        .orderBy(sql`${activities.sortKey} COLLATE "C" DESC`, sql`${activities.id} DESC`)
        .limit(1);
      return row?.sortKey ?? null;
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "activity",
        id: entity.id,
        runInsert: () =>
          executor
            .insert(activities)
            .values({
              id: entity.id,
              userId: entity.userId,
              recurringGroupId: entity.recurringGroupId,
              occurrenceKey: entity.occurrenceKey,
              generatedByRuleVersion: entity.generatedByRuleVersion,
              isDetached: entity.isDetached,
              overriddenFields: [...entity.overriddenFields],
              type: entity.type,
              title: entity.title,
              description: entity.description,
              scheduledAt: entity.scheduledAt,
              dueAt: entity.dueAt,
              plannedForDate: entity.plannedForDate,
              isAllDay: entity.isAllDay,
              isStarred: entity.isStarred,
              priority: entity.priority,
              sortKey: entity.sortKey,
              estimatedDurationSeconds: entity.estimatedDurationSeconds,
              completionState: entity.completionState,
              completedAt: entity.completedAt,
              habitScheduleRule: entity.habitScheduleRule,
              habitTimezone: entity.habitTimezone,
              habitMeasurement: entity.habitMeasurement,
              habitTargetValue: toNullableNumericString(entity.habitTargetValue),
              habitTargetUnit: entity.habitTargetUnit,
              habitAdviceTime: entity.habitAdviceTime,
              archivedAt: entity.archivedAt,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapActivityRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: activities,
        cols: ACTIVITY_COLS,
        entityType: "activity",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        runUpdate: () =>
          executor
            .update(activities)
            .set({
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.description !== undefined ? { description: patch.description } : {}),
              ...(patch.scheduledAt !== undefined ? { scheduledAt: patch.scheduledAt } : {}),
              ...(patch.dueAt !== undefined ? { dueAt: patch.dueAt } : {}),
              ...(patch.plannedForDate !== undefined
                ? { plannedForDate: patch.plannedForDate }
                : {}),
              ...(patch.isAllDay !== undefined ? { isAllDay: patch.isAllDay } : {}),
              ...(patch.isStarred !== undefined ? { isStarred: patch.isStarred } : {}),
              ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
              ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
              ...(patch.estimatedDurationSeconds !== undefined
                ? { estimatedDurationSeconds: patch.estimatedDurationSeconds }
                : {}),
              ...(patch.completionState !== undefined
                ? { completionState: patch.completionState }
                : {}),
              ...(patch.completedAt !== undefined ? { completedAt: patch.completedAt } : {}),
              ...(patch.isDetached !== undefined ? { isDetached: patch.isDetached } : {}),
              ...(patch.overriddenFields !== undefined
                ? { overriddenFields: [...patch.overriddenFields] }
                : {}),
              ...(patch.generatedByRuleVersion !== undefined
                ? { generatedByRuleVersion: patch.generatedByRuleVersion }
                : {}),
              ...(patch.habitScheduleRule !== undefined
                ? { habitScheduleRule: patch.habitScheduleRule }
                : {}),
              ...(patch.habitTimezone !== undefined ? { habitTimezone: patch.habitTimezone } : {}),
              ...(patch.habitMeasurement !== undefined
                ? { habitMeasurement: patch.habitMeasurement }
                : {}),
              ...(patch.habitTargetValue !== undefined
                ? { habitTargetValue: toNullableNumericString(patch.habitTargetValue) }
                : {}),
              ...(patch.habitTargetUnit !== undefined
                ? { habitTargetUnit: patch.habitTargetUnit }
                : {}),
              ...(patch.habitAdviceTime !== undefined
                ? { habitAdviceTime: patch.habitAdviceTime }
                : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${activities.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ACTIVITY_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapActivityRow(row);
    },

    async archive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: activities,
        cols: ACTIVITY_COLS,
        entityType: "activity",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(activities)
            .set({
              archivedAt: params.archivedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${activities.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ACTIVITY_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapActivityRow(row);
    },

    async unarchive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: activities,
        cols: ACTIVITY_COLS,
        entityType: "activity",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(activities)
            .set({
              archivedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${activities.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ACTIVITY_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapActivityRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: activities,
        cols: ACTIVITY_COLS,
        entityType: "activity",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(activities)
            .set({
              ...(params.isDetached !== undefined
                ? { isDetached: params.isDetached }
                : {}),
              ...(params.overriddenFields !== undefined
                ? { overriddenFields: [...params.overriddenFields] }
                : {}),
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${activities.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ACTIVITY_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapActivityRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: activities,
        cols: ACTIVITY_COLS,
        entityType: "activity",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(activities)
            .set({
              ...(params.isDetached !== undefined
                ? { isDetached: params.isDetached }
                : {}),
              ...(params.overriddenFields !== undefined
                ? { overriddenFields: [...params.overriddenFields] }
                : {}),
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${activities.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ACTIVITY_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapActivityRow(row);
    },
  };
}

export function createDrizzleActivityStepRepository(
  executor: DbExecutor,
): ActivityStepRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(activitySteps)
        .where(
          buildFindByIdCondition(
            activitySteps.userId,
            activitySteps.id,
            activitySteps.deletedAt,
            userId,
            id,
            options,
          ),
        )
        .limit(1);
      return row ? mapActivityStepRow(row) : null;
    },

    async listByActivity(userId, activityId, options) {
      const conditions = [
        eq(activitySteps.userId, userId),
        eq(activitySteps.activityId, activityId),
      ];
      if (!(options?.includeDeleted ?? false)) {
        conditions.push(isNull(activitySteps.deletedAt));
      }
      const rows = await executor
        .select()
        .from(activitySteps)
        .where(and(...conditions))
        .orderBy(sortKeyAsc(activitySteps.sortKey), asc(activitySteps.id));
      return rows.map(mapActivityStepRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "activity_step",
        id: entity.id,
        runInsert: () =>
          executor
            .insert(activitySteps)
            .values({
              id: entity.id,
              userId: entity.userId,
              activityId: entity.activityId,
              title: entity.title,
              isCompleted: entity.isCompleted,
              sortKey: entity.sortKey,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapActivityStepRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: activitySteps,
        cols: ACTIVITY_STEP_COLS,
        entityType: "activity_step",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        runUpdate: () =>
          executor
            .update(activitySteps)
            .set({
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.isCompleted !== undefined ? { isCompleted: patch.isCompleted } : {}),
              ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${activitySteps.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ACTIVITY_STEP_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapActivityStepRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: activitySteps,
        cols: ACTIVITY_STEP_COLS,
        entityType: "activity_step",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(activitySteps)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${activitySteps.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ACTIVITY_STEP_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapActivityStepRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: activitySteps,
        cols: ACTIVITY_STEP_COLS,
        entityType: "activity_step",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(activitySteps)
            .set({
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${activitySteps.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: ACTIVITY_STEP_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapActivityStepRow(row);
    },
  };
}

export function createDrizzleNoteRepository(executor: DbExecutor): NoteRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(notes)
        .where(
          buildFindByIdCondition(notes.userId, notes.id, notes.deletedAt, userId, id, options),
        )
        .limit(1);
      return row ? mapNoteRow(row) : null;
    },

    async list(userId, query) {
      const conditions = buildListConditions(
        notes.userId,
        notes.deletedAt,
        notes.archivedAt,
        notes.sortKey,
        notes.id,
        userId,
        query,
      );
      if (query?.noteKind !== undefined) {
        conditions.push(eq(notes.noteKind, query.noteKind));
      }
      if (query?.isPinned !== undefined) {
        conditions.push(eq(notes.isPinned, query.isPinned));
      }
      const baseQuery = executor
        .select()
        .from(notes)
        .where(and(...conditions))
        .orderBy(sortKeyAsc(notes.sortKey), asc(notes.id));
      const rows =
        query?.limit !== undefined ? await baseQuery.limit(query.limit) : await baseQuery;
      return rows.map(mapNoteRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "note",
        id: entity.id,
        runInsert: () =>
          executor
            .insert(notes)
            .values({
              id: entity.id,
              userId: entity.userId,
              title: entity.title,
              content: entity.content,
              noteKind: entity.noteKind,
              isPinned: entity.isPinned,
              color: entity.color,
              sortKey: entity.sortKey,
              convertedActivityId: entity.convertedActivityId,
              archivedAt: entity.archivedAt,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapNoteRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: notes,
        cols: NOTE_COLS,
        entityType: "note",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        runUpdate: () =>
          executor
            .update(notes)
            .set({
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.content !== undefined ? { content: patch.content } : {}),
              ...(patch.noteKind !== undefined ? { noteKind: patch.noteKind } : {}),
              ...(patch.isPinned !== undefined ? { isPinned: patch.isPinned } : {}),
              ...(patch.color !== undefined ? { color: patch.color } : {}),
              ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
              ...(patch.convertedActivityId !== undefined
                ? { convertedActivityId: patch.convertedActivityId }
                : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${notes.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: NOTE_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapNoteRow(row);
    },

    async archive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: notes,
        cols: NOTE_COLS,
        entityType: "note",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(notes)
            .set({
              archivedAt: params.archivedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${notes.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: NOTE_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapNoteRow(row);
    },

    async unarchive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: notes,
        cols: NOTE_COLS,
        entityType: "note",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(notes)
            .set({
              archivedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${notes.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: NOTE_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapNoteRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: notes,
        cols: NOTE_COLS,
        entityType: "note",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(notes)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${notes.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: NOTE_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapNoteRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: notes,
        cols: NOTE_COLS,
        entityType: "note",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(notes)
            .set({
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${notes.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: NOTE_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapNoteRow(row);
    },
  };
}
