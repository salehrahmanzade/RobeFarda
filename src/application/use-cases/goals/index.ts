import {
  type Goal,
  assertManualProgressRange,
  assertValidDateRange,
  createGoalEntity,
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
  type CreateGoalInput,
  type GoalQuery,
  type RevisionActionInput,
  type UpdateGoalInput,
  createGoalSchema,
  goalQuerySchema,
  updateGoalSchema,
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

export interface GoalWithProgress extends Goal {
  readonly progress: ProgressResult;
}

function mergeGoalsIntoSnapshot(
  snapshot: ProgressGraphSnapshot,
  goals: readonly Goal[],
): ProgressGraphSnapshot {
  const existingIds = new Set((snapshot.goals ?? []).map((g) => g.id));
  const missing = goals.filter((g) => !existingIds.has(g.id));
  if (missing.length === 0) {
    return snapshot;
  }
  return {
    ...snapshot,
    goals: [...(snapshot.goals ?? []), ...missing],
  };
}

export async function createGoal(
  deps: UseCaseDeps,
  userId: string,
  input: CreateGoalInput,
): Promise<Goal> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(createGoalSchema, input);

  return uow.execute(async (repos) => {
    const existingList = await repos.goals.list(validUserId, {
      includeArchived: true,
      includeDeleted: false,
    });
    const sortKey = resolveNextSortKey(
      parsed.sortKey,
      existingList.map((item) => item.sortKey),
    );

    const entity = createGoalEntity({
      id: idGenerator(),
      userId: validUserId,
      title: parsed.title,
      description: parsed.description ?? null,
      why: parsed.why ?? null,
      imageAttachmentId: parsed.imageAttachmentId ?? null,
      startAt: parsed.startAt ?? null,
      targetAt: parsed.targetAt ?? null,
      progressMode: parsed.progressMode,
      manualProgress: parsed.manualProgress ?? null,
      status: parsed.status,
      sortKey,
      now: now(),
    });

    const created = await repos.goals.create(entity);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "goal",
      entityId: created.id,
      operationKind: "create",
      entityRevision: created.serverRevision,
      payload: serializeForChangeLog({
        id: created.id,
        title: created.title,
        description: created.description,
        why: created.why,
        startAt: created.startAt,
        targetAt: created.targetAt,
        progressMode: created.progressMode,
        manualProgress: created.manualProgress,
        status: created.status,
        sortKey: created.sortKey,
      }),
    });

    const initialLinks = [
      ["goal_life_areas", parsed.lifeAreaId],
      ["goal_visions", parsed.visionId],
    ] as const;
    for (const [relationKind, targetId] of initialLinks) {
      if (!targetId) continue;
      const link = await repos.relations.link({
        userId: validUserId, relationKind, sourceId: created.id, targetId,
        weight: null, now: created.createdAt,
      });
      await repos.changeLog.append({
        userId: validUserId, entityType: relationKind, entityId: created.id,
        relatedEntityId: targetId, operationKind: "link", entityRevision: link.serverRevision,
        payload: { relationKind, sourceId: created.id, targetId, weight: null },
      });
    }
    return created;
  });
}

export async function listGoals(
  deps: UseCaseDeps,
  userId: string,
  query?: Partial<GoalQuery>,
): Promise<readonly GoalWithProgress[]> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(goalQuerySchema, query ?? {});

  return uow.execute(async (repos) => {
    const items = await repos.goals.list(validUserId, parsed);
    if (items.length === 0) {
      return [];
    }
    const baseSnapshot = await repos.progressReader.loadSnapshot(validUserId);
    const snapshot = mergeGoalsIntoSnapshot(baseSnapshot, items);
    const calculatedAt = now();

    const progress = ProgressEngine.forSnapshot(snapshot, calculatedAt);
    return items.map((goal) => ({
      ...goal,
      progress: progress.goal(goal.id),
    }));
  });
}

export async function getGoal(
  deps: UseCaseDeps,
  userId: string,
  id: string,
): Promise<GoalWithProgress> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);

  return uow.execute(async (repos) => {
    const found = await repos.goals.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!found) {
      throw NotFoundError.forEntity("goal", validId);
    }
    const baseSnapshot = await repos.progressReader.loadSnapshot(validUserId);
    const snapshot = mergeGoalsIntoSnapshot(baseSnapshot, [found]);
    const progress = ProgressEngine.calculateGoalProgress(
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

export async function updateGoal(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: UpdateGoalInput,
): Promise<Goal> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(updateGoalSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.goals.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("goal", validId);
    }
    assertNotDeleted(existing, "goal", validId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "goal",
      id: validId,
    });

    const nextStartAt =
      parsed.startAt !== undefined ? parsed.startAt : existing.startAt;
    const nextTargetAt =
      parsed.targetAt !== undefined ? parsed.targetAt : existing.targetAt;
    assertValidDateRange(nextStartAt, nextTargetAt);
    assertManualProgressRange(parsed.manualProgress);

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const updated = await repos.goals.update(validUserId, validId, {
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined
        ? { description: parsed.description }
        : {}),
      ...(parsed.why !== undefined ? { why: parsed.why } : {}),
      ...(parsed.imageAttachmentId !== undefined
        ? { imageAttachmentId: parsed.imageAttachmentId }
        : {}),
      ...(parsed.startAt !== undefined ? { startAt: parsed.startAt } : {}),
      ...(parsed.targetAt !== undefined ? { targetAt: parsed.targetAt } : {}),
      ...(parsed.progressMode !== undefined
        ? { progressMode: parsed.progressMode }
        : {}),
      ...(parsed.manualProgress !== undefined
        ? { manualProgress: parsed.manualProgress }
        : {}),
      ...(parsed.status !== undefined ? { status: parsed.status } : {}),
      ...(parsed.sortKey !== undefined ? { sortKey: parsed.sortKey } : {}),
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "goal",
      entityId: updated.id,
      operationKind: "update",
      entityRevision: updated.serverRevision,
      payload: serializeForChangeLog({
        title: parsed.title,
        description: parsed.description,
        why: parsed.why,
        imageAttachmentId: parsed.imageAttachmentId,
        startAt: parsed.startAt,
        targetAt: parsed.targetAt,
        progressMode: parsed.progressMode,
        manualProgress: parsed.manualProgress,
        status: parsed.status,
        sortKey: parsed.sortKey,
      }),
    });

    return updated;
  });
}

export async function archiveGoal(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Goal> {
  return executeArchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "goal",
    getRepo: (repos) => repos.goals,
  });
}

export async function unarchiveGoal(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Goal> {
  return executeUnarchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "goal",
    getRepo: (repos) => repos.goals,
  });
}

export async function softDeleteGoal(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Goal> {
  return executeSoftDeleteEntity({
    deps,
    userId,
    id,
    input,
    entityType: "goal",
    getRepo: (repos) => repos.goals,
  });
}

export async function restoreGoal(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Goal> {
  return executeRestoreEntity({
    deps,
    userId,
    id,
    input,
    entityType: "goal",
    getRepo: (repos) => repos.goals,
  });
}
