import { type z } from "zod";
import {
  type ArchivableEntity,
  type DeletableEntity,
  assertCanArchive,
  assertCanRestore,
  assertCanUnarchive,
  assertNotDeleted,
  assertRevisionMatch,
  computeNextRevision,
} from "../../../domain/policies";
import {
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../../../domain/errors";
import {
  type RevisionActionInput,
  revisionActionSchema,
  uuidSchema,
} from "../../../shared/contracts";
import { generateKeyBetween, isValidSortKey } from "../../../shared/sort-key";
import type {
  ArchiveMutationParams,
  ChangeLogEntityType,
  FindByIdOptions,
  RepositoryRegistry,
  RevisionMutationParams,
  SoftDeleteMutationParams,
  UseCaseDeps,
} from "../../ports";

export interface ResolvedUseCaseDeps {
  readonly uow: UseCaseDeps["uow"];
  readonly idGenerator: () => string;
  readonly now: () => Date;
}

export function resolveDeps(deps: UseCaseDeps): ResolvedUseCaseDeps {
  return {
    uow: deps.uow,
    idGenerator: deps.idGenerator ?? (() => globalThis.crypto.randomUUID()),
    now: deps.now ?? (() => new Date()),
  };
}

export function requireUserId(userId: string): string {
  if (typeof userId !== "string" || userId.trim().length === 0) {
    throw new UnauthorizedError("Authenticated userId is required");
  }
  const parsed = uuidSchema.safeParse(userId);
  if (!parsed.success) {
    throw new ValidationError("Invalid userId format", {
      details: { field: "userId" },
      cause: parsed.error,
    });
  }
  return parsed.data;
}

export function requireEntityId(id: string, field = "id"): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throw new ValidationError(`Invalid ${field} format`, {
      details: { field },
      cause: parsed.error,
    });
  }
  return parsed.data;
}

export function parseInput<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
): z.output<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      code: issue.code,
      message: issue.message,
    }));
    throw new ValidationError("Validation failed", {
      details: { issues },
      cause: result.error,
    });
  }
  return result.data;
}

export function parseRevisionAction(
  input?: RevisionActionInput,
): number | undefined {
  if (input === undefined) {
    return undefined;
  }
  return parseInput(revisionActionSchema, input).baseServerRevision;
}

export function resolveNextSortKey(
  providedSortKey: string | undefined,
  existingSortKeys: readonly string[],
): string {
  if (providedSortKey !== undefined) {
    if (!isValidSortKey(providedSortKey)) {
      throw new ValidationError("Invalid LexoRank sortKey", {
        details: { field: "sortKey", sortKey: providedSortKey },
      });
    }
    return providedSortKey;
  }

  let maxSortKey: string | undefined;
  for (const key of existingSortKeys) {
    if (isValidSortKey(key) && (maxSortKey === undefined || key > maxSortKey)) {
      maxSortKey = key;
    }
  }
  return generateKeyBetween(maxSortKey ?? null, null);
}

export function serializeForChangeLog(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value === undefined) continue;
    if (value instanceof Date) {
      out[key] = value.toISOString();
    } else {
      out[key] = value;
    }
  }
  return out;
}

export interface EntityWithRevision extends DeletableEntity {
  readonly id: string;
  readonly serverRevision: number;
}

export interface ArchivableEntityWithRevision
  extends EntityWithRevision,
    ArchivableEntity {}

export interface ArchivableLifecycleRepo<
  TEntity extends ArchivableEntityWithRevision,
> {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<TEntity | null>;
  archive(
    userId: string,
    id: string,
    params: ArchiveMutationParams,
  ): Promise<TEntity>;
  unarchive(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<TEntity>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<TEntity>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<TEntity>;
}

export interface SoftDeletableLifecycleRepo<
  TEntity extends EntityWithRevision,
> {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<TEntity | null>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<TEntity>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<TEntity>;
}

export async function executeArchiveEntity<
  TEntity extends ArchivableEntityWithRevision,
>(params: {
  readonly deps: UseCaseDeps;
  readonly userId: string;
  readonly id: string;
  readonly input?: RevisionActionInput;
  readonly entityType: ChangeLogEntityType;
  readonly getRepo: (repos: RepositoryRegistry) => ArchivableLifecycleRepo<TEntity>;
  readonly getRelatedEntityId?: (entity: TEntity) => string | null;
}): Promise<TEntity> {
  const { uow, now } = resolveDeps(params.deps);
  const validUserId = requireUserId(params.userId);
  const validId = requireEntityId(params.id);
  const baseServerRevision = parseRevisionAction(params.input);

  return uow.execute(async (repos) => {
    const repo = params.getRepo(repos);
    const existing = await repo.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity(params.entityType, validId);
    }
    assertCanArchive(existing, params.entityType, validId);
    assertRevisionMatch(baseServerRevision, existing.serverRevision, {
      entityType: params.entityType,
      id: validId,
    });

    if (existing.archivedAt !== null) {
      return existing;
    }

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const archived = await repo.archive(validUserId, validId, {
      archivedAt: timestamp,
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: params.entityType,
      entityId: archived.id,
      relatedEntityId: params.getRelatedEntityId?.(archived) ?? null,
      operationKind: "update",
      entityRevision: archived.serverRevision,
      payload: {
        archivedAt: archived.archivedAt?.toISOString() ?? timestamp.toISOString(),
      },
    });

    return archived;
  });
}

