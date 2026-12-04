import {
  type ActivityStep,
  createActivityStepEntity,
} from "../../../domain/entities";
import { NotFoundError } from "../../../domain/errors";
import {
  assertNotDeleted,
  assertRevisionMatch,
  computeNextRevision,
} from "../../../domain/policies";
import {
  type CreateActivityStepInput,
  type RevisionActionInput,
  type UpdateActivityStepInput,
  createActivityStepSchema,
  updateActivityStepSchema,
} from "../../../shared/contracts";
import type { FindByIdOptions, UseCaseDeps } from "../../ports";
import {
  executeRestoreEntity,
  executeSoftDeleteEntity,
  parseInput,
  requireEntityId,
  requireUserId,
  resolveDeps,
  resolveNextSortKey,
  serializeForChangeLog,
} from "../_shared/helpers";

export async function createActivityStep(
  deps: UseCaseDeps,
  userId: string,
  activityId: string,
  input: CreateActivityStepInput,
): Promise<ActivityStep> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validActivityId = requireEntityId(activityId, "activityId");
  const parsed = parseInput(createActivityStepSchema, input);

  return uow.execute(async (repos) => {
    const parentActivity = await repos.activities.findById(
      validUserId,
      validActivityId,
      { includeDeleted: false },
    );
    if (!parentActivity) {
      throw NotFoundError.forEntity("activity", validActivityId);
    }

    const existingSteps = await repos.activitySteps.listByActivity(
      validUserId,
      validActivityId,
      { includeDeleted: false },
    );
    const sortKey = resolveNextSortKey(
      parsed.sortKey,
      existingSteps.map((step) => step.sortKey),
    );

    const entity = createActivityStepEntity({
      id: idGenerator(),
      userId: validUserId,
      activityId: validActivityId,
      title: parsed.title,
      isCompleted: parsed.isCompleted,
      sortKey,
      now: now(),
    });

    const created = await repos.activitySteps.create(entity);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "activity_step",
      entityId: created.id,
      relatedEntityId: validActivityId,
      operationKind: "create",
      entityRevision: created.serverRevision,
      payload: serializeForChangeLog({
        id: created.id,
        activityId: created.activityId,
        title: created.title,
        isCompleted: created.isCompleted,
        sortKey: created.sortKey,
      }),
    });

    return created;
  });
}

export async function listActivitySteps(
  deps: UseCaseDeps,
  userId: string,
  activityId: string,
  options?: FindByIdOptions,
): Promise<readonly ActivityStep[]> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validActivityId = requireEntityId(activityId, "activityId");

  return uow.execute(async (repos) => {
    const parentActivity = await repos.activities.findById(
      validUserId,
      validActivityId,
      { includeDeleted: false },
    );
    if (!parentActivity) {
      throw NotFoundError.forEntity("activity", validActivityId);
    }
    return repos.activitySteps.listByActivity(
      validUserId,
      validActivityId,
      options,
    );
  });
}

export async function updateActivityStep(
  deps: UseCaseDeps,
  userId: string,
  stepId: string,
  input: UpdateActivityStepInput,
): Promise<ActivityStep> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validStepId = requireEntityId(stepId, "stepId");
  const parsed = parseInput(updateActivityStepSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.activitySteps.findById(
      validUserId,
      validStepId,
      { includeDeleted: false },
    );
    if (!existing) {
      throw NotFoundError.forEntity("activity_step", validStepId);
    }
    assertNotDeleted(existing, "activity_step", validStepId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "activity_step",
      id: validStepId,
    });

    const parentActivity = await repos.activities.findById(
      validUserId,
      existing.activityId,
      { includeDeleted: false },
    );
    if (!parentActivity) {
      throw NotFoundError.forEntity("activity", existing.activityId);
    }

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const updated = await repos.activitySteps.update(validUserId, validStepId, {
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.isCompleted !== undefined
        ? { isCompleted: parsed.isCompleted }
        : {}),
      ...(parsed.sortKey !== undefined ? { sortKey: parsed.sortKey } : {}),
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "activity_step",
      entityId: updated.id,
      relatedEntityId: updated.activityId,
      operationKind: "update",
      entityRevision: updated.serverRevision,
      payload: serializeForChangeLog({
        title: parsed.title,
        isCompleted: parsed.isCompleted,
        sortKey: parsed.sortKey,
      }),
    });

    return updated;
  });
}

export async function softDeleteActivityStep(
  deps: UseCaseDeps,
  userId: string,
  stepId: string,
  input?: RevisionActionInput,
): Promise<ActivityStep> {
  return executeSoftDeleteEntity({
    deps,
    userId,
    id: stepId,
    input,
    entityType: "activity_step",
    getRepo: (repos) => repos.activitySteps,
    getRelatedEntityId: (entity) => entity.activityId,
  });
}

export async function restoreActivityStep(
  deps: UseCaseDeps,
  userId: string,
  stepId: string,
  input?: RevisionActionInput,
): Promise<ActivityStep> {
  return executeRestoreEntity({
    deps,
    userId,
    id: stepId,
    input,
    entityType: "activity_step",
    getRepo: (repos) => repos.activitySteps,
    getRelatedEntityId: (entity) => entity.activityId,
    beforeRestore: async (repos, existing) => {
      const parentActivity = await repos.activities.findById(
        existing.userId,
        existing.activityId,
        { includeDeleted: false },
      );
      if (!parentActivity) {
        throw NotFoundError.forEntity("activity", existing.activityId);
      }
    },
  });
}
