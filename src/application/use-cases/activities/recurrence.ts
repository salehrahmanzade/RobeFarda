import {
  type Activity,
  type RecurrenceRuleVersion,
  type RecurringActivityGroup,
  createActivityEntity,
  createRecurrenceRuleVersionEntity,
  createRecurringActivityGroupEntity,
} from "../../../domain/entities";
import {
  InvariantViolationError,
  NotFoundError,
} from "../../../domain/errors";
import {
  type PlannedOccurrenceSlot,
  RECURRENCE_DELETE_OVERRIDE_FIELD,
  RECURRENCE_RULE_PRUNED_FIELD,
  assertNotDeleted,
  assertRecurringGroupEditable,
  assertRecurringGroupStoppable,
  assertRevisionMatch,
  buildRuleVersionSnapshot,
  computeNextRevision,
  planGroupHorizonOccurrences,
  resolveRuleVersionContext,
  validateAndNormalizeRecurrenceRule,
} from "../../../domain/policies";
import {
  type CancelRecurringFollowingInput,
  type CreateRecurringGroupInput,
  type EditRecurringFollowingInput,
  type GenerateRecurringOccurrencesInput,
  type ListRecurringGroupsQueryInput,
  type RevisionActionInput,
  type StopRecurringGroupInput,
  cancelRecurringFollowingSchema,
  createRecurringGroupSchema,
  editRecurringFollowingSchema,
  generateRecurringOccurrencesSchema,
  listRecurringGroupsQuerySchema,
  stopRecurringGroupSchema,
} from "../../../shared/contracts";
import { generateKeyBetween } from "../../../shared/sort-key";
import type {
  ChangeLogRecordInput,
  RecurrenceRuleVersionRepository,
  RecurringGroupRepository,
  RepositoryRegistry,
  UseCaseDeps,
} from "../../ports";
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

const MS_PER_DAY = 86_400_000;
const MAX_HORIZON_SPAN_MS = 365 * MS_PER_DAY;

export interface RecurringGroupWithDetailsResult {
  readonly group: RecurringActivityGroup;
  readonly ruleVersions: readonly RecurrenceRuleVersion[];
  readonly occurrences: readonly Activity[];
}

export interface GenerateRecurringOccurrencesResult {
  readonly group: RecurringActivityGroup;
  readonly createdOccurrences: readonly Activity[];
  readonly occurrences: readonly Activity[];
}

export interface CancelOrStopRecurringGroupResult {
  readonly group: RecurringActivityGroup;
  readonly cancelledActivities: readonly Activity[];
}

function requireRecurringGroupRepo(
  repos: RepositoryRegistry,
): RecurringGroupRepository {
  if (!repos.recurringGroups) {
    throw new InvariantViolationError(
      "RecurringGroupRepository is not configured on RepositoryRegistry",
      { code: "INVARIANT_VIOLATION" },
    );
  }
  return repos.recurringGroups;
}

function requireRecurrenceRuleVersionRepo(
  repos: RepositoryRegistry,
): RecurrenceRuleVersionRepository {
  if (!repos.recurrenceRuleVersions) {
    throw new InvariantViolationError(
      "RecurrenceRuleVersionRepository is not configured on RepositoryRegistry",
      { code: "INVARIANT_VIOLATION" },
    );
  }
  return repos.recurrenceRuleVersions;
}

async function listGroupActivities(
  repos: RepositoryRegistry,
  userId: string,
  recurringGroupId: string,
  options: { readonly includeDeleted: boolean; readonly includeArchived: boolean },
): Promise<readonly Activity[]> {
  if (repos.activities.listByRecurringGroup) {
    return repos.activities.listByRecurringGroup(
      userId,
      recurringGroupId,
      options,
    );
  }
  const all = await repos.activities.list(userId, options);
  return all.filter((item) => item.recurringGroupId === recurringGroupId);
}

function sortOccurrencesChronologically(
  items: readonly Activity[],
): Activity[] {
  return [...items].sort((a, b) => {
    const aTime = (a.scheduledAt ?? a.createdAt).getTime();
    const bTime = (b.scheduledAt ?? b.createdAt).getTime();
    if (aTime !== bTime) {
      return aTime - bTime;
    }
    return a.sortKey.localeCompare(b.sortKey);
  });
}

async function lockRecurringGroup(
  groupRepo: RecurringGroupRepository,
  userId: string,
  id: string,
): Promise<RecurringActivityGroup | null> {
  if (groupRepo.lockById) {
    return groupRepo.lockById(userId, id, { includeDeleted: false });
  }
  return groupRepo.findById(userId, id, { includeDeleted: false });
}

async function listGroupActivitiesByKeys(
  repos: RepositoryRegistry,
  userId: string,
  recurringGroupId: string,
  occurrenceKeys: readonly string[],
): Promise<readonly Activity[]> {
  if (occurrenceKeys.length === 0) {
    return [];
  }
  if (repos.activities.listByRecurringGroupAndKeys) {
    return repos.activities.listByRecurringGroupAndKeys(
      userId,
      recurringGroupId,
      occurrenceKeys,
    );
  }
  const all = await listGroupActivities(repos, userId, recurringGroupId, {
    includeDeleted: true,
    includeArchived: true,
  });
  const keySet = new Set(occurrenceKeys);
  return all.filter(
    (item) => item.occurrenceKey !== null && keySet.has(item.occurrenceKey),
  );
}

