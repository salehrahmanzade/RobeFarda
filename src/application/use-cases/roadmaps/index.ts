import {
  type Roadmap,
  assertManualProgressRange,
  assertPositiveWeight,
  assertValidDateRange,
  createRoadmapEntity,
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
  type CreateRoadmapInput,
  type RevisionActionInput,
  type RoadmapQuery,
  type UpdateRoadmapInput,
  createRoadmapSchema,
  roadmapQuerySchema,
  updateRoadmapSchema,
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

export interface RoadmapWithProgress extends Roadmap {
  readonly progress: ProgressResult;
}

function mergeRoadmapsIntoSnapshot(
  snapshot: ProgressGraphSnapshot,
  roadmaps: readonly Roadmap[],
): ProgressGraphSnapshot {
  const existingIds = new Set((snapshot.roadmaps ?? []).map((r) => r.id));
  const missing = roadmaps.filter((r) => !existingIds.has(r.id));
  if (missing.length === 0) {
    return snapshot;
  }
  return {
    ...snapshot,
    roadmaps: [...(snapshot.roadmaps ?? []), ...missing],
  };
}

export async function createRoadmap(
  deps: UseCaseDeps,
  userId: string,
  input: CreateRoadmapInput,
): Promise<Roadmap> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(createRoadmapSchema, input);

  return uow.execute(async (repos) => {
    const owningGoal = await repos.goals.findById(validUserId, parsed.goalId, {
      includeDeleted: false,
    });
    if (!owningGoal) {
      throw NotFoundError.forEntity("goal", parsed.goalId);
    }

    const existingList = await repos.roadmaps.list(validUserId, {
      goalId: parsed.goalId,
      includeArchived: true,
      includeDeleted: false,
    });
    const sortKey = resolveNextSortKey(
      parsed.sortKey,
      existingList.map((item) => item.sortKey),
    );

    const entity = createRoadmapEntity({
      id: idGenerator(),
      userId: validUserId,
      goalId: parsed.goalId,
      title: parsed.title,
      description: parsed.description ?? null,
      sortKey,
      weight: parsed.weight ?? null,
      progressMode: parsed.progressMode,
      manualProgress: parsed.manualProgress ?? null,
      status: parsed.status,
      startAt: parsed.startAt ?? null,
      targetAt: parsed.targetAt ?? null,
      now: now(),
    });

    const created = await repos.roadmaps.create(entity);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "roadmap",
      entityId: created.id,
      relatedEntityId: created.goalId,
      operationKind: "create",
      entityRevision: created.serverRevision,
      payload: serializeForChangeLog({
        id: created.id,
        goalId: created.goalId,
        title: created.title,
        description: created.description,
        sortKey: created.sortKey,
        weight: created.weight,
        progressMode: created.progressMode,
        manualProgress: created.manualProgress,
        status: created.status,
        startAt: created.startAt,
        targetAt: created.targetAt,
      }),
    });

    return created;
  });
}

export async function listRoadmaps(
  deps: UseCaseDeps,
  userId: string,
  query?: Partial<RoadmapQuery>,
): Promise<readonly RoadmapWithProgress[]> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(roadmapQuerySchema, query ?? {});

  return uow.execute(async (repos) => {
    const items = await repos.roadmaps.list(validUserId, parsed);
    if (items.length === 0) {
      return [];
    }
    const baseSnapshot = await repos.progressReader.loadSnapshot(validUserId);
    const snapshot = mergeRoadmapsIntoSnapshot(baseSnapshot, items);
    const calculatedAt = now();

    const progress = ProgressEngine.forSnapshot(snapshot, calculatedAt);
    return items.map((roadmap) => ({
      ...roadmap,
      progress: progress.roadmap(roadmap.id),
    }));
  });
}

