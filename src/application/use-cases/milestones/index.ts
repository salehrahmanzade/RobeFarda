import {
  type Milestone,
  assertManualProgressRange,
  assertMilestoneHybridWeight,
  assertPositiveWeight,
  createMilestoneEntity,
} from "../../../domain/entities";
import { NotFoundError } from "../../../domain/errors";
import {
  type ProgressGraphSnapshot,
  type ProgressResult,
  ProgressEngine,
  assertNotDeleted,
  assertRevisionMatch,
  computeNextRevision,
} from "../../../domain/policies";
import {
  type CreateMilestoneInput,
  type MilestoneQuery,
  type RevisionActionInput,
  type UpdateMilestoneInput,
  createMilestoneSchema,
  milestoneQuerySchema,
  updateMilestoneSchema,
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

export interface MilestoneWithProgress extends Milestone {
  readonly progress: ProgressResult;
}

function mergeMilestonesIntoSnapshot(
  snapshot: ProgressGraphSnapshot,
  milestones: readonly Milestone[],
): ProgressGraphSnapshot {
  const existingIds = new Set((snapshot.milestones ?? []).map((m) => m.id));
  const missing = milestones.filter((m) => !existingIds.has(m.id));
  if (missing.length === 0) {
    return snapshot;
  }
  return {
    ...snapshot,
    milestones: [...(snapshot.milestones ?? []), ...missing],
  };
}

export async function createMilestone(
  deps: UseCaseDeps,
  userId: string,
  input: CreateMilestoneInput,
): Promise<Milestone> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);

  const normalizedInput: CreateMilestoneInput =
    input.completionMode === "hybrid" && input.manualWeight === undefined
      ? { ...input, manualWeight: 50 }
      : input;

  const parsed = parseInput(createMilestoneSchema, normalizedInput);

  return uow.execute(async (repos) => {
    const owningRoadmap = await repos.roadmaps.findById(
      validUserId,
      parsed.roadmapId,
      { includeDeleted: false },
    );
    if (!owningRoadmap) {
      throw NotFoundError.forEntity("roadmap", parsed.roadmapId);
    }

    const existingList = await repos.milestones.list(validUserId, {
      roadmapId: parsed.roadmapId,
      includeArchived: true,
      includeDeleted: false,
    });
    const sortKey = resolveNextSortKey(
      parsed.sortKey,
      existingList.map((item) => item.sortKey),
    );

    const entity = createMilestoneEntity({
      id: idGenerator(),
      userId: validUserId,
      roadmapId: parsed.roadmapId,
      title: parsed.title,
      description: parsed.description ?? null,
      sortKey,
      weight: parsed.weight ?? null,
      completionMode: parsed.completionMode,
      manualProgress: parsed.manualProgress ?? null,
      manualWeight: parsed.manualWeight ?? null,
      status: parsed.status,
      targetAt: parsed.targetAt ?? null,
      now: now(),
    });

    const created = await repos.milestones.create(entity);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "milestone",
      entityId: created.id,
      relatedEntityId: created.roadmapId,
      operationKind: "create",
      entityRevision: created.serverRevision,
      payload: serializeForChangeLog({
        id: created.id,
        roadmapId: created.roadmapId,
        title: created.title,
        description: created.description,
        sortKey: created.sortKey,
        weight: created.weight,
        completionMode: created.completionMode,
        manualProgress: created.manualProgress,
        manualWeight: created.manualWeight,
        status: created.status,
        targetAt: created.targetAt,
      }),
    });

    return created;
  });
}

export async function listMilestones(
  deps: UseCaseDeps,
  userId: string,
  query?: Partial<MilestoneQuery>,
): Promise<readonly MilestoneWithProgress[]> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(milestoneQuerySchema, query ?? {});

  return uow.execute(async (repos) => {
    const items = await repos.milestones.list(validUserId, parsed);
    if (items.length === 0) {
      return [];
    }
    const baseSnapshot = await repos.progressReader.loadSnapshot(validUserId);
    const snapshot = mergeMilestonesIntoSnapshot(baseSnapshot, items);
    const calculatedAt = now();

    const progress = ProgressEngine.forSnapshot(snapshot, calculatedAt);
    return items.map((milestone) => ({
      ...milestone,
      progress: progress.milestone(milestone.id),
    }));
  });
}

