import { type SQL, and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { FindByIdOptions, ListOptions } from "../../application/ports";
import {
  ConflictError,
  InvariantViolationError,
  NotFoundError,
} from "../../domain/errors";
import type { LifeOsDatabase } from "../db";
import { rethrowMappedPgError } from "./pg-errors";

export type DbTransaction = Parameters<Parameters<LifeOsDatabase["transaction"]>[0]>[0];
export type DbExecutor = LifeOsDatabase | DbTransaction;

export interface EntityLifecycleState {
  readonly serverRevision: number;
  readonly deletedAt: Date | null;
}

export interface LifecycleColumns {
  readonly userId: PgColumn;
  readonly id: PgColumn;
  readonly deletedAt: PgColumn;
  readonly serverRevision: PgColumn;
}

export function sortKeyAsc(sortKeyCol: PgColumn): SQL {
  return sql`${sortKeyCol} COLLATE "C" ASC`;
}

export function buildFindByIdCondition(
  userIdCol: PgColumn,
  idCol: PgColumn,
  deletedAtCol: PgColumn,
  userId: string,
  id: string,
  options?: FindByIdOptions,
): SQL {
  const conditions: SQL[] = [eq(userIdCol, userId), eq(idCol, id)];
  if (!(options?.includeDeleted ?? false)) {
    conditions.push(isNull(deletedAtCol));
  }
  return and(...conditions)!;
}

export function buildListConditions(
  userIdCol: PgColumn,
  deletedAtCol: PgColumn,
  archivedAtCol: PgColumn | null,
  cursorCol: PgColumn,
  idCol: PgColumn,
  userId: string,
  query?: ListOptions,
  useAsciiCollation = true,
): SQL[] {
  const conditions: SQL[] = [eq(userIdCol, userId)];
  if (!(query?.includeDeleted ?? false)) {
    conditions.push(isNull(deletedAtCol));
  }
  if (archivedAtCol !== null && !(query?.includeArchived ?? false)) {
    conditions.push(isNull(archivedAtCol));
  }
  if (query?.cursor !== undefined) {
    // Match the full ORDER BY tuple so equal sort keys cannot disappear at page boundaries.
    const order = useAsciiCollation ? sql`${cursorCol} COLLATE "C"` : cursorCol;
    conditions.push(query.cursorId
      ? sql`(${order}, ${idCol}) > (${query.cursor}, ${query.cursorId}::uuid)`
      : useAsciiCollation ? sql`${order} > ${query.cursor}` : gt(cursorCol, query.cursor));
  }
  return conditions;
}

export function buildRevisionMutationWhere(params: {
  readonly cols: LifecycleColumns;
  readonly userId: string;
  readonly id: string;
  readonly baseServerRevision?: number;
  readonly requireDeleted?: boolean;
}): SQL {
  const conditions: SQL[] = [
    eq(params.cols.userId, params.userId),
    eq(params.cols.id, params.id),
    params.requireDeleted
      ? isNotNull(params.cols.deletedAt)
      : isNull(params.cols.deletedAt),
  ];
  if (params.baseServerRevision !== undefined) {
    conditions.push(eq(params.cols.serverRevision, params.baseServerRevision));
  }
  return and(...conditions)!;
}

export function resolveFailedMutationError(params: {
  readonly existing: EntityLifecycleState | null;
  readonly entityType: string;
  readonly id: string;
  readonly baseServerRevision?: number;
  readonly expectDeletedForRestore?: boolean;
}): never {
  if (!params.existing) {
    throw NotFoundError.forEntity(params.entityType, params.id);
  }

  const actualRevision = Number(params.existing.serverRevision);

  if (params.expectDeletedForRestore) {
    if (params.existing.deletedAt === null) {
      throw new InvariantViolationError(
        `Cannot restore ${params.entityType} that is not soft-deleted`,
        {
          code: "INVARIANT_VIOLATION",
          details: { entityType: params.entityType, id: params.id },
        },
      );
    }
  } else if (params.existing.deletedAt !== null) {
    throw NotFoundError.forEntity(params.entityType, params.id);
  }

  if (
    params.baseServerRevision !== undefined &&
    actualRevision !== params.baseServerRevision
  ) {
    throw ConflictError.revisionConflict(
      "Entity has been modified by a newer revision",
      {
        entityType: params.entityType,
        id: params.id,
        expectedRevision: params.baseServerRevision,
        actualRevision,
      },
    );
  }

  throw NotFoundError.forEntity(params.entityType, params.id);
}

export async function executeCheckedInsert<TEntity>(params: {
  readonly entityType: string;
  readonly id: string;
  readonly nameForConflict?: string;
  readonly runInsert: () => Promise<readonly TEntity[]>;
}): Promise<TEntity> {
  try {
    const rows = await params.runInsert();
    const created = rows[0];
    if (!created) {
      throw new Error(`Insert for ${params.entityType} (${params.id}) returned no row`);
    }
    return created;
  } catch (error) {
    rethrowMappedPgError(error, {
      entityType: params.entityType,
      id: params.id,
      name: params.nameForConflict,
    });
  }
}

export async function executeCheckedRevisionMutation<TEntity>(params: {
  readonly executor: DbExecutor;
  readonly table: PgTable;
  readonly cols: LifecycleColumns;
  readonly entityType: string;
  readonly userId: string;
  readonly id: string;
  readonly baseServerRevision?: number;
  readonly expectDeletedForRestore?: boolean;
  readonly nameForConflict?: string;
  readonly runUpdate: () => Promise<readonly TEntity[]>;
}): Promise<TEntity> {
  let rows: readonly TEntity[];
  try {
    rows = await params.runUpdate();
  } catch (error) {
    rethrowMappedPgError(error, {
      entityType: params.entityType,
      id: params.id,
      name: params.nameForConflict,
    });
  }

  const updated = rows[0];
  if (updated !== undefined) {
    return updated;
  }

  const [existing] = await params.executor
    .select({
      serverRevision: params.cols.serverRevision,
      deletedAt: params.cols.deletedAt,
    })
    .from(params.table)
    .where(and(eq(params.cols.userId, params.userId), eq(params.cols.id, params.id)))
    .limit(1);

  resolveFailedMutationError({
    existing: existing
      ? {
          serverRevision: Number(existing.serverRevision),
          deletedAt: existing.deletedAt instanceof Date ? existing.deletedAt : null,
        }
      : null,
    entityType: params.entityType,
    id: params.id,
    baseServerRevision: params.baseServerRevision,
    expectDeletedForRestore: params.expectDeletedForRestore,
  });
}
