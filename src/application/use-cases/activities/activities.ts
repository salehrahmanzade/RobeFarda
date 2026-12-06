import {
  type Activity,
  assertActivityPriority,
  assertHabitCompletionStateAllowed,
  createActivityEntity,
} from "../../../domain/entities";
import { NotFoundError, ValidationError } from "../../../domain/errors";
import {
  RECURRENCE_DELETE_OVERRIDE_FIELD,
  RECURRENCE_OVERRIDABLE_FIELDS,
  assertActivityTypeImmutable,
  assertCanRestore,
  assertNotDeleted,
  assertRevisionMatch,
  buildConvertedActivityDraft,
  computeNextRevision,
  mergeOverriddenFields,
} from "../../../domain/policies";
import {
  type ActivityQuery,
  type ConvertActivityTypeInput,
  type CreateActivityInput,
  type RevisionActionInput,
  type UpdateActivityDto,
  type UpdateActivityInput,
  activityQuerySchema,
  convertActivityTypeSchema,
  createActivitySchema,
  updateActivitySchema,
} from "../../../shared/contracts";
import { assertValidIanaTimeZone } from "../../../shared/date-time";
import type { UseCaseDeps } from "../../ports";
import { writeHabitTargetChanges } from "./habit-targets";
import {
  executeArchiveEntity,
  executeUnarchiveEntity,
  parseInput,
  parseRevisionAction,
  requireEntityId,
  requireUserId,
  resolveDeps,
  resolveNextSortKey,
  serializeForChangeLog,
} from "../_shared/helpers";

export interface ConvertActivityTypeResult {
  readonly previousActivity: Activity;
  readonly createdActivity: Activity;
}

function detectRecurringOverrides(
  existing: Activity,
  parsed: UpdateActivityDto,
): readonly string[] {
  if (existing.recurringGroupId === null) {
    return [];
  }

  const overridden: string[] = [];
  for (const field of RECURRENCE_OVERRIDABLE_FIELDS) {
    switch (field) {
      case "title":
        if (parsed.title !== undefined && parsed.title !== existing.title) {
          overridden.push(field);
        }
        break;
      case "description":
        if (
          parsed.description !== undefined &&
          parsed.description !== existing.description
        ) {
          overridden.push(field);
        }
        break;
      case "scheduledAt":
        if (
          parsed.scheduledAt !== undefined &&
          (parsed.scheduledAt?.getTime() ?? null) !==
            (existing.scheduledAt?.getTime() ?? null)
        ) {
          overridden.push(field);
        }
        break;
      case "dueAt":
        if (
          parsed.dueAt !== undefined &&
          (parsed.dueAt?.getTime() ?? null) !==
            (existing.dueAt?.getTime() ?? null)
        ) {
          overridden.push(field);
        }
        break;
      case "isAllDay":
        if (
          parsed.isAllDay !== undefined &&
          parsed.isAllDay !== existing.isAllDay
        ) {
          overridden.push(field);
        }
        break;
      case "isStarred":
        if (
          parsed.isStarred !== undefined &&
          parsed.isStarred !== existing.isStarred
        ) {
          overridden.push(field);
        }
        break;
      case "priority":
        if (
          parsed.priority !== undefined &&
          parsed.priority !== existing.priority
        ) {
          overridden.push(field);
        }
        break;
      case "estimatedDurationSeconds":
        if (
          parsed.estimatedDurationSeconds !== undefined &&
          parsed.estimatedDurationSeconds !== existing.estimatedDurationSeconds
        ) {
          overridden.push(field);
        }
        break;
      case "completionState":
        // Single-occurrence cancellation detaches; normal open<->completed toggling does not.
        if (
          parsed.completionState === "cancelled" &&
          existing.completionState !== "cancelled"
        ) {
          overridden.push(field);
        }
        break;
    }
  }
  return overridden;
}