async function resolveSortKeySeed(
  repos: RepositoryRegistry,
  userId: string,
): Promise<readonly string[]> {
  if (repos.activities.findLastSortKey) {
    const last = await repos.activities.findLastSortKey(userId);
    return last ? [last] : [];
  }
  const userActivities = await repos.activities.list(userId, {
    includeArchived: true,
    includeDeleted: false,
  });
  return userActivities.map((item) => item.sortKey);
}

function isMutableFutureOccurrence(
  activity: Activity,
  effectiveFrom: Date,
  currentTime: Date,
): boolean {
  if (activity.deletedAt !== null || activity.archivedAt !== null) {
    return false;
  }
  if (activity.isDetached || activity.completionState !== "open") {
    return false;
  }
  const occurrenceTime = (
    activity.scheduledAt ?? activity.createdAt
  ).getTime();
  return (
    occurrenceTime >= Math.max(effectiveFrom.getTime(), currentTime.getTime())
  );
}

function isRestorableRulePrunedOccurrence(activity: Activity): boolean {
  return (
    activity.deletedAt !== null &&
    activity.archivedAt === null &&
    !activity.isDetached &&
    activity.overriddenFields.includes(RECURRENCE_RULE_PRUNED_FIELD) &&
    !activity.overriddenFields.includes(RECURRENCE_DELETE_OVERRIDE_FIELD) &&
    activity.completionState === "open"
  );
}

async function restoreAndUpdateRulePrunedOccurrence(params: {
  readonly repos: RepositoryRegistry;
  readonly changeRecords: ChangeLogRecordInput[];
  readonly userId: string;
  readonly group: RecurringActivityGroup;
  readonly existing: Activity;
  readonly slot: PlannedOccurrenceSlot;
  readonly timestamp: Date;
}): Promise<Activity> {
  const { repos, changeRecords, userId, group, existing, slot, timestamp } = params;
  const restoreRevision = computeNextRevision(existing.serverRevision);
  const restored = await repos.activities.restore(userId, existing.id, {
    updatedAt: timestamp,
    serverRevision: restoreRevision,
    baseServerRevision: existing.serverRevision,
    isDetached: false,
    overriddenFields: [],
  });

  changeRecords.push({
    userId,
    entityType: "activity",
    entityId: restored.id,
    relatedEntityId: group.id,
    operationKind: "restore",
    entityRevision: restored.serverRevision,
    payload: { deletedAt: null, overriddenFields: [] },
  });

  const updateRevision = computeNextRevision(restored.serverRevision);
  const updated = await repos.activities.update(userId, restored.id, {
    generatedByRuleVersion: slot.generatedByRuleVersion,
    title: slot.template.title,
    description: slot.template.description,
    scheduledAt: slot.scheduledAt,
    dueAt: slot.dueAt,
    isAllDay: slot.template.isAllDay,
    isStarred: slot.template.isStarred,
    priority: slot.template.priority,
    estimatedDurationSeconds: slot.template.estimatedDurationSeconds,
    updatedAt: timestamp,
    serverRevision: updateRevision,
    baseServerRevision: restored.serverRevision,
  });

  changeRecords.push({
    userId,
    entityType: "activity",
    entityId: updated.id,
    relatedEntityId: group.id,
    operationKind: "update",
    entityRevision: updated.serverRevision,
    payload: serializeForChangeLog({
      generatedByRuleVersion: updated.generatedByRuleVersion,
      title: updated.title,
      description: updated.description,
      scheduledAt: updated.scheduledAt,
      dueAt: updated.dueAt,
      isAllDay: updated.isAllDay,
      isStarred: updated.isStarred,
      priority: updated.priority,
      estimatedDurationSeconds: updated.estimatedDurationSeconds,
    }),
  });

  return updated;
}

async function resolveEffectiveFrom(
  repos: RepositoryRegistry,
  userId: string,
  group: RecurringActivityGroup,
  effectiveFrom?: Date,
  fromActivityId?: string,
): Promise<Date> {
  if (fromActivityId !== undefined) {
    const targetActivity = await repos.activities.findById(
      userId,
      fromActivityId,
      { includeDeleted: false },
    );
    if (!targetActivity) {
      throw NotFoundError.forEntity("activity", fromActivityId);
    }
    if (targetActivity.recurringGroupId !== group.id) {
      throw new InvariantViolationError(
        "Activity does not belong to the target recurring activity group",
        {
          code: "INVARIANT_VIOLATION",
          details: {
            activityId: fromActivityId,
            recurringGroupId: group.id,
            actualRecurringGroupId: targetActivity.recurringGroupId,
          },
        },
      );
    }
    return effectiveFrom ?? targetActivity.scheduledAt ?? targetActivity.createdAt;
  }
  if (effectiveFrom === undefined) {
    throw new InvariantViolationError(
      "Either effectiveFrom or fromActivityId must be provided",
      { code: "INVARIANT_VIOLATION" },
    );
  }
  return effectiveFrom;
}

function buildOccurrenceActivity(params: {
  readonly id: string;
  readonly userId: string;
  readonly group: RecurringActivityGroup;
  readonly slot: PlannedOccurrenceSlot;
  readonly sortKey: string;
  readonly now: Date;
}): Activity {
  return createActivityEntity({
    id: params.id,
    userId: params.userId,
    type: params.group.activityType,
    recurringGroupId: params.group.id,
    occurrenceKey: params.slot.occurrenceKey,
    generatedByRuleVersion: params.slot.generatedByRuleVersion,
    isDetached: false,
    overriddenFields: [],
    title: params.slot.template.title,
    description: params.slot.template.description,
    scheduledAt: params.slot.scheduledAt,
    dueAt: params.slot.dueAt,
    isAllDay: params.slot.template.isAllDay,
    isStarred: params.slot.template.isStarred,
    priority: params.slot.template.priority,
    sortKey: params.sortKey,
    estimatedDurationSeconds: params.slot.template.estimatedDurationSeconds,
    completionState: "open",
    now: params.now,
  });
}