export async function executeUnarchiveEntity<
  TEntity extends ArchivableEntityWithRevision,
>(params: {
  readonly deps: UseCaseDeps;
  readonly userId: string;
  readonly id: string;
  readonly input?: RevisionActionInput;
  readonly entityType: ChangeLogEntityType;
  readonly getRepo: (repos: RepositoryRegistry) => ArchivableLifecycleRepo<TEntity>;
  readonly getRelatedEntityId?: (entity: TEntity) => string | null;
}): Promise<TEntity> {
  const { uow, now } = resolveDeps(params.deps);
  const validUserId = requireUserId(params.userId);
  const validId = requireEntityId(params.id);
  const baseServerRevision = parseRevisionAction(params.input);

  return uow.execute(async (repos) => {
    const repo = params.getRepo(repos);
    const existing = await repo.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity(params.entityType, validId);
    }
    assertCanUnarchive(existing, params.entityType, validId);
    assertRevisionMatch(baseServerRevision, existing.serverRevision, {
      entityType: params.entityType,
      id: validId,
    });

    if (existing.archivedAt === null) {
      return existing;
    }

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const unarchived = await repo.unarchive(validUserId, validId, {
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: params.entityType,
      entityId: unarchived.id,
      relatedEntityId: params.getRelatedEntityId?.(unarchived) ?? null,
      operationKind: "update",
      entityRevision: unarchived.serverRevision,
      payload: { archivedAt: null },
    });

    return unarchived;
  });
}

export async function executeSoftDeleteEntity<
  TEntity extends EntityWithRevision,
>(params: {
  readonly deps: UseCaseDeps;
  readonly userId: string;
  readonly id: string;
  readonly input?: RevisionActionInput;
  readonly entityType: ChangeLogEntityType;
  readonly getRepo: (
    repos: RepositoryRegistry,
  ) => SoftDeletableLifecycleRepo<TEntity>;
  readonly getRelatedEntityId?: (entity: TEntity) => string | null;
}): Promise<TEntity> {
  const { uow, now } = resolveDeps(params.deps);
  const validUserId = requireUserId(params.userId);
  const validId = requireEntityId(params.id);
  const baseServerRevision = parseRevisionAction(params.input);

  return uow.execute(async (repos) => {
    const repo = params.getRepo(repos);
    const existing = await repo.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity(params.entityType, validId);
    }
    assertNotDeleted(existing, params.entityType, validId);
    assertRevisionMatch(baseServerRevision, existing.serverRevision, {
      entityType: params.entityType,
      id: validId,
    });

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const deleted = await repo.softDelete(validUserId, validId, {
      deletedAt: timestamp,
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: params.entityType,
      entityId: deleted.id,
      relatedEntityId: params.getRelatedEntityId?.(deleted) ?? null,
      operationKind: "delete",
      entityRevision: deleted.serverRevision,
      payload: {
        deletedAt: deleted.deletedAt?.toISOString() ?? timestamp.toISOString(),
      },
    });

    return deleted;
  });
}

export async function executeRestoreEntity<
  TEntity extends EntityWithRevision,
>(params: {
  readonly deps: UseCaseDeps;
  readonly userId: string;
  readonly id: string;
  readonly input?: RevisionActionInput;
  readonly entityType: ChangeLogEntityType;
  readonly getRepo: (
    repos: RepositoryRegistry,
  ) => SoftDeletableLifecycleRepo<TEntity>;
  readonly beforeRestore?: (
    repos: RepositoryRegistry,
    existing: TEntity,
  ) => Promise<void>;
  readonly getRelatedEntityId?: (entity: TEntity) => string | null;
}): Promise<TEntity> {
  const { uow, now } = resolveDeps(params.deps);
  const validUserId = requireUserId(params.userId);
  const validId = requireEntityId(params.id);
  const baseServerRevision = parseRevisionAction(params.input);

  return uow.execute(async (repos) => {
    const repo = params.getRepo(repos);
    const existing = await repo.findById(validUserId, validId, {
      includeDeleted: true,
    });
    if (!existing) {
      throw NotFoundError.forEntity(params.entityType, validId);
    }
    assertCanRestore(existing, params.entityType, validId);
    assertRevisionMatch(baseServerRevision, existing.serverRevision, {
      entityType: params.entityType,
      id: validId,
    });

    if (params.beforeRestore) {
      await params.beforeRestore(repos, existing);
    }

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const restored = await repo.restore(validUserId, validId, {
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: params.entityType,
      entityId: restored.id,
      relatedEntityId: params.getRelatedEntityId?.(restored) ?? null,
      operationKind: "restore",
      entityRevision: restored.serverRevision,
      payload: { deletedAt: null },
    });

    return restored;
  });
}
