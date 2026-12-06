import { and, asc, eq, gt, sql } from "drizzle-orm";
import type {
  RecurrenceRuleVersionRepository,
  RecurringGroupRepository,
} from "../../application/ports";
import { ValidationError } from "../../domain/errors";
import { recurrenceRuleVersions, recurringActivityGroups } from "../db/schema";
import {
  mapRecurrenceRuleVersionRow,
  mapRecurringActivityGroupRow,
} from "./mappers";
import {
  type DbExecutor,
  buildFindByIdCondition,
  buildListConditions,
  buildRevisionMutationWhere,
  executeCheckedInsert,
  executeCheckedRevisionMutation,
} from "./repository-helpers";

const RECURRING_GROUP_COLS = {
  userId: recurringActivityGroups.userId,
  id: recurringActivityGroups.id,
  deletedAt: recurringActivityGroups.deletedAt,
  serverRevision: recurringActivityGroups.serverRevision,
};

export function createDrizzleRecurringGroupRepository(
  executor: DbExecutor,
): RecurringGroupRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(recurringActivityGroups)
        .where(
          buildFindByIdCondition(
            recurringActivityGroups.userId,
            recurringActivityGroups.id,
            recurringActivityGroups.deletedAt,
            userId,
            id,
            options,
          ),
        )
        .limit(1);
      return row ? mapRecurringActivityGroupRow(row) : null;
    },

    async lockById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(recurringActivityGroups)
        .where(
          buildFindByIdCondition(
            recurringActivityGroups.userId,
            recurringActivityGroups.id,
            recurringActivityGroups.deletedAt,
            userId,
            id,
            options,
          ),
        )
        .for("update")
        .limit(1);
      return row ? mapRecurringActivityGroupRow(row) : null;
    },

    async list(userId, query) {
      const conditions = buildListConditions(
        recurringActivityGroups.userId,
        recurringActivityGroups.deletedAt,
        recurringActivityGroups.archivedAt,
        recurringActivityGroups.startsAt,
        recurringActivityGroups.id,
        userId,
        query ? { ...query, cursor: undefined } : undefined,
        false,
      );

      if (query?.cursor !== undefined) {
        const cursorDate = new Date(query.cursor);
        if (Number.isNaN(cursorDate.getTime())) {
          throw new ValidationError("Invalid cursor timestamp", {
            details: { field: "cursor", cursor: query.cursor },
          });
        }
        conditions.push(
          query.cursorId
            ? sql`(${recurringActivityGroups.startsAt}, ${recurringActivityGroups.id}) > (${cursorDate.toISOString()}::timestamptz, ${query.cursorId}::uuid)`
            : gt(recurringActivityGroups.startsAt, cursorDate),
        );
      }

      if (query?.activityType !== undefined) {
        conditions.push(eq(recurringActivityGroups.activityType, query.activityType));
      }
      if (query?.state !== undefined) {
        conditions.push(eq(recurringActivityGroups.state, query.state));
      }

      const baseQuery = executor
        .select()
        .from(recurringActivityGroups)
        .where(and(...conditions))
        .orderBy(
          asc(recurringActivityGroups.startsAt),
          asc(recurringActivityGroups.id),
        );

      const rows =
        query?.limit !== undefined ? await baseQuery.limit(query.limit) : await baseQuery;
      return rows.map(mapRecurringActivityGroupRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "recurring_activity_group",
        id: entity.id,
        runInsert: () =>
          executor
            .insert(recurringActivityGroups)
            .values({
              id: entity.id,
              userId: entity.userId,
              title: entity.title,
              activityType: entity.activityType,
              recurrenceRule: entity.recurrenceRule,
              ruleVersion: entity.ruleVersion,
              calendarSystem: entity.calendarSystem,
              monthDayOverflowPolicy: entity.monthDayOverflowPolicy,
              timezone: entity.timezone,
              startsAt: entity.startsAt,
              endsAt: entity.endsAt,
              generationUntil: entity.generationUntil,
              state: entity.state,
              stoppedAt: entity.stoppedAt,
              archivedAt: entity.archivedAt,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapRecurringActivityGroupRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: recurringActivityGroups,
        cols: RECURRING_GROUP_COLS,
        entityType: "recurring_activity_group",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        runUpdate: () =>
          executor
            .update(recurringActivityGroups)
            .set({
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.recurrenceRule !== undefined
                ? { recurrenceRule: patch.recurrenceRule }
                : {}),
              ...(patch.ruleVersion !== undefined
                ? { ruleVersion: patch.ruleVersion }
                : {}),
              ...(patch.calendarSystem !== undefined
                ? { calendarSystem: patch.calendarSystem }
                : {}),
              ...(patch.monthDayOverflowPolicy !== undefined
                ? { monthDayOverflowPolicy: patch.monthDayOverflowPolicy }
                : {}),
              ...(patch.timezone !== undefined ? { timezone: patch.timezone } : {}),
              ...(patch.endsAt !== undefined ? { endsAt: patch.endsAt } : {}),
              ...(patch.generationUntil !== undefined
                ? { generationUntil: patch.generationUntil }
                : {}),
              ...(patch.state !== undefined ? { state: patch.state } : {}),
              ...(patch.stoppedAt !== undefined
                ? { stoppedAt: patch.stoppedAt }
                : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${recurringActivityGroups.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: RECURRING_GROUP_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapRecurringActivityGroupRow(row);
    },

    async archive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: recurringActivityGroups,
        cols: RECURRING_GROUP_COLS,
        entityType: "recurring_activity_group",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(recurringActivityGroups)
            .set({
              archivedAt: params.archivedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${recurringActivityGroups.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: RECURRING_GROUP_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapRecurringActivityGroupRow(row);
    },

    async unarchive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: recurringActivityGroups,
        cols: RECURRING_GROUP_COLS,
        entityType: "recurring_activity_group",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(recurringActivityGroups)
            .set({
              archivedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${recurringActivityGroups.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: RECURRING_GROUP_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapRecurringActivityGroupRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: recurringActivityGroups,
        cols: RECURRING_GROUP_COLS,
        entityType: "recurring_activity_group",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(recurringActivityGroups)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${recurringActivityGroups.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: RECURRING_GROUP_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapRecurringActivityGroupRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: recurringActivityGroups,
        cols: RECURRING_GROUP_COLS,
        entityType: "recurring_activity_group",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(recurringActivityGroups)
            .set({
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${recurringActivityGroups.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: RECURRING_GROUP_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapRecurringActivityGroupRow(row);
    },
  };
}

export function createDrizzleRecurrenceRuleVersionRepository(
  executor: DbExecutor,
): RecurrenceRuleVersionRepository {
  return {
    async listByGroup(userId, recurringGroupId) {
      const rows = await executor
        .select()
        .from(recurrenceRuleVersions)
        .where(
          and(
            eq(recurrenceRuleVersions.userId, userId),
            eq(recurrenceRuleVersions.recurringGroupId, recurringGroupId),
          ),
        )
        .orderBy(
          asc(recurrenceRuleVersions.ruleVersion),
          asc(recurrenceRuleVersions.id),
        );
      return rows.map(mapRecurrenceRuleVersionRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "recurrence_rule_version",
        id: entity.id,
        runInsert: () =>
          executor
            .insert(recurrenceRuleVersions)
            .values({
              id: entity.id,
              userId: entity.userId,
              recurringGroupId: entity.recurringGroupId,
              ruleVersion: entity.ruleVersion,
              effectiveFrom: entity.effectiveFrom,
              ruleJson: entity.ruleJson,
              createdAt: entity.createdAt,
            })
            .returning(),
      });
      return mapRecurrenceRuleVersionRow(row);
    },
  };
}
