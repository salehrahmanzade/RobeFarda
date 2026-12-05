import { type SQL, and, asc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import type { HabitCheckinRepository } from "../../application/ports";
import { ConflictError } from "../../domain/errors";
import { habitCheckins } from "../db/schema";
import { mapHabitCheckinRow, toNullableNumericString } from "./mappers";
import { extractPgErrorInfo } from "./pg-errors";
import {
  type DbExecutor,
  buildFindByIdCondition,
  buildRevisionMutationWhere,
  executeCheckedInsert,
  executeCheckedRevisionMutation,
} from "./repository-helpers";

const HABIT_CHECKIN_COLS = {
  userId: habitCheckins.userId,
  id: habitCheckins.id,
  deletedAt: habitCheckins.deletedAt,
  serverRevision: habitCheckins.serverRevision,
};

function mapHabitCheckinUniqueViolation(
  error: unknown,
  details: Record<string, unknown>,
): never {
  const pgError = extractPgErrorInfo(error);
  if (
    pgError?.code === "23505" &&
    pgError.constraint === "uq_habit_checkin_active"
  ) {
    throw new ConflictError(
      "An active check-in already exists for this habit and occurrence date",
      {
        code: "DUPLICATE_CHECKIN",
        details: {
          entityType: "habit_checkin",
          constraint: pgError.constraint,
          ...details,
        },
        cause: error,
      },
    );
  }
  throw error;
}

export function createDrizzleHabitCheckinRepository(
  executor: DbExecutor,
): HabitCheckinRepository {
  return {
    async findActiveByActivityAndDate(userId, activityId, occurrenceDate) {
      const [row] = await executor
        .select()
        .from(habitCheckins)
        .where(
          and(
            eq(habitCheckins.userId, userId),
            eq(habitCheckins.activityId, activityId),
            eq(habitCheckins.occurrenceDate, occurrenceDate),
            isNull(habitCheckins.deletedAt),
          ),
        )
        .limit(1);
      return row ? mapHabitCheckinRow(row) : null;
    },

    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(habitCheckins)
        .where(
          buildFindByIdCondition(
            habitCheckins.userId,
            habitCheckins.id,
            habitCheckins.deletedAt,
            userId,
            id,
            options,
          ),
        )
        .limit(1);
      return row ? mapHabitCheckinRow(row) : null;
    },

    async listByActivity(userId, activityId, query) {
      const conditions: SQL[] = [
        eq(habitCheckins.userId, userId),
        eq(habitCheckins.activityId, activityId),
      ];
      if (!(query?.includeDeleted ?? false)) {
        conditions.push(isNull(habitCheckins.deletedAt));
      }
      if (query?.fromDate !== undefined) {
        conditions.push(gte(habitCheckins.occurrenceDate, query.fromDate));
      }
      if (query?.toDate !== undefined) {
        conditions.push(lte(habitCheckins.occurrenceDate, query.toDate));
      }

      const rows = await executor
        .select()
        .from(habitCheckins)
        .where(and(...conditions))
        .orderBy(asc(habitCheckins.occurrenceDate), asc(habitCheckins.id));
      return rows.map(mapHabitCheckinRow);
    },

    async listActiveForActivities(userId, activityIds, query) {
      if (activityIds.length === 0) {
        return [];
      }

      const conditions: SQL[] = [
        eq(habitCheckins.userId, userId),
        inArray(habitCheckins.activityId, [...activityIds]),
        isNull(habitCheckins.deletedAt),
      ];
      if (query?.fromDate !== undefined) {
        conditions.push(gte(habitCheckins.occurrenceDate, query.fromDate));
      }
      if (query?.toDate !== undefined) {
        conditions.push(lte(habitCheckins.occurrenceDate, query.toDate));
      }

      const rows = await executor
        .select()
        .from(habitCheckins)
        .where(and(...conditions))
        .orderBy(asc(habitCheckins.occurrenceDate), asc(habitCheckins.id));
      return rows.map(mapHabitCheckinRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "habit_checkin",
        id: entity.id,
        runInsert: async () => {
          try {
            return await executor
              .insert(habitCheckins)
              .values({
                id: entity.id,
                userId: entity.userId,
                activityId: entity.activityId,
                occurrenceDate: entity.occurrenceDate,
                isCompleted: entity.isCompleted,
                recordedValue: toNullableNumericString(entity.recordedValue),
                note: entity.note,
                recordedAt: entity.recordedAt,
                clientRecordedAt: entity.clientRecordedAt,
                deletedAt: entity.deletedAt,
                updatedAt: entity.updatedAt,
                serverRevision: 1,
              })
              .returning();
          } catch (error) {
            mapHabitCheckinUniqueViolation(error, {
              id: entity.id,
              activityId: entity.activityId,
              occurrenceDate: entity.occurrenceDate,
            });
          }
        },
      });
      return mapHabitCheckinRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: habitCheckins,
        cols: HABIT_CHECKIN_COLS,
        entityType: "habit_checkin",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        runUpdate: () =>
          executor
            .update(habitCheckins)
            .set({
              ...(patch.isCompleted !== undefined
                ? { isCompleted: patch.isCompleted }
                : {}),
              ...(patch.recordedValue !== undefined
                ? { recordedValue: toNullableNumericString(patch.recordedValue) }
                : {}),
              ...(patch.note !== undefined ? { note: patch.note } : {}),
              ...(patch.recordedAt !== undefined
                ? { recordedAt: patch.recordedAt }
                : {}),
              ...(patch.clientRecordedAt !== undefined
                ? { clientRecordedAt: patch.clientRecordedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${habitCheckins.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: HABIT_CHECKIN_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapHabitCheckinRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: habitCheckins,
        cols: HABIT_CHECKIN_COLS,
        entityType: "habit_checkin",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(habitCheckins)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${habitCheckins.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: HABIT_CHECKIN_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapHabitCheckinRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: habitCheckins,
        cols: HABIT_CHECKIN_COLS,
        entityType: "habit_checkin",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: async () => {
          try {
            return await executor
              .update(habitCheckins)
              .set({
                deletedAt: null,
                updatedAt: params.updatedAt,
                serverRevision: sql`${habitCheckins.serverRevision} + 1`,
              })
              .where(
                buildRevisionMutationWhere({
                  cols: HABIT_CHECKIN_COLS,
                  userId,
                  id,
                  baseServerRevision: params.baseServerRevision,
                  requireDeleted: true,
                }),
              )
              .returning();
          } catch (error) {
            mapHabitCheckinUniqueViolation(error, { id });
          }
        },
      });
      return mapHabitCheckinRow(row);
    },
  };
}