function serializeGroupPayload(
  group: RecurringActivityGroup,
): Record<string, unknown> {
  return serializeForChangeLog({
    id: group.id,
    title: group.title,
    activityType: group.activityType,
    recurrenceRule: group.recurrenceRule,
    ruleVersion: group.ruleVersion,
    calendarSystem: group.calendarSystem,
    monthDayOverflowPolicy: group.monthDayOverflowPolicy,
    timezone: group.timezone,
    startsAt: group.startsAt,
    endsAt: group.endsAt,
    generationUntil: group.generationUntil,
    state: group.state,
    stoppedAt: group.stoppedAt,
  });
}

function serializeActivityCreatePayload(
  activity: Activity,
): Record<string, unknown> {
  return serializeForChangeLog({
    id: activity.id,
    type: activity.type,
    recurringGroupId: activity.recurringGroupId,
    occurrenceKey: activity.occurrenceKey,
    generatedByRuleVersion: activity.generatedByRuleVersion,
    isDetached: activity.isDetached,
    title: activity.title,
    description: activity.description,
    scheduledAt: activity.scheduledAt,
    dueAt: activity.dueAt,
    isAllDay: activity.isAllDay,
    isStarred: activity.isStarred,
    priority: activity.priority,
    sortKey: activity.sortKey,
    estimatedDurationSeconds: activity.estimatedDurationSeconds,
    completionState: activity.completionState,
  });
}

export async function createRecurringGroup(
  deps: UseCaseDeps,
  userId: string,
  input: CreateRecurringGroupInput,
): Promise<RecurringGroupWithDetailsResult> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(createRecurringGroupSchema, input);

  const normalizedRule = validateAndNormalizeRecurrenceRule(
    parsed.recurrenceRule,
    {
      startsAt: parsed.startsAt,
      timezone: parsed.timezone,
      calendarSystem: parsed.calendarSystem,
      monthDayOverflowPolicy: parsed.monthDayOverflowPolicy,
      fallbackTitle: parsed.title,
    },
  );
  const ruleSnapshot = buildRuleVersionSnapshot(normalizedRule, {
    timezone: parsed.timezone,
    calendarSystem: parsed.calendarSystem,
    monthDayOverflowPolicy: parsed.monthDayOverflowPolicy,
  });

  const rawHorizonEnd = new Date(
    parsed.startsAt.getTime() + parsed.horizonDays * MS_PER_DAY,
  );
  const endsAt = parsed.endsAt ?? null;
  const horizonEnd =
    endsAt !== null && endsAt.getTime() < rawHorizonEnd.getTime()
      ? endsAt
      : rawHorizonEnd;

  return uow.execute(async (repos) => {
    const changeRecords: ChangeLogRecordInput[] = [];
    const groupRepo = requireRecurringGroupRepo(repos);
    const ruleVersionRepo = requireRecurrenceRuleVersionRepo(repos);
    const timestamp = now();

    const groupEntity = createRecurringActivityGroupEntity({
      id: idGenerator(),
      userId: validUserId,
      title: parsed.title,
      activityType: parsed.activityType,
      recurrenceRule: ruleSnapshot,
      ruleVersion: 1,
      calendarSystem: parsed.calendarSystem,
      monthDayOverflowPolicy: parsed.monthDayOverflowPolicy,
      timezone: parsed.timezone,
      startsAt: parsed.startsAt,
      endsAt,
      generationUntil: horizonEnd,
      now: timestamp,
    });

    const createdGroup = await groupRepo.create(groupEntity);

    const ruleVersionEntity = createRecurrenceRuleVersionEntity({
      id: idGenerator(),
      userId: validUserId,
      recurringGroupId: createdGroup.id,
      ruleVersion: 1,
      effectiveFrom: createdGroup.startsAt,
      ruleJson: ruleSnapshot,
      now: timestamp,
    });

    const createdRuleVersion = await ruleVersionRepo.create(ruleVersionEntity);

    changeRecords.push({
      userId: validUserId,
      entityType: "recurring_activity_group",
      entityId: createdGroup.id,
      operationKind: "create",
      entityRevision: createdGroup.serverRevision,
      payload: serializeGroupPayload(createdGroup),
    });

    changeRecords.push({
      userId: validUserId,
      entityType: "recurrence_rule_version",
      entityId: createdRuleVersion.id,
      relatedEntityId: createdGroup.id,
      operationKind: "create",
      entityRevision: 1,
      payload: serializeForChangeLog({
        id: createdRuleVersion.id,
        recurringGroupId: createdRuleVersion.recurringGroupId,
        ruleVersion: createdRuleVersion.ruleVersion,
        effectiveFrom: createdRuleVersion.effectiveFrom,
        ruleJson: createdRuleVersion.ruleJson,
      }),
    });

    const slots = planGroupHorizonOccurrences({
      group: createdGroup,
      ruleVersions: [createdRuleVersion],
      windowStart: createdGroup.startsAt,
      windowEnd: horizonEnd,
    });

    let currentSortKey = resolveNextSortKey(
      undefined,
      await resolveSortKeySeed(repos, validUserId),
    );

    const occurrences: Activity[] = [];
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i]!;
      if (i > 0) {
        currentSortKey = generateKeyBetween(currentSortKey, null);
      }
      const createdActivity = await repos.activities.create(
        buildOccurrenceActivity({
          id: idGenerator(),
          userId: validUserId,
          group: createdGroup,
          slot,
          sortKey: currentSortKey,
          now: timestamp,
        }),
      );
      occurrences.push(createdActivity);

      changeRecords.push({
        userId: validUserId,
        entityType: "activity",
        entityId: createdActivity.id,
        relatedEntityId: createdGroup.id,
        operationKind: "create",
        entityRevision: createdActivity.serverRevision,
        payload: serializeActivityCreatePayload(createdActivity),
      });
    }

    // Append after the entity writes to keep row locks ahead of the change-log lock.
    for (const change of changeRecords) {
      await repos.changeLog.append(change);
    }

    return {
      group: createdGroup,
      ruleVersions: [createdRuleVersion],
      occurrences,
    };
  });
}