export async function getRoadmap(
  deps: UseCaseDeps,
  userId: string,
  id: string,
): Promise<RoadmapWithProgress> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);

  return uow.execute(async (repos) => {
    const found = await repos.roadmaps.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!found) {
      throw NotFoundError.forEntity("roadmap", validId);
    }
    const baseSnapshot = await repos.progressReader.loadSnapshot(validUserId);
    const snapshot = mergeRoadmapsIntoSnapshot(baseSnapshot, [found]);
    const progress = ProgressEngine.calculateRoadmapProgress(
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

export async function updateRoadmap(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: UpdateRoadmapInput,
): Promise<Roadmap> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(updateRoadmapSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.roadmaps.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("roadmap", validId);
    }
    assertNotDeleted(existing, "roadmap", validId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "roadmap",
      id: validId,
    });

    if (parsed.goalId !== undefined && parsed.goalId !== existing.goalId) {
      const targetGoal = await repos.goals.findById(validUserId, parsed.goalId, {
        includeDeleted: false,
      });
      if (!targetGoal) {
        throw NotFoundError.forEntity("goal", parsed.goalId);
      }
    }

    const nextStartAt =
      parsed.startAt !== undefined ? parsed.startAt : existing.startAt;
    const nextTargetAt =
      parsed.targetAt !== undefined ? parsed.targetAt : existing.targetAt;
    assertValidDateRange(nextStartAt, nextTargetAt);
    assertPositiveWeight(parsed.weight);
    assertManualProgressRange(parsed.manualProgress);

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const updated = await repos.roadmaps.update(validUserId, validId, {
      ...(parsed.goalId !== undefined ? { goalId: parsed.goalId } : {}),
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined
        ? { description: parsed.description }
        : {}),
      ...(parsed.sortKey !== undefined ? { sortKey: parsed.sortKey } : {}),
      ...(parsed.weight !== undefined ? { weight: parsed.weight } : {}),
      ...(parsed.progressMode !== undefined
        ? { progressMode: parsed.progressMode }
        : {}),
      ...(parsed.manualProgress !== undefined
        ? { manualProgress: parsed.manualProgress }
        : {}),
      ...(parsed.status !== undefined ? { status: parsed.status } : {}),
      ...(parsed.startAt !== undefined ? { startAt: parsed.startAt } : {}),
      ...(parsed.targetAt !== undefined ? { targetAt: parsed.targetAt } : {}),
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "roadmap",
      entityId: updated.id,
      relatedEntityId: updated.goalId,
      operationKind: "update",
      entityRevision: updated.serverRevision,
      payload: serializeForChangeLog({
        goalId: parsed.goalId,
        title: parsed.title,
        description: parsed.description,
        sortKey: parsed.sortKey,
        weight: parsed.weight,
        progressMode: parsed.progressMode,
        manualProgress: parsed.manualProgress,
        status: parsed.status,
        startAt: parsed.startAt,
        targetAt: parsed.targetAt,
      }),
    });

    return updated;
  });
}

export async function archiveRoadmap(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Roadmap> {
  return executeArchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "roadmap",
    getRepo: (repos) => repos.roadmaps,
    getRelatedEntityId: (entity) => entity.goalId,
  });
}

export async function unarchiveRoadmap(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Roadmap> {
  return executeUnarchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "roadmap",
    getRepo: (repos) => repos.roadmaps,
    getRelatedEntityId: (entity) => entity.goalId,
  });
}

export async function softDeleteRoadmap(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Roadmap> {
  return executeSoftDeleteEntity({
    deps,
    userId,
    id,
    input,
    entityType: "roadmap",
    getRepo: (repos) => repos.roadmaps,
    getRelatedEntityId: (entity) => entity.goalId,
  });
}

export async function restoreRoadmap(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Roadmap> {
  return executeRestoreEntity({
    deps,
    userId,
    id,
    input,
    entityType: "roadmap",
    getRepo: (repos) => repos.roadmaps,
    getRelatedEntityId: (entity) => entity.goalId,
  });
}
