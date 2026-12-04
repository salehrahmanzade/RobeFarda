import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { ChangeLogRepository } from "../../application/ports";
import { changeLog } from "../db/schema";
import { mapChangeLogRow } from "./mappers";
import type { DbExecutor } from "./repository-helpers";

export function createDrizzleChangeLogRepository(
  executor: DbExecutor,
): ChangeLogRepository {
  return {
    async append(input) {
      // Hold until commit so an earlier cursor for this user cannot commit late.
      await executor.execute(sql`select pg_advisory_xact_lock(hashtextextended(${input.userId}::text, 0))`);
      const [row] = await executor
        .insert(changeLog)
        .values({
          userId: input.userId,
          entityType: input.entityType,
          entityId: input.entityId,
          relatedEntityId: input.relatedEntityId ?? null,
          operationKind: input.operationKind,
          entityRevision: input.entityRevision,
          payload: input.payload ?? null,
          operationId: input.operationId ?? null,
        })
        .returning();

      if (!row) {
        throw new Error("Failed to append change_log entry");
      }

      return mapChangeLogRow(row);
    },

    async listSince(userId, sinceSeq = 0, limit) {
      const baseQuery = executor
        .select()
        .from(changeLog)
        .where(and(eq(changeLog.userId, userId), gt(changeLog.seq, sinceSeq)))
        .orderBy(asc(changeLog.seq));

      const rows = limit !== undefined ? await baseQuery.limit(limit) : await baseQuery;
      return rows.map(mapChangeLogRow);
    },
  };
}