export async function createActivity(
  deps: UseCaseDeps,
  userId: string,
  input: CreateActivityInput,
): Promise<Activity> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(createActivitySchema, input);

  return uow.execute(async (repos) => {
    const existingList = await repos.activities.list(validUserId, {
      includeArchived: true,
      includeDeleted: false,
    });
    const sortKey = resolveNextSortKey(
      parsed.sortKey,
      existingList.map((item) => item.sortKey),
    );

    const entity = createActivityEntity({
      id: idGenerator(),
      userId: validUserId,
      type: parsed.type,
      title: parsed.title,
      description: parsed.description ?? null,
      scheduledAt: parsed.scheduledAt ?? null,
      dueAt: parsed.dueAt ?? null,
      plannedForDate: parsed.plannedForDate ?? null,
      isAllDay: parsed.isAllDay,
      isStarred: parsed.isStarred,
      priority: parsed.priority,
      sortKey,
      estimatedDurationSeconds: parsed.estimatedDurationSeconds ?? null,
      completionState: parsed.completionState,
      habitScheduleRule: parsed.habitScheduleRule ?? null,
      habitTimezone: parsed.habitTimezone ?? null,
      habitMeasurement: parsed.habitMeasurement ?? null,
      habitTargetValue: parsed.habitTargetValue ?? null,
      habitTargetUnit: parsed.habitTargetUnit ?? null,
      habitAdviceTime: parsed.habitAdviceTime ?? null,
      now: now(),
    });

    const created = await repos.activities.create(entity);
    const targetChanges = await writeHabitTargetChanges(repos, created, null, created.createdAt, idGenerator);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "activity",
      entityId: created.id,
      operationKind: "create",
      entityRevision: created.serverRevision,
      payload: serializeForChangeLog({
        id: created.id,
        type: created.type,
        title: created.title,
        description: created.description,
        scheduledAt: created.scheduledAt,
        dueAt: created.dueAt,
        plannedForDate: created.plannedForDate,
        isAllDay: created.isAllDay,
        isStarred: created.isStarred,
        priority: created.priority,
        sortKey: created.sortKey,
        estimatedDurationSeconds: created.estimatedDurationSeconds,
        completionState: created.completionState,
        completedAt: created.completedAt,
        habitScheduleRule: created.habitScheduleRule,
        habitTimezone: created.habitTimezone,
        habitMeasurement: created.habitMeasurement,
        habitTargetValue: created.habitTargetValue,
        habitTargetUnit: created.habitTargetUnit,
      }),
    });

    for (const change of targetChanges) await repos.changeLog.append(change);
    return created;
  });
}

export async function listActivities(
  deps: UseCaseDeps,
  userId: string,
  query?: Partial<ActivityQuery>,
): Promise<readonly Activity[]> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(activityQuerySchema, query ?? {});

  return uow.execute((repos) => repos.activities.list(validUserId, parsed));
}

export async function getActivity(
  deps: UseCaseDeps,
  userId: string,
  id: string,
): Promise<Activity> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);

  return uow.execute(async (repos) => {
    const found = await repos.activities.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!found) {
      throw NotFoundError.forEntity("activity", validId);
    }
    return found;
  });
}

