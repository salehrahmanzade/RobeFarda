import { and, desc, eq, inArray, isNotNull, isNull, not, sql } from "drizzle-orm";
import type { TimeEntryRepository } from "../../application/ports/time-entries";
import type { TimeEntryDto } from "../../shared/contracts";
import { activities, timeEntries } from "../db/schema";
import {
  buildRevisionMutationWhere, executeCheckedRevisionMutation, type DbExecutor,
} from "./repository-helpers";

const cols = timeEntries;
const running = and(isNotNull(cols.startedAt), isNull(cols.endedAt), inArray(cols.entryKind, ["timer", "focus_session"]))!;

function mapEntry(row: typeof cols.$inferSelect): TimeEntryDto {
  return {
    ...row,
    entryKind: row.entryKind === "timer" || row.entryKind === "focus_session" ? row.entryKind : "manual",
    focusStatus: row.focusStatus === "completed" || row.focusStatus === "abandoned" ? row.focusStatus : null,
  };
}

export function createDrizzleTimeEntryRepository(executor: DbExecutor): TimeEntryRepository {
  const selectEntries = () => executor.select({ entry: cols, activityTitle: activities.title }).from(cols)
    .innerJoin(activities, and(eq(activities.userId, cols.userId), eq(activities.id, cols.activityId)));
  const visible = (userId: string) => and(eq(cols.userId, userId), isNull(cols.deletedAt));
  const completed = (userId: string, activityId?: string) => and(
    visible(userId), not(running), activityId ? eq(cols.activityId, activityId) : undefined,
  );
  const project = ({ entry, activityTitle }: { entry: typeof cols.$inferSelect; activityTitle: string }) => ({
    ...mapEntry(entry), activityTitle,
  });

  return {
    async find(userId, id, lock) {
      const query = selectEntries().where(and(eq(cols.userId, userId), eq(cols.id, id)));
      const [row] = await (lock ? query.for("update", { of: cols }) : query);
      return row ? project(row) : null;
    },
    async active(userId) {
      const [row] = await selectEntries().where(and(visible(userId), running)).limit(1);
      return row ? project(row) : null;
    },
    async history(userId, { limit, activityId, before }) {
      const rows = await selectEntries().where(and(
        completed(userId, activityId),
        before ? sql`(${cols.createdAt}, ${cols.id}) < (
          SELECT created_at, id FROM time_entries WHERE user_id = ${userId} AND id = ${before.id}
        )` : undefined,
      )).orderBy(desc(cols.createdAt), desc(cols.id)).limit(limit);
      return rows.map(project);
    },
    async total(userId, activityId) {
      const [row] = await executor.select({
        total: sql<number>`coalesce(sum(${cols.durationSeconds}), 0)`.mapWith(Number),
      }).from(cols).where(completed(userId, activityId));
      return row?.total ?? 0;
    },
    async create(entry) {
      const rows = await executor.insert(cols).values(entry).onConflictDoNothing().returning({ id: cols.id });
      return rows.length > 0;
    },
    async update(entry, baseServerRevision, restore) {
      const { id, userId, startedAt, endedAt, durationSeconds, note, distractionCount, focusStatus, updatedAt, serverRevision, deletedAt } = entry;
      return mapEntry(await executeCheckedRevisionMutation({
        executor, table: cols, cols, entityType: "time_entry", id, userId, baseServerRevision,
        expectDeletedForRestore: restore,
        runUpdate: () => executor.update(cols).set({
          startedAt, endedAt, durationSeconds, note, distractionCount, focusStatus, updatedAt, serverRevision, deletedAt,
        }).where(buildRevisionMutationWhere({
          cols, userId, id, baseServerRevision, requireDeleted: restore,
        })).returning(),
      }));
    },
  };
}
