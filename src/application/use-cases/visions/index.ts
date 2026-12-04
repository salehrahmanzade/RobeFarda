import { type Vision, createVisionEntity } from "../../../domain/entities";
import { NotFoundError } from "../../../domain/errors";
import {
  assertNotDeleted,
  assertRevisionMatch,
  computeNextRevision,
} from "../../../domain/policies";
import {
  type CreateVisionInput,
  type RevisionActionInput,
  type UpdateVisionInput,
  type VisionQuery,
  createVisionSchema,
  updateVisionSchema,
  visionQuerySchema,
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

export async function createVision(
  deps: UseCaseDeps,
  userId: string,
  input: CreateVisionInput,
): Promise<Vision> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(createVisionSchema, input);

  return uow.execute(async (repos) => {
    const existingList = await repos.visions.list(validUserId, {
      includeArchived: true,
      includeDeleted: false,
    });
    const sortKey = resolveNextSortKey(
      parsed.sortKey,
      existingList.map((item) => item.sortKey),
    );

    const entity = createVisionEntity({
      id: idGenerator(),
      userId: validUserId,
      title: parsed.title,
      description: parsed.description ?? null,
      imageAttachmentId: parsed.imageAttachmentId ?? null,
      externalUrl: parsed.externalUrl ?? null,
      sortKey,
      now: now(),
    });

    const created = await repos.visions.create(entity);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "vision",
      entityId: created.id,
      operationKind: "create",
      entityRevision: created.serverRevision,
      payload: serializeForChangeLog({
        id: created.id,
        title: created.title,
        description: created.description,
        imageAttachmentId: created.imageAttachmentId,
        externalUrl: created.externalUrl,
        sortKey: created.sortKey,
      }),
    });

    return created;
  });
}

export async function listVisions(
  deps: UseCaseDeps,
  userId: string,
  query?: Partial<VisionQuery>,
): Promise<readonly Vision[]> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(visionQuerySchema, query ?? {});

  return uow.execute((repos) => repos.visions.list(validUserId, parsed));
}

export async function getVision(
  deps: UseCaseDeps,
  userId: string,
  id: string,
): Promise<Vision> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);

  return uow.execute(async (repos) => {
    const found = await repos.visions.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!found) {
      throw NotFoundError.forEntity("vision", validId);
    }
    return found;
  });
}

export async function updateVision(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: UpdateVisionInput,
): Promise<Vision> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(updateVisionSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.visions.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("vision", validId);
    }
    assertNotDeleted(existing, "vision", validId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "vision",
      id: validId,
    });

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const updated = await repos.visions.update(validUserId, validId, {
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined
        ? { description: parsed.description }
        : {}),
      ...(parsed.imageAttachmentId !== undefined
        ? { imageAttachmentId: parsed.imageAttachmentId }
        : {}),
      ...(parsed.externalUrl !== undefined
        ? { externalUrl: parsed.externalUrl }
        : {}),
      ...(parsed.sortKey !== undefined ? { sortKey: parsed.sortKey } : {}),
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "vision",
      entityId: updated.id,
      operationKind: "update",
      entityRevision: updated.serverRevision,
      payload: serializeForChangeLog({
        title: parsed.title,
        description: parsed.description,
        imageAttachmentId: parsed.imageAttachmentId,
        externalUrl: parsed.externalUrl,
        sortKey: parsed.sortKey,
      }),
    });

    return updated;
  });
}

export async function archiveVision(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Vision> {
  return executeArchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "vision",
    getRepo: (repos) => repos.visions,
  });
}

export async function unarchiveVision(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Vision> {
  return executeUnarchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "vision",
    getRepo: (repos) => repos.visions,
  });
}

export async function softDeleteVision(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Vision> {
  return executeSoftDeleteEntity({
    deps,
    userId,
    id,
    input,
    entityType: "vision",
    getRepo: (repos) => repos.visions,
  });
}

export async function restoreVision(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Vision> {
  return executeRestoreEntity({
    deps,
    userId,
    id,
    input,
    entityType: "vision",
    getRepo: (repos) => repos.visions,
  });
}