export async function updateActivity(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: UpdateActivityInput,
): Promise<Activity> {
  const { uow, now, idGenerator } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(updateActivitySchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.activities.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("activity", validId);
    }
    assertNotDeleted(existing, "activity", validId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "activity",
      id: validId,
    });
    assertActivityTypeImmutable(existing.type, parsed.type);

    if (parsed.completionState !== undefined) {
      assertHabitCompletionStateAllowed(existing.type, parsed.completionState);
    }

    if (parsed.priority !== undefined) {
      assertActivityPriority(parsed.priority);
    }
    if (parsed.habitTimezone !== undefined && parsed.habitTimezone !== null) {
      try {
        assertValidIanaTimeZone(parsed.habitTimezone);
      } catch (err) {
        throw new ValidationError("habitTimezone must be a valid IANA timezone", {
          details: { habitTimezone: parsed.habitTimezone },
          cause: err,
        });
      }
    }

    const timestamp = now();
    const completionPatch =
      parsed.completionState !== undefined &&
      parsed.completionState !== existing.completionState
        ? {
            completionState: parsed.completionState,
            completedAt:
              parsed.completionState === "completed" ? timestamp : null,
          }
        : parsed.completionState !== undefined
          ? { completionState: parsed.completionState }
          : {};

    const habitFieldsPatch =
      existing.type === "habit"
        ? {
            ...(parsed.habitScheduleRule !== undefined
              ? { habitScheduleRule: parsed.habitScheduleRule }
              : {}),
            ...(parsed.habitTimezone !== undefined
              ? { habitTimezone: parsed.habitTimezone }
              : {}),
            ...(parsed.habitMeasurement !== undefined
              ? { habitMeasurement: parsed.habitMeasurement }
              : {}),
            ...(parsed.habitTargetValue !== undefined
              ? { habitTargetValue: parsed.habitTargetValue }
              : {}),
            ...(parsed.habitTargetUnit !== undefined
              ? { habitTargetUnit: parsed.habitTargetUnit }
              : {}),
            ...(parsed.habitAdviceTime !== undefined
              ? { habitAdviceTime: parsed.habitAdviceTime }
              : {}),
          }
        : {};

    const addedOverrides = detectRecurringOverrides(existing, parsed);
    const detachPatch =
      addedOverrides.length > 0
        ? {
            isDetached: true,
            overriddenFields: mergeOverriddenFields(
              existing.overriddenFields,
              addedOverrides,
            ),
          }
        : {};

    const nextRevision = computeNextRevision(existing.serverRevision);
    const updated = await repos.activities.update(validUserId, validId, {
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined
        ? { description: parsed.description }
        : {}),
      ...(parsed.scheduledAt !== undefined
        ? { scheduledAt: parsed.scheduledAt }
        : {}),
      ...(parsed.dueAt !== undefined ? { dueAt: parsed.dueAt } : {}),
      ...(parsed.plannedForDate !== undefined
        ? { plannedForDate: parsed.plannedForDate }
        : {}),
      ...(parsed.isAllDay !== undefined ? { isAllDay: parsed.isAllDay } : {}),
      ...(parsed.isStarred !== undefined
        ? { isStarred: parsed.isStarred }
        : {}),
      ...(parsed.priority !== undefined ? { priority: parsed.priority } : {}),
      ...(parsed.sortKey !== undefined ? { sortKey: parsed.sortKey } : {}),
      ...(parsed.estimatedDurationSeconds !== undefined
        ? { estimatedDurationSeconds: parsed.estimatedDurationSeconds }
        : {}),
      ...completionPatch,
      ...detachPatch,
      ...habitFieldsPatch,
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    const targetChanges = await writeHabitTargetChanges(repos, updated, existing, timestamp, idGenerator);
    await repos.changeLog.append({
      userId: validUserId,
      entityType: "activity",
      entityId: updated.id,
      relatedEntityId: updated.recurringGroupId,
      operationKind: "update",
      entityRevision: updated.serverRevision,
      payload: serializeForChangeLog({
        title: parsed.title,
        description: parsed.description,
        scheduledAt: parsed.scheduledAt,
        dueAt: parsed.dueAt,
        plannedForDate: parsed.plannedForDate,
        isAllDay: parsed.isAllDay,
        isStarred: parsed.isStarred,
        priority: parsed.priority,
        sortKey: parsed.sortKey,
        estimatedDurationSeconds: parsed.estimatedDurationSeconds,
        completionState: completionPatch.completionState,
        completedAt:
          "completedAt" in completionPatch
            ? completionPatch.completedAt
            : undefined,
        ...detachPatch,
        ...habitFieldsPatch,
      }),
    });

    for (const change of targetChanges) await repos.changeLog.append(change);
    return updated;
  });
}

export async function archiveActivity(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Activity> {
  return executeArchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "activity",
    getRepo: (repos) => repos.activities,
  });
}

export async function unarchiveActivity(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Activity> {
  return executeUnarchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "activity",
    getRepo: (repos) => repos.activities,
  });
}

export async function softDeleteActivity(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Activity> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const baseServerRevision = parseRevisionAction(input);

  return uow.execute(async (repos) => {
    const existing = await repos.activities.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("activity", validId);
    }
    assertNotDeleted(existing, "activity", validId);
    assertRevisionMatch(baseServerRevision, existing.serverRevision, {
      entityType: "activity",
      id: validId,
    });

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const isRecurringOccurrence = existing.recurringGroupId !== null;
    const nextOverriddenFields = isRecurringOccurrence
      ? mergeOverriddenFields(existing.overriddenFields, [
          RECURRENCE_DELETE_OVERRIDE_FIELD,
        ])
      : undefined;

    const deleted = await repos.activities.softDelete(validUserId, validId, {
      deletedAt: timestamp,
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
      ...(isRecurringOccurrence
        ? {
            isDetached: true,
            overriddenFields: nextOverriddenFields,
          }
        : {}),
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "activity",
      entityId: deleted.id,
      relatedEntityId: deleted.recurringGroupId,
      operationKind: "delete",
      entityRevision: deleted.serverRevision,
      payload: {
        deletedAt: deleted.deletedAt?.toISOString() ?? timestamp.toISOString(),
        ...(isRecurringOccurrence
          ? {
              isDetached: deleted.isDetached,
              overriddenFields: [...deleted.overriddenFields],
            }
          : {}),
      },
    });

    return deleted;
  });
}