export async function getMilestone(
  deps: UseCaseDeps,
  userId: string,
  id: string,
): Promise<MilestoneWithProgress> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);

  return uow.execute(async (repos) => {
    const found = await repos.milestones.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!found) {
      throw NotFoundError.forEntity("milestone", validId);
    }
    const baseSnapshot = await repos.progressReader.loadSnapshot(validUserId);
    const snapshot = mergeMilestonesIntoSnapshot(baseSnapshot, [found]);
    const progress = ProgressEngine.calculateMilestoneProgress(
      snapshot,
      found.id,
      now(),
    );

    return {
      ...found,
      progress,
    };
  });
}

export async function updateMilestone(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: UpdateMilestoneInput,
): Promise<Milestone> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(updateMilestoneSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.milestones.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("milestone", validId);
    }
    assertNotDeleted(existing, "milestone", validId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "milestone",
      id: validId,
    });

    if (
      parsed.roadmapId !== undefined &&
      parsed.roadmapId !== existing.roadmapId
    ) {
      const targetRoadmap = await repos.roadmaps.findById(
        validUserId,
        parsed.roadmapId,
        { includeDeleted: false },
      );
      if (!targetRoadmap) {
        throw NotFoundError.forEntity("roadmap", parsed.roadmapId);
      }
    }

    const nextCompletionMode =
      parsed.completionMode ?? existing.completionMode;
    const defaultedManualWeight =
      parsed.manualWeight === undefined &&
      nextCompletionMode === "hybrid" &&
      existing.manualWeight === null
        ? 50
        : parsed.manualWeight;
    const nextManualWeight =
      defaultedManualWeight !== undefined
        ? defaultedManualWeight
        : existing.manualWeight;

    assertPositiveWeight(parsed.weight);
    assertManualProgressRange(parsed.manualProgress);
    assertMilestoneHybridWeight(nextCompletionMode, nextManualWeight);

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const updated = await repos.milestones.update(validUserId, validId, {
      ...(parsed.roadmapId !== undefined
        ? { roadmapId: parsed.roadmapId }
        : {}),
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined
        ? { description: parsed.description }
        : {}),
      ...(parsed.sortKey !== undefined ? { sortKey: parsed.sortKey } : {}),
      ...(parsed.weight !== undefined ? { weight: parsed.weight } : {}),
      ...(parsed.completionMode !== undefined
        ? { completionMode: parsed.completionMode }
        : {}),
      ...(parsed.manualProgress !== undefined
        ? { manualProgress: parsed.manualProgress }
        : {}),
      ...(defaultedManualWeight !== undefined
        ? { manualWeight: defaultedManualWeight }
        : {}),
      ...(parsed.status !== undefined ? { status: parsed.status } : {}),
      ...(parsed.targetAt !== undefined ? { targetAt: parsed.targetAt } : {}),
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "milestone",
      entityId: updated.id,
      relatedEntityId: updated.roadmapId,
      operationKind: "update",
      entityRevision: updated.serverRevision,
      payload: serializeForChangeLog({
        roadmapId: parsed.roadmapId,
        title: parsed.title,
        description: parsed.description,
        sortKey: parsed.sortKey,
        weight: parsed.weight,
        completionMode: parsed.completionMode,
        manualProgress: parsed.manualProgress,
        manualWeight: defaultedManualWeight,
        status: parsed.status,
        targetAt: parsed.targetAt,
      }),
    });

    return updated;
  });
}

export async function archiveMilestone(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Milestone> {
  return executeArchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "milestone",
    getRepo: (repos) => repos.milestones,
    getRelatedEntityId: (entity) => entity.roadmapId,
  });
}

export async function unarchiveMilestone(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Milestone> {
  return executeUnarchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "milestone",
    getRepo: (repos) => repos.milestones,
    getRelatedEntityId: (entity) => entity.roadmapId,
  });
}

export async function softDeleteMilestone(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Milestone> {
  return executeSoftDeleteEntity({
    deps,
    userId,
    id,
    input,
    entityType: "milestone",
    getRepo: (repos) => repos.milestones,
    getRelatedEntityId: (entity) => entity.roadmapId,
  });
}

export async function restoreMilestone(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Milestone> {
  return executeRestoreEntity({
    deps,
    userId,
    id,
    input,
    entityType: "milestone",
    getRepo: (repos) => repos.milestones,
    getRelatedEntityId: (entity) => entity.roadmapId,
  });
}
