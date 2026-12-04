import { type LifeArea, createLifeAreaEntity } from "../../../domain/entities";
import { ConflictError, NotFoundError } from "../../../domain/errors";
import {
  assertNotDeleted,
  assertRevisionMatch,
  computeNextRevision,
} from "../../../domain/policies";
import {
  type CreateLifeAreaInput,
  type LifeAreaQuery,
  type RevisionActionInput,
  type UpdateLifeAreaInput,
  createLifeAreaSchema,
  lifeAreaQuerySchema,
  updateLifeAreaSchema,
} from "../../../shared/contracts";
import type { UseCaseDeps } from "../../ports";
import {
  executeArchiveEntity,
  executeRestoreEntity,
  executeSoftDeleteEntity,
  executeUnarchiveEntity,
  parseInput,
  requireEntityId,
  requireUserId,
  resolveDeps,
  resolveNextSortKey,
  serializeForChangeLog,
} from "../_shared/helpers";

export async function createLifeArea(
  deps: UseCaseDeps,
  userId: string,
  input: CreateLifeAreaInput,
): Promise<LifeArea> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(createLifeAreaSchema, input);

  return uow.execute(async (repos) => {
    const conflict = await repos.lifeAreas.findActiveByNameLower(
      validUserId,
      parsed.name.toLowerCase(),
    );
    if (conflict) {
      throw ConflictError.nameConflict(
        `An active life area named '${parsed.name}' already exists`,
        { entityType: "life_area", conflictingId: conflict.id },
      );
    }

    const existingList = await repos.lifeAreas.list(validUserId, {
      includeArchived: true,
      includeDeleted: false,
    });
    const sortKey = resolveNextSortKey(
      parsed.sortKey,
      existingList.map((item) => item.sortKey),
    );

    const entity = createLifeAreaEntity({
      id: idGenerator(),
      userId: validUserId,
      name: parsed.name,
      description: parsed.description ?? null,
      color: parsed.color ?? null,
      icon: parsed.icon ?? null,
      sortKey,
      now: now(),
    });

    const created = await repos.lifeAreas.create(entity);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "life_area",
      entityId: created.id,
      operationKind: "create",
      entityRevision: created.serverRevision,
      payload: serializeForChangeLog({
        id: created.id,
        name: created.name,
        description: created.description,
        isSystem: created.isSystem,
        sortKey: created.sortKey,
        color: created.color,
        icon: created.icon,
      }),
    });

    return created;
  });
}

export async function listLifeAreas(
  deps: UseCaseDeps,
  userId: string,
  query?: Partial<LifeAreaQuery>,
): Promise<readonly LifeArea[]> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(lifeAreaQuerySchema, query ?? {});

  return uow.execute((repos) => repos.lifeAreas.list(validUserId, parsed));
}

export async function getLifeArea(
  deps: UseCaseDeps,
  userId: string,
  id: string,
): Promise<LifeArea> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);

  return uow.execute(async (repos) => {
    const found = await repos.lifeAreas.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!found) {
      throw NotFoundError.forEntity("life_area", validId);
    }
    return found;
  });
}

export async function updateLifeArea(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: UpdateLifeAreaInput,
): Promise<LifeArea> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(updateLifeAreaSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.lifeAreas.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("life_area", validId);
    }
    assertNotDeleted(existing, "life_area", validId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "life_area",
      id: validId,
    });

    if (parsed.name !== undefined) {
      const conflict = await repos.lifeAreas.findActiveByNameLower(
        validUserId,
        parsed.name.toLowerCase(),
      );
      if (conflict && conflict.id !== validId) {
        throw ConflictError.nameConflict(
          `An active life area named '${parsed.name}' already exists`,
          { entityType: "life_area", conflictingId: conflict.id },
        );
      }
    }

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const updated = await repos.lifeAreas.update(validUserId, validId, {
      ...(parsed.name !== undefined ? { name: parsed.name } : {}),
      ...(parsed.description !== undefined
        ? { description: parsed.description }
        : {}),
      ...(parsed.color !== undefined ? { color: parsed.color } : {}),
      ...(parsed.icon !== undefined ? { icon: parsed.icon } : {}),
      ...(parsed.sortKey !== undefined ? { sortKey: parsed.sortKey } : {}),
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "life_area",
      entityId: updated.id,
      operationKind: "update",
      entityRevision: updated.serverRevision,
      payload: serializeForChangeLog({
        name: parsed.name,
        description: parsed.description,
        color: parsed.color,
        icon: parsed.icon,
        sortKey: parsed.sortKey,
      }),
    });

    return updated;
  });
}

export async function archiveLifeArea(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<LifeArea> {
  return executeArchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "life_area",
    getRepo: (repos) => repos.lifeAreas,
  });
}

export async function unarchiveLifeArea(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<LifeArea> {
  return executeUnarchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "life_area",
    getRepo: (repos) => repos.lifeAreas,
  });
}

export async function softDeleteLifeArea(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<LifeArea> {
  return executeSoftDeleteEntity({
    deps,
    userId,
    id,
    input,
    entityType: "life_area",
    getRepo: (repos) => repos.lifeAreas,
  });
}

export async function restoreLifeArea(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<LifeArea> {
  return executeRestoreEntity({
    deps,
    userId,
    id,
    input,
    entityType: "life_area",
    getRepo: (repos) => repos.lifeAreas,
    beforeRestore: async (repos, existing) => {
      const conflict = await repos.lifeAreas.findActiveByNameLower(
        existing.userId,
        existing.name.toLowerCase(),
      );
      if (conflict && conflict.id !== existing.id) {
        throw ConflictError.nameConflict(
          `Cannot restore life area '${existing.name}' because an active life area with the same name already exists`,
          { entityType: "life_area", conflictingId: conflict.id },
        );
      }
    },
  });
}