export async function listRecurringGroups(
  deps: UseCaseDeps,
  userId: string,
  query?: ListRecurringGroupsQueryInput,
): Promise<readonly RecurringActivityGroup[]> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(listRecurringGroupsQuerySchema, query ?? {});

  return uow.execute((repos) =>
    requireRecurringGroupRepo(repos).list(validUserId, parsed),
  );
}

export async function getRecurringGroup(
  deps: UseCaseDeps,
  userId: string,
  id: string,
): Promise<RecurringGroupWithDetailsResult> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);

  return uow.execute(async (repos) => {
    const groupRepo = requireRecurringGroupRepo(repos);
    const ruleVersionRepo = requireRecurrenceRuleVersionRepo(repos);

    const group = await groupRepo.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!group) {
      throw NotFoundError.forEntity("recurring_activity_group", validId);
    }

    const ruleVersions = await ruleVersionRepo.listByGroup(
      validUserId,
      validId,
    );
    const occurrences = sortOccurrencesChronologically(
      await listGroupActivities(repos, validUserId, validId, {
        includeDeleted: false,
        includeArchived: false,
      }),
    );

    return {
      group,
      ruleVersions,
      occurrences,
    };
  });
}

export async function generateRecurringOccurrences(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: GenerateRecurringOccurrencesInput,
): Promise<GenerateRecurringOccurrencesResult> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(generateRecurringOccurrencesSchema, input ?? {});

  return uow.execute(async (repos) => {
    const changeRecords: ChangeLogRecordInput[] = [];
    const groupRepo = requireRecurringGroupRepo(repos);
    const ruleVersionRepo = requireRecurrenceRuleVersionRepo(repos);

    const group = await lockRecurringGroup(groupRepo, validUserId, validId);
    if (!group) {
      throw NotFoundError.forEntity("recurring_activity_group", validId);
    }
    assertRecurringGroupEditable(group);

    const timestamp = now();
    const anchorMs = Math.max(group.startsAt.getTime(), timestamp.getTime());
    const maxCapMs = anchorMs + MAX_HORIZON_SPAN_MS;
    const rawTargetMs =
      parsed.until !== undefined
        ? Math.min(parsed.until.getTime(), maxCapMs)
        : anchorMs + parsed.horizonDays * MS_PER_DAY;
    const targetUntil =
      group.endsAt !== null && group.endsAt.getTime() < rawTargetMs
        ? group.endsAt
        : new Date(rawTargetMs);

    const ruleVersions = await ruleVersionRepo.listByGroup(
      validUserId,
      validId,
    );
    const hasCountLimit = ruleVersions.some((rv) => {
      const ctx = resolveRuleVersionContext(rv.ruleJson, group);
      return (
        validateAndNormalizeRecurrenceRule(rv.ruleJson, {
          startsAt: rv.effectiveFrom,
          timezone: ctx.timezone,
          calendarSystem: ctx.calendarSystem,
          monthDayOverflowPolicy: ctx.monthDayOverflowPolicy,
          fallbackTitle: group.title,
        }).count !== null
      );
    });

    // Incremental horizon planning for unbounded rules avoids re-scanning historical years.
    const generationWindowStart =
      hasCountLimit || group.generationUntil === null
        ? group.startsAt
        : new Date(
            Math.max(
              group.startsAt.getTime(),
              Math.min(group.generationUntil.getTime(), targetUntil.getTime()) -
                MS_PER_DAY,
            ),
          );

    const plannedSlots =
      targetUntil.getTime() >= generationWindowStart.getTime()
        ? planGroupHorizonOccurrences({
            group,
            ruleVersions,
            windowStart: generationWindowStart,
            windowEnd: targetUntil,
          })
        : [];

    const existingForPlannedKeys = await listGroupActivitiesByKeys(
      repos,
      validUserId,
      validId,
      plannedSlots.map((slot) => slot.occurrenceKey),
    );
    const existingByKey = new Map<string, Activity>();
    for (const item of existingForPlannedKeys) {
      if (item.occurrenceKey !== null) {
        existingByKey.set(item.occurrenceKey, item);
      }
    }

    const slotsToCreate = plannedSlots.filter(
      (slot) => !existingByKey.has(slot.occurrenceKey),
    );
    const slotsToRestore = plannedSlots
      .map((slot) => ({
        slot,
        existing: existingByKey.get(slot.occurrenceKey),
      }))
      .filter(
        (
          entry,
        ): entry is { readonly slot: PlannedOccurrenceSlot; readonly existing: Activity } =>
          entry.existing !== undefined &&
          isRestorableRulePrunedOccurrence(entry.existing),
      );

    const createdOccurrences: Activity[] = [];
    if (slotsToCreate.length > 0) {
      const sortKeySeeds = await resolveSortKeySeed(repos, validUserId);
      let currentSortKey = resolveNextSortKey(undefined, sortKeySeeds);

      for (let i = 0; i < slotsToCreate.length; i += 1) {
        const slot = slotsToCreate[i]!;
        if (i > 0) {
          currentSortKey = generateKeyBetween(currentSortKey, null);
        }
        const created = await repos.activities.create(
          buildOccurrenceActivity({
            id: idGenerator(),
            userId: validUserId,
            group,
            slot,
            sortKey: currentSortKey,
            now: timestamp,
          }),
        );
        createdOccurrences.push(created);

        changeRecords.push({
          userId: validUserId,
          entityType: "activity",
          entityId: created.id,
          relatedEntityId: group.id,
          operationKind: "create",
          entityRevision: created.serverRevision,
          payload: serializeActivityCreatePayload(created),
        });
      }
    }

    for (const { slot, existing } of slotsToRestore) {
      const restored = await restoreAndUpdateRulePrunedOccurrence({
        repos,
        changeRecords,
        userId: validUserId,
        group,
        existing,
        slot,
        timestamp,
      });
      createdOccurrences.push(restored);
    }

    let updatedGroup = group;
    const nextGenerationUntil =
      group.generationUntil === null ||
      targetUntil.getTime() > group.generationUntil.getTime()
        ? targetUntil
        : group.generationUntil;

    if (
      group.generationUntil === null ||
      nextGenerationUntil.getTime() !== group.generationUntil.getTime()
    ) {
      const nextRevision = computeNextRevision(group.serverRevision);
      updatedGroup = await groupRepo.update(validUserId, group.id, {
        generationUntil: nextGenerationUntil,
        updatedAt: timestamp,
        serverRevision: nextRevision,
        baseServerRevision: group.serverRevision,
      });

      changeRecords.push({
        userId: validUserId,
        entityType: "recurring_activity_group",
        entityId: updatedGroup.id,
        operationKind: "update",
        entityRevision: updatedGroup.serverRevision,
        payload: serializeForChangeLog({
          generationUntil: updatedGroup.generationUntil,
        }),
      });
    }

    const activeOccurrences = sortOccurrencesChronologically(
      await listGroupActivities(repos, validUserId, validId, {
        includeDeleted: false,
        includeArchived: false,
      }),
    );

    // Append after the entity writes to keep row locks ahead of the change-log lock.
    for (const change of changeRecords) {
      await repos.changeLog.append(change);
    }

    return {
      group: updatedGroup,
      createdOccurrences,
      occurrences: activeOccurrences,
    };
  });
}