export async function restoreActivity(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Activity> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const baseServerRevision = parseRevisionAction(input);

  return uow.execute(async (repos) => {
    const existing = await repos.activities.findById(validUserId, validId, {
      includeDeleted: true,
    });
    if (!existing) {
      throw NotFoundError.forEntity("activity", validId);
    }
    assertCanRestore(existing, "activity", validId);
    assertRevisionMatch(baseServerRevision, existing.serverRevision, {
      entityType: "activity",
      id: validId,
    });

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const hadDeleteOverride =
      existing.recurringGroupId !== null &&
      existing.overriddenFields.includes(RECURRENCE_DELETE_OVERRIDE_FIELD);
    const nextOverriddenFields = hadDeleteOverride
      ? existing.overriddenFields.filter(
          (field) => field !== RECURRENCE_DELETE_OVERRIDE_FIELD,
        )
      : undefined;

    const restored = await repos.activities.restore(validUserId, validId, {
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
      ...(hadDeleteOverride && nextOverriddenFields !== undefined
        ? {
            isDetached: nextOverriddenFields.length > 0,
            overriddenFields: nextOverriddenFields,
          }
        : {}),
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "activity",
      entityId: restored.id,
      relatedEntityId: restored.recurringGroupId,
      operationKind: "restore",
      entityRevision: restored.serverRevision,
      payload: {
        deletedAt: null,
        ...(hadDeleteOverride
          ? {
              isDetached: restored.isDetached,
              overriddenFields: [...restored.overriddenFields],
            }
          : {}),
      },
    });

    return restored;
  });
}

export async function convertActivityType(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: ConvertActivityTypeInput,
): Promise<ConvertActivityTypeResult> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(convertActivityTypeSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.activities.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("activity", validId);
    }
    assertNotDeleted(existing, "activity", validId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "activity",
      id: validId,
    });

    if (parsed.targetType === existing.type) {
      throw new ValidationError(
        `Activity is already of type '${existing.type}'`,
        {
          details: {
            existingType: existing.type,
            targetType: parsed.targetType,
          },
        },
      );
    }

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);

    const previousActivity = await repos.activities.softDelete(
      validUserId,
      validId,
      {
        deletedAt: timestamp,
        updatedAt: timestamp,
        serverRevision: nextRevision,
        baseServerRevision: existing.serverRevision,
      },
    );

    const draft = buildConvertedActivityDraft(
      existing,
      parsed.targetType,
      idGenerator(),
      timestamp,
    );
    const createdActivity = await repos.activities.create(draft);
    const targetChanges = await writeHabitTargetChanges(repos, createdActivity, null, timestamp, idGenerator);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "activity",
      entityId: previousActivity.id,
      relatedEntityId: createdActivity.id,
      operationKind: "delete",
      entityRevision: previousActivity.serverRevision,
      payload: {
        deletedAt:
          previousActivity.deletedAt?.toISOString() ?? timestamp.toISOString(),
        convertedToActivityId: createdActivity.id,
        targetType: createdActivity.type,
      },
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "activity",
      entityId: createdActivity.id,
      relatedEntityId: previousActivity.id,
      operationKind: "create",
      entityRevision: createdActivity.serverRevision,
      payload: serializeForChangeLog({
        id: createdActivity.id,
        type: createdActivity.type,
        title: createdActivity.title,
        convertedFromActivityId: previousActivity.id,
        sortKey: createdActivity.sortKey,
      }),
    });

    for (const change of targetChanges) await repos.changeLog.append(change);
    return {
      previousActivity,
      createdActivity,
    };
  });
}
