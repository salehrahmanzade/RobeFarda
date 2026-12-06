import { and, asc, eq, gt, gte, isNull, lt, ne, or } from "drizzle-orm";
import type { PlannerRepository } from "../../application/ports";
import type { TimeBlock } from "../../domain/entities/time-block";
import { activities, timeBlocks } from "../db/schema";
import {
  buildFindByIdCondition,
  buildRevisionMutationWhere,
  executeCheckedInsert,
  executeCheckedRevisionMutation,
  type DbExecutor,
} from "./repository-helpers";

const activityFields = {
  id: activities.id,
  title: activities.title,
  scheduledAt: activities.scheduledAt,
  dueAt: activities.dueAt,
  plannedForDate: activities.plannedForDate,
  isAllDay: activities.isAllDay,
  recurringGroupId: activities.recurringGroupId,
  completionState: activities.completionState,
};

function mapBlock(row: typeof timeBlocks.$inferSelect): TimeBlock {
  return { ...row, state: row.state === "cancelled" ? "cancelled" : "planned" };
}

function mapActivity<T extends { completionState: string }>(row: T) {
  const completionState: "completed" | "cancelled" | "open" =
    row.completionState === "completed" || row.completionState === "cancelled"
      ? row.completionState
      : "open";
  return { ...row, completionState };
}

export function createDrizzlePlannerRepository(executor: DbExecutor): PlannerRepository {
  const cols = timeBlocks;
  const entityType = "time_block";
  // Civil dates in two IANA zones can differ by more than one UTC day.
  // Widen only all-day candidates, then project their own civil dates in the use case.
  const zonePaddingMs = 2 * 24 * 60 * 60 * 1000;

  return {
    async listActivities(userId, range) {
      const rows = await executor.select({
        ...activityFields,
        occurrenceKey: activities.occurrenceKey,
        overriddenFields: activities.overriddenFields,
      }).from(activities).where(and(
        eq(activities.userId, userId),
        isNull(activities.deletedAt),
        isNull(activities.archivedAt),
        ne(activities.completionState, "cancelled"),
        or(
          and(gte(activities.scheduledAt, range.startsAt), lt(activities.scheduledAt, range.endsAt)),
          and(
            eq(activities.isAllDay, true),
            gte(activities.scheduledAt, new Date(range.startsAt.getTime() - zonePaddingMs)),
            lt(activities.scheduledAt, new Date(range.endsAt.getTime() + zonePaddingMs)),
          ),
          and(gte(activities.dueAt, range.startsAt), lt(activities.dueAt, range.endsAt)),
          and(gte(activities.plannedForDate, range.startDate), lt(activities.plannedForDate, range.endDateExclusive)),
        ),
      )).orderBy(asc(activities.scheduledAt), asc(activities.id));
      return rows.map((row) => mapActivity({ ...row, overriddenFields: row.overriddenFields ?? [] }));
    },

    async listQueue(userId, limit, after) {
      const rows = await executor.select(activityFields).from(activities).where(and(
        eq(activities.userId, userId),
        isNull(activities.deletedAt),
        isNull(activities.archivedAt),
        isNull(activities.scheduledAt),
        eq(activities.completionState, "open"),
        ne(activities.type, "habit"),
        after ? gt(activities.id, after) : undefined,
      )).orderBy(asc(activities.id)).limit(limit);
      return rows.map(mapActivity);
    },

    async listBlocks(userId, range) {
      const rows = await executor.select({ block: timeBlocks, activityTitle: activities.title })
        .from(timeBlocks)
        .leftJoin(activities, and(eq(activities.id, timeBlocks.activityId), eq(activities.userId, timeBlocks.userId)))
        .where(and(
          eq(timeBlocks.userId, userId),
          isNull(timeBlocks.deletedAt),
          or(
            and(lt(timeBlocks.startsAt, range.endsAt), gt(timeBlocks.endsAt, range.startsAt)),
            and(
              eq(timeBlocks.isAllDay, true),
              lt(timeBlocks.startsAt, new Date(range.endsAt.getTime() + zonePaddingMs)),
              gt(timeBlocks.endsAt, new Date(range.startsAt.getTime() - zonePaddingMs)),
            ),
          ),
        )).orderBy(asc(timeBlocks.startsAt), asc(timeBlocks.id));
      return rows.map(({ block, activityTitle }) => ({ ...mapBlock(block), activityTitle }));
    },

    async findBlock(userId, id, includeDeleted = false) {
      const [row] = await executor.select().from(timeBlocks)
        .where(buildFindByIdCondition(cols.userId, cols.id, cols.deletedAt, userId, id, { includeDeleted }));
      return row ? mapBlock(row) : null;
    },

    async createBlock(block) {
      return mapBlock(await executeCheckedInsert({
        entityType, id: block.id,
        runInsert: () => executor.insert(timeBlocks).values(block).returning(),
      }));
    },

    async updateBlock(block, baseServerRevision, restore = false) {
      const { id, userId, ...fields } = block;
      return mapBlock(await executeCheckedRevisionMutation({
        executor, cols, table: timeBlocks, entityType, userId, id, baseServerRevision,
        expectDeletedForRestore: restore,
        runUpdate: () => executor.update(timeBlocks).set(fields).where(buildRevisionMutationWhere({
          cols, userId, id, baseServerRevision, requireDeleted: restore,
        })).returning(),
      }));
    },
  };
}