export async function editRecurringFollowing(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: EditRecurringFollowingInput,
): Promise<RecurringGroupWithDetailsResult> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(editRecurringFollowingSchema, input);

  return uow.execute(async (repos) => {
    const changeRecords: ChangeLogRecordInput[] = [];
    const groupRepo = requireRecurringGroupRepo(repos);
    const ruleVersionRepo = requireRecurrenceRuleVersionRepo(repos);

    const group = await lockRecurringGroup(groupRepo, validUserId, validId);
    if (!group) {
      throw NotFoundError.forEntity("recurring_activity_group", validId);
    }
    assertRecurringGroupEditable(group);
    assertRevisionMatch(parsed.baseServerRevision, group.serverRevision, {
      entityType: "recurring_activity_group",
      id: validId,
    });

    const effectiveFrom = await resolveEffectiveFrom(
      repos,
      validUserId,
      group,
      parsed.effectiveFrom,
      parsed.fromActivityId,
    );

    const timestamp = now();
    if (effectiveFrom.getTime() < group.startsAt.getTime()) {
      throw new InvariantViolationError(
        "effectiveFrom cannot be earlier than group startsAt",
        {
          code: "INVALID_TIME_RANGE",
          details: {
            startsAt: group.startsAt.toISOString(),
            effectiveFrom: effectiveFrom.toISOString(),
          },
        },
      );
    }
    if (effectiveFrom.getTime() < timestamp.getTime()) {
      throw new InvariantViolationError(
        "Cannot apply 'this and following' edit to a past occurrence or timestamp; edit only this occurrence or choose a current/future boundary",
        {
          code: "INVALID_TIME_RANGE",
          details: {
            now: timestamp.toISOString(),
            effectiveFrom: effectiveFrom.toISOString(),
          },
        },
      );
    }

    const nextTitle = parsed.title ?? group.title;
    const nextCalendarSystem =
      parsed.calendarSystem ??
      parsed.recurrenceRule?.calendarSystem ??
      group.calendarSystem;
    const nextPolicy =
      parsed.monthDayOverflowPolicy ??
      parsed.recurrenceRule?.monthDayOverflowPolicy ??
      group.monthDayOverflowPolicy;
    const nextTimezone =
      parsed.timezone ??
      parsed.recurrenceRule?.timezone ??
      group.timezone;
    const nextEndsAt =
      parsed.endsAt !== undefined ? parsed.endsAt : group.endsAt;

    if (
      nextEndsAt !== null &&
      nextEndsAt.getTime() < group.startsAt.getTime()
    ) {
      throw new InvariantViolationError(
        "endsAt must be greater than or equal to startsAt",
        {
          code: "INVALID_TIME_RANGE",
          details: {
            startsAt: group.startsAt.toISOString(),
            endsAt: nextEndsAt.toISOString(),
          },
        },
      );
    }

    const normalizedRule = validateAndNormalizeRecurrenceRule(
      {
        ...(parsed.recurrenceRule ?? group.recurrenceRule),
        timezone: nextTimezone,
        calendarSystem: nextCalendarSystem,
        monthDayOverflowPolicy: nextPolicy,
      },
      {
        startsAt: effectiveFrom,
        timezone: nextTimezone,
        calendarSystem: nextCalendarSystem,
        monthDayOverflowPolicy: nextPolicy,
        fallbackTitle: nextTitle,
      },
    );
    const ruleSnapshot = buildRuleVersionSnapshot(normalizedRule, {
      timezone: nextTimezone,
      calendarSystem: nextCalendarSystem,
      monthDayOverflowPolicy: nextPolicy,
    });

    const newRuleVersionNumber = group.ruleVersion + 1;
    const createdRuleVersion = await ruleVersionRepo.create(
      createRecurrenceRuleVersionEntity({
        id: idGenerator(),
        userId: validUserId,
        recurringGroupId: group.id,
        ruleVersion: newRuleVersionNumber,
        effectiveFrom,
        ruleJson: ruleSnapshot,
        now: timestamp,
      }),
    );

    const defaultHorizonEnd = new Date(
      Math.max(effectiveFrom.getTime(), timestamp.getTime()) +
        parsed.horizonDays * MS_PER_DAY,
    );
    const candidateWindowEnd =
      group.generationUntil !== null &&
      group.generationUntil.getTime() > defaultHorizonEnd.getTime()
        ? group.generationUntil
        : defaultHorizonEnd;
    const finalWindowEnd =
      nextEndsAt !== null && nextEndsAt.getTime() < candidateWindowEnd.getTime()
        ? nextEndsAt
        : candidateWindowEnd;

    const nextRevision = computeNextRevision(group.serverRevision);
    const updatedGroup = await groupRepo.update(validUserId, group.id, {
      title: nextTitle,
      recurrenceRule: ruleSnapshot,
      ruleVersion: newRuleVersionNumber,
      calendarSystem: nextCalendarSystem,
      monthDayOverflowPolicy: nextPolicy,
      timezone: nextTimezone,
      endsAt: nextEndsAt,
      generationUntil: finalWindowEnd,
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: group.serverRevision,
    });

    changeRecords.push({
      userId: validUserId,
      entityType: "recurrence_rule_version",
      entityId: createdRuleVersion.id,
      relatedEntityId: updatedGroup.id,
      operationKind: "create",
      entityRevision: 1,
      payload: serializeForChangeLog({
        id: createdRuleVersion.id,
        recurringGroupId: createdRuleVersion.recurringGroupId,
        ruleVersion: createdRuleVersion.ruleVersion,
        effectiveFrom: createdRuleVersion.effectiveFrom,
        ruleJson: createdRuleVersion.ruleJson,
      }),
    });

    changeRecords.push({
      userId: validUserId,
      entityType: "recurring_activity_group",
      entityId: updatedGroup.id,
      operationKind: "update",
      entityRevision: updatedGroup.serverRevision,
      payload: serializeGroupPayload(updatedGroup),
    });

    const ruleVersions = await ruleVersionRepo.listByGroup(
      validUserId,
      validId,
    );
    const allPlannedSlots =
      finalWindowEnd.getTime() >= updatedGroup.startsAt.getTime()
        ? planGroupHorizonOccurrences({
            group: updatedGroup,
            ruleVersions,
            windowStart: updatedGroup.startsAt,
            windowEnd: finalWindowEnd,
          })
        : [];
    const futureSlots = allPlannedSlots.filter(
      (slot) => slot.scheduledAt.getTime() >= effectiveFrom.getTime(),
    );

    const existingActivities = await listGroupActivities(
      repos,
      validUserId,
      validId,
      { includeDeleted: true, includeArchived: true },
    );
    const existingByKey = new Map<string, Activity>();
    for (const item of existingActivities) {
      if (item.occurrenceKey !== null) {
        existingByKey.set(item.occurrenceKey, item);
      }
    }

    const sortKeySeed = await resolveSortKeySeed(repos, validUserId);
    let nextSortKeyCursor: string | null = null;
    const allocateNextSortKey = (): string => {
      if (nextSortKeyCursor === null) {
        nextSortKeyCursor = resolveNextSortKey(undefined, sortKeySeed);
      } else {
        nextSortKeyCursor = generateKeyBetween(nextSortKeyCursor, null);
      }
      return nextSortKeyCursor;
    };

    const matchedKeys = new Set<string>();
    for (const slot of futureSlots) {
      matchedKeys.add(slot.occurrenceKey);
      const existing = existingByKey.get(slot.occurrenceKey);
      if (existing) {
        if (isMutableFutureOccurrence(existing, effectiveFrom, timestamp)) {
          const nextActRevision = computeNextRevision(existing.serverRevision);
          const updatedOccurrence = await repos.activities.update(
            validUserId,
            existing.id,
            {
              generatedByRuleVersion: slot.generatedByRuleVersion,
              title: slot.template.title,
              description: slot.template.description,
              scheduledAt: slot.scheduledAt,
              dueAt: slot.dueAt,
              isAllDay: slot.template.isAllDay,
              isStarred: slot.template.isStarred,
              priority: slot.template.priority,
              estimatedDurationSeconds: slot.template.estimatedDurationSeconds,
              updatedAt: timestamp,
              serverRevision: nextActRevision,
              baseServerRevision: existing.serverRevision,
            },
          );

          changeRecords.push({
            userId: validUserId,
            entityType: "activity",
            entityId: updatedOccurrence.id,
            relatedEntityId: updatedGroup.id,
            operationKind: "update",
            entityRevision: updatedOccurrence.serverRevision,
            payload: serializeForChangeLog({
              generatedByRuleVersion: updatedOccurrence.generatedByRuleVersion,
              title: updatedOccurrence.title,
              description: updatedOccurrence.description,
              scheduledAt: updatedOccurrence.scheduledAt,
              dueAt: updatedOccurrence.dueAt,
              isAllDay: updatedOccurrence.isAllDay,
              isStarred: updatedOccurrence.isStarred,
              priority: updatedOccurrence.priority,
              estimatedDurationSeconds:
                updatedOccurrence.estimatedDurationSeconds,
            }),
          });
        } else if (
          existing.deletedAt !== null &&
          (existing.scheduledAt ?? existing.createdAt).getTime() >=
            Math.max(effectiveFrom.getTime(), timestamp.getTime()) &&
          isRestorableRulePrunedOccurrence(existing)
        ) {
          await restoreAndUpdateRulePrunedOccurrence({
            repos,
            changeRecords,
            userId: validUserId,
            group: updatedGroup,
            existing,
            slot,
            timestamp,
          });
        }
        continue;
      } else {
        const createdOccurrence = await repos.activities.create(
          buildOccurrenceActivity({
            id: idGenerator(),
            userId: validUserId,
            group: updatedGroup,
            slot,
            sortKey: allocateNextSortKey(),
            now: timestamp,
          }),
        );

        changeRecords.push({
          userId: validUserId,
          entityType: "activity",
          entityId: createdOccurrence.id,
          relatedEntityId: updatedGroup.id,
          operationKind: "create",
          entityRevision: createdOccurrence.serverRevision,
          payload: serializeActivityCreatePayload(createdOccurrence),
        });
      }
    }

    for (const existing of existingActivities) {
      if (
        isMutableFutureOccurrence(existing, effectiveFrom, timestamp) &&
        !matchedKeys.has(existing.occurrenceKey ?? "")
      ) {
        const nextActRevision = computeNextRevision(existing.serverRevision);
        const deletedOccurrence = await repos.activities.softDelete(
          validUserId,
          existing.id,
          {
            deletedAt: timestamp,
            overriddenFields: [RECURRENCE_RULE_PRUNED_FIELD],
            updatedAt: timestamp,
            serverRevision: nextActRevision,
            baseServerRevision: existing.serverRevision,
          },
        );

        changeRecords.push({
          userId: validUserId,
          entityType: "activity",
          entityId: deletedOccurrence.id,
          relatedEntityId: updatedGroup.id,
          operationKind: "delete",
          entityRevision: deletedOccurrence.serverRevision,
          payload: {
            overriddenFields: [RECURRENCE_RULE_PRUNED_FIELD],
            deletedAt:
              deletedOccurrence.deletedAt?.toISOString() ??
              timestamp.toISOString(),
          },
        });
      }
    }

    const finalOccurrences = sortOccurrencesChronologically(
      await listGroupActivities(repos, validUserId, validId, {
        includeDeleted: false,
        includeArchived: false,
      }),
    );

    // Append after the entity writes to keep row locks ahead of the change-log lock.
    for (const change of changeRecords) {
      await repos.changeLog.append(change);
    }

    return {
      group: updatedGroup,
      ruleVersions,
      occurrences: finalOccurrences,
    };
  });
}

