import { type Tag, createTagEntity } from "../../../domain/entities";
import { ConflictError, NotFoundError } from "../../../domain/errors";
import {
  assertNotDeleted,
  assertRevisionMatch,
  computeNextRevision,
} from "../../../domain/policies";
import {
  type CreateTagInput,
  type RevisionActionInput,
  type TagQuery,
  type UpdateTagInput,
  createTagSchema,
  tagQuerySchema,
  updateTagSchema,
} from "../../../shared/contracts";
import type { UseCaseDeps } from "../../ports";
import {
  executeRestoreEntity,
  executeSoftDeleteEntity,
  parseInput,
  requireEntityId,
  requireUserId,
  resolveDeps,
  serializeForChangeLog,
} from "../_shared/helpers";

export async function createTag(
  deps: UseCaseDeps,
  userId: string,
  input: CreateTagInput,
): Promise<Tag> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(createTagSchema, input);

  return uow.execute(async (repos) => {
    const conflict = await repos.tags.findActiveByNameLower(
      validUserId,
      parsed.name.toLowerCase(),
    );
    if (conflict) {
      throw ConflictError.nameConflict(
        `An active tag named '${parsed.name}' already exists`,
        { entityType: "tag", conflictingId: conflict.id },
      );
    }

    const entity = createTagEntity({
      id: idGenerator(),
      userId: validUserId,
      name: parsed.name,
      color: parsed.color ?? null,
      now: now(),
    });

    const created = await repos.tags.create(entity);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "tag",
      entityId: created.id,
      operationKind: "create",
      entityRevision: created.serverRevision,
      payload: serializeForChangeLog({
        id: created.id,
        name: created.name,
        color: created.color,
      }),
    });

    return created;
  });
}

export async function listTags(
  deps: UseCaseDeps,
  userId: string,
  query?: Partial<TagQuery>,
): Promise<readonly Tag[]> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(tagQuerySchema, query ?? {});

  return uow.execute((repos) => repos.tags.list(validUserId, parsed));
}

export async function getTag(
  deps: UseCaseDeps,
  userId: string,
  id: string,
): Promise<Tag> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);

  return uow.execute(async (repos) => {
    const found = await repos.tags.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!found) {
      throw NotFoundError.forEntity("tag", validId);
    }
    return found;
  });
}

export async function updateTag(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: UpdateTagInput,
): Promise<Tag> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(updateTagSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.tags.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("tag", validId);
    }
    assertNotDeleted(existing, "tag", validId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "tag",
      id: validId,
    });

    if (parsed.name !== undefined) {
      const conflict = await repos.tags.findActiveByNameLower(
        validUserId,
        parsed.name.toLowerCase(),
      );
      if (conflict && conflict.id !== validId) {
        throw ConflictError.nameConflict(
          `An active tag named '${parsed.name}' already exists`,
          { entityType: "tag", conflictingId: conflict.id },
        );
      }
    }

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const updated = await repos.tags.update(validUserId, validId, {
      ...(parsed.name !== undefined ? { name: parsed.name } : {}),
      ...(parsed.color !== undefined ? { color: parsed.color } : {}),
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "tag",
      entityId: updated.id,
      operationKind: "update",
      entityRevision: updated.serverRevision,
      payload: serializeForChangeLog({
        name: parsed.name,
        color: parsed.color,
      }),
    });

    return updated;
  });
}

export async function softDeleteTag(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Tag> {
  return executeSoftDeleteEntity({
    deps,
    userId,
    id,
    input,
    entityType: "tag",
    getRepo: (repos) => repos.tags,
  });
}

export async function restoreTag(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Tag> {
  return executeRestoreEntity({
    deps,
    userId,
    id,
    input,
    entityType: "tag",
    getRepo: (repos) => repos.tags,
    beforeRestore: async (repos, existing) => {
      const conflict = await repos.tags.findActiveByNameLower(
        existing.userId,
        existing.name.toLowerCase(),
      );
      if (conflict && conflict.id !== existing.id) {
        throw ConflictError.nameConflict(
          `Cannot restore tag '${existing.name}' because an active tag with the same name already exists`,
          { entityType: "tag", conflictingId: conflict.id },
        );
      }
    },
  });
}