export async function cancelRecurringFollowing(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: CancelRecurringFollowingInput,
): Promise<CancelOrStopRecurringGroupResult> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(cancelRecurringFollowingSchema, input);

  return uow.execute(async (repos) => {
    const changeRecords: ChangeLogRecordInput[] = [];
    const groupRepo = requireRecurringGroupRepo(repos);

    const group = await lockRecurringGroup(groupRepo, validUserId, validId);
    if (!group) {
      throw NotFoundError.forEntity("recurring_activity_group", validId);
    }
    assertRecurringGroupEditable(group);
    assertRevisionMatch(parsed.baseServerRevision, group.serverRevision, {
      entityType: "recurring_activity_group",
      id: validId,
    });

    const effectiveFrom = await resolveEffectiveFrom(
      repos,
      validUserId,
      group,
      parsed.effectiveFrom,
      parsed.fromActivityId,
    );

    const timestamp = now();
    if (effectiveFrom.getTime() < timestamp.getTime()) {
      throw new InvariantViolationError(
        "Cannot cancel 'this and following' on a past occurrence or timestamp; cancel only this occurrence or choose a current/future boundary",
        {
          code: "INVALID_TIME_RANGE",
          details: {
            now: timestamp.toISOString(),
            effectiveFrom: effectiveFrom.toISOString(),
          },
        },
      );
    }

    const nextRevision = computeNextRevision(group.serverRevision);
    const stopsWholeGroup = effectiveFrom.getTime() <= group.startsAt.getTime();
    const candidateEndsAt = new Date(effectiveFrom.getTime() - 1);
    const nextEndsAt = stopsWholeGroup
      ? group.endsAt
      : group.endsAt !== null &&
          group.endsAt.getTime() < candidateEndsAt.getTime()
        ? group.endsAt
        : candidateEndsAt;

    const updatedGroup = await groupRepo.update(validUserId, group.id, {
      ...(stopsWholeGroup
        ? { state: "stopped", stoppedAt: timestamp }
        : { endsAt: nextEndsAt }),
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: group.serverRevision,
    });

    changeRecords.push({
      userId: validUserId,
      entityType: "recurring_activity_group",
      entityId: updatedGroup.id,
      operationKind: "update",
      entityRevision: updatedGroup.serverRevision,
      payload: serializeForChangeLog({
        state: updatedGroup.state,
        stoppedAt: updatedGroup.stoppedAt,
        endsAt: updatedGroup.endsAt,
      }),
    });

    const allActivities = await listGroupActivities(
      repos,
      validUserId,
      validId,
      { includeDeleted: true, includeArchived: true },
    );

    const cancelledActivities: Activity[] = [];
    for (const activity of allActivities) {
      if (!isMutableFutureOccurrence(activity, effectiveFrom, timestamp)) {
        continue;
      }
      const nextActRev = computeNextRevision(activity.serverRevision);
      const cancelled = await repos.activities.update(
        validUserId,
        activity.id,
        {
          completionState: "cancelled",
          completedAt: null,
          updatedAt: timestamp,
          serverRevision: nextActRev,
          baseServerRevision: activity.serverRevision,
        },
      );
      cancelledActivities.push(cancelled);

      changeRecords.push({
        userId: validUserId,
        entityType: "activity",
        entityId: cancelled.id,
        relatedEntityId: updatedGroup.id,
        operationKind: "update",
        entityRevision: cancelled.serverRevision,
        payload: {
          completionState: "cancelled",
          completedAt: null,
        },
      });
    }

    // Append after the entity writes to keep row locks ahead of the change-log lock.
    for (const change of changeRecords) {
      await repos.changeLog.append(change);
    }

    return {
      group: updatedGroup,
      cancelledActivities: sortOccurrencesChronologically(cancelledActivities),
    };
  });
}

export async function stopRecurringGroup(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: StopRecurringGroupInput,
): Promise<CancelOrStopRecurringGroupResult> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(stopRecurringGroupSchema, input ?? {});

  return uow.execute(async (repos) => {
    const changeRecords: ChangeLogRecordInput[] = [];
    const groupRepo = requireRecurringGroupRepo(repos);

    const group = await lockRecurringGroup(groupRepo, validUserId, validId);
    if (!group) {
      throw NotFoundError.forEntity("recurring_activity_group", validId);
    }
    assertRecurringGroupStoppable(group);
    assertRevisionMatch(parsed.baseServerRevision, group.serverRevision, {
      entityType: "recurring_activity_group",
      id: validId,
    });

    if (group.state === "stopped") {
      return {
        group,
        cancelledActivities: [],
      };
    }

    const timestamp = now();
    if (
      parsed.cutoffAt !== undefined &&
      parsed.cutoffAt.getTime() < timestamp.getTime()
    ) {
      throw new InvariantViolationError(
        "cutoffAt cannot be earlier than current server time when stopping a recurring group",
        {
          code: "INVALID_TIME_RANGE",
          details: {
            now: timestamp.toISOString(),
            cutoffAt: parsed.cutoffAt.toISOString(),
          },
        },
      );
    }
    const cutoffAt = parsed.cutoffAt ?? timestamp;
    const nextRevision = computeNextRevision(group.serverRevision);

    const updatedGroup = await groupRepo.update(validUserId, group.id, {
      state: "stopped",
      stoppedAt: timestamp,
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: group.serverRevision,
    });

    changeRecords.push({
      userId: validUserId,
      entityType: "recurring_activity_group",
      entityId: updatedGroup.id,
      operationKind: "update",
      entityRevision: updatedGroup.serverRevision,
      payload: serializeForChangeLog({
        state: updatedGroup.state,
        stoppedAt: updatedGroup.stoppedAt,
      }),
    });

    const allActivities = await listGroupActivities(
      repos,
      validUserId,
      validId,
      { includeDeleted: true, includeArchived: true },
    );

    const cancelledActivities: Activity[] = [];
    for (const activity of allActivities) {
      if (!isMutableFutureOccurrence(activity, cutoffAt, timestamp)) {
        continue;
      }
      const nextActRev = computeNextRevision(activity.serverRevision);
      const cancelled = await repos.activities.update(
        validUserId,
        activity.id,
        {
          completionState: "cancelled",
          completedAt: null,
          updatedAt: timestamp,
          serverRevision: nextActRev,
          baseServerRevision: activity.serverRevision,
        },
      );
      cancelledActivities.push(cancelled);

      changeRecords.push({
        userId: validUserId,
        entityType: "activity",
        entityId: cancelled.id,
        relatedEntityId: updatedGroup.id,
        operationKind: "update",
        entityRevision: cancelled.serverRevision,
        payload: {
          completionState: "cancelled",
          completedAt: null,
        },
      });
    }

    // Append after the entity writes to keep row locks ahead of the change-log lock.
    for (const change of changeRecords) {
      await repos.changeLog.append(change);
    }

    return {
      group: updatedGroup,
      cancelledActivities: sortOccurrencesChronologically(cancelledActivities),
    };
  });
}

export async function softDeleteRecurringGroup(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<RecurringActivityGroup> {
  return executeSoftDeleteEntity({
    deps,
    userId,
    id,
    input,
    entityType: "recurring_activity_group",
    getRepo: requireRecurringGroupRepo,
  });
}

export async function restoreRecurringGroup(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<RecurringActivityGroup> {
  return executeRestoreEntity({
    deps,
    userId,
    id,
    input,
    entityType: "recurring_activity_group",
    getRepo: requireRecurringGroupRepo,
  });
}

export function assertGroupNotDeleted(
  group: RecurringActivityGroup,
  id: string,
): void {
  assertNotDeleted(group, "recurring_activity_group", id);
}
