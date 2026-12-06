import { elapsedTimeEntrySeconds, manualTimeEntryRange } from "../../domain/entities/time-entry";
import { ConflictError, InvariantViolationError, NotFoundError } from "../../domain/errors";
import { assertCanRestore, assertRevisionMatch, computeNextRevision } from "../../domain/policies";
import {
  createTimeEntrySchema, timeEntryActionSchema, timeEntryQuerySchema,
  type CreateTimeEntryInput, type TimeEntryActionInput, type TimeEntryQueryInput,
  type RevisionActionInput, type TimeEntriesDto, type TimeEntryDto,
} from "../../shared/contracts";
import type { RepositoryRegistry, UseCaseDeps } from "../ports";
import {
  parseInput, parseRevisionAction, requireEntityId, requireUserId, resolveDeps, serializeForChangeLog,
} from "./_shared/helpers";

function repository(repos: RepositoryRegistry) {
  if (!repos.timeEntries) throw new Error("Time entry repository is unavailable");
  return repos.timeEntries;
}

function assertInactive(entry: TimeEntryDto) {
  if (entry.entryKind !== "manual" && entry.startedAt && !entry.endedAt) {
    throw new InvariantViolationError("Stop the active session before changing its history", { code: "INVALID_LIFECYCLE_TRANSITION" });
  }
}

function log(repos: RepositoryRegistry, entry: TimeEntryDto, operationKind: "create" | "update" | "delete" | "restore") {
  return repos.changeLog.append({
    userId: entry.userId, entityType: "time_entry", entityId: entry.id,
    relatedEntityId: entry.activityId, operationKind, entityRevision: entry.serverRevision,
    payload: serializeForChangeLog({ ...entry }),
  });
}

export async function listTimeEntries(deps: UseCaseDeps, userId: string, input: TimeEntryQueryInput): Promise<TimeEntriesDto> {
  const owner = requireUserId(userId);
  const { activityId, before } = parseInput(timeEntryQuerySchema, input);
  const { uow, now } = resolveDeps(deps);
  return uow.execute(async (repos) => {
    const repo = repository(repos);
    const cursor = before ? await repo.find(owner, before) : null;
    if (before && (!cursor || (activityId && cursor.activityId !== activityId))) {
      throw NotFoundError.forEntity("time_entry", before);
    }
    const size = 25;
    const entries = await repo.history(owner, { limit: size + 1, activityId, before: cursor ?? undefined });
    return {
      entries: entries.slice(0, size), active: await repo.active(owner),
      totalSeconds: await repo.total(owner, activityId),
      nextBefore: entries.length > size ? entries[size - 1]!.id : null,
      serverTime: now(),
    };
  });
}

export async function createTimeEntry(deps: UseCaseDeps, userId: string, input: CreateTimeEntryInput): Promise<TimeEntryDto> {
  const owner = requireUserId(userId);
  const parsed = parseInput(createTimeEntrySchema, input);
  const { uow, now, idGenerator } = resolveDeps(deps);
  return uow.execute(async (repos) => {
    const repo = repository(repos);
    const timestamp = now();
    const manual = parsed.entryKind === "manual";
    const id = parsed.id ?? idGenerator();
    const target = parsed.entryKind === "focus_session" ? parsed.targetDurationSeconds : null;
    function isReplay(entry: TimeEntryDto | null): entry is TimeEntryDto {
      return entry !== null && entry.deletedAt === null && entry.activityId === parsed.activityId &&
        entry.entryKind === parsed.entryKind && entry.targetDurationSeconds === target &&
        (!manual || (entry.durationSeconds === parsed.durationSeconds && entry.note === (parsed.note ?? null) &&
          (!parsed.endedAt || entry.endedAt?.getTime() === parsed.endedAt.getTime())));
    }
    if (parsed.id) {
      const previous = await repo.find(owner, id);
      if (isReplay(previous)) return previous;
    }
    const activity = await repos.activities.findById(owner, parsed.activityId);
    if (!activity) throw NotFoundError.forEntity("activity", parsed.activityId);
    if (!manual && (activity.archivedAt || activity.completionState === "cancelled")) {
      throw new InvariantViolationError("Cannot start a timer for an inactive activity", { code: "INVALID_LIFECYCLE_TRANSITION" });
    }
    const entry: TimeEntryDto = {
      id, userId: owner, activityId: parsed.activityId, entryKind: parsed.entryKind,
      ...(manual ? manualTimeEntryRange(parsed.endedAt ?? timestamp, parsed.durationSeconds, timestamp)
        : { startedAt: timestamp, endedAt: null }),
      durationSeconds: manual ? parsed.durationSeconds : 0, targetDurationSeconds: target,
      distractionCount: 0, focusStatus: null, note: manual ? parsed.note ?? null : null,
      deletedAt: null, createdAt: timestamp, updatedAt: timestamp, serverRevision: 1,
    };
    if (!await repo.create(entry)) {
      const previous = parsed.id ? await repo.find(owner, id) : null;
      if (isReplay(previous)) return previous;
      throw ConflictError.revisionConflict("A timer is already running or this entry ID is in use");
    }
    await log(repos, entry, "create");
    return entry;
  });
}

export async function applyTimeEntryAction(deps: UseCaseDeps, userId: string, id: string, input: TimeEntryActionInput) {
  const action = parseInput(timeEntryActionSchema, input);
  return mutateEntry(deps, userId, id, "update", action.baseServerRevision, (entry, timestamp) => {
    if (action.action === "edit") {
      assertInactive(entry);
      if (entry.entryKind !== "manual" && (action.endedAt !== undefined || action.durationSeconds !== undefined)) {
        throw new InvariantViolationError("Only manual duration and timestamps can be edited");
      }
      const durationSeconds = action.durationSeconds ?? entry.durationSeconds;
      const range = action.endedAt !== undefined || action.durationSeconds !== undefined
        ? manualTimeEntryRange(action.endedAt ?? entry.endedAt ?? entry.createdAt, durationSeconds, timestamp)
        : {};
      return { ...entry, ...range, durationSeconds, note: action.note === undefined ? entry.note : action.note };
    }
    if (entry.entryKind === "manual" || !entry.startedAt || entry.endedAt) {
      throw new InvariantViolationError("An active timer is required", { code: "INVALID_LIFECYCLE_TRANSITION" });
    }
    if (action.action === "distraction") {
      if (entry.entryKind !== "focus_session") throw new InvariantViolationError("A focus session is required");
      return { ...entry, distractionCount: Math.min(2_147_483_647, entry.distractionCount + 1) };
    }
    const endedAt = timestamp > entry.startedAt ? timestamp : entry.startedAt;
    const durationSeconds = elapsedTimeEntrySeconds(entry.startedAt, endedAt);
    return {
      ...entry, endedAt, durationSeconds, note: action.note === undefined ? entry.note : action.note,
      focusStatus: entry.entryKind === "focus_session"
        ? durationSeconds >= (entry.targetDurationSeconds ?? Infinity) ? "completed" : "abandoned"
        : null,
    };
  }, action.action === "stop");
}

async function mutateEntry(
  deps: UseCaseDeps, userId: string, id: string, operation: "update" | "delete" | "restore", revision: number | undefined,
  transform: (entry: TimeEntryDto, timestamp: Date) => TimeEntryDto, replayStop = false,
) {
  const owner = requireUserId(userId);
  const entryId = requireEntityId(id);
  const { uow, now } = resolveDeps(deps);
  return uow.execute(async (repos) => {
    const repo = repository(repos);
    const entry = await repo.find(owner, entryId, true);
    if (!entry || (entry.deletedAt && operation !== "restore")) throw NotFoundError.forEntity("time_entry", entryId);
    if (operation === "restore") assertCanRestore(entry, "time_entry", id);
    if (replayStop && entry.entryKind !== "manual" && entry.startedAt && entry.endedAt) return entry;
    assertRevisionMatch(revision, entry.serverRevision, { id, entityType: "time_entry" });
    const timestamp = now();
    const updated = await repo.update({
      ...transform(entry, timestamp), updatedAt: timestamp, serverRevision: computeNextRevision(entry.serverRevision),
    }, entry.serverRevision, operation === "restore");
    await log(repos, updated, operation);
    return updated;
  });
}

export function softDeleteTimeEntry(deps: UseCaseDeps, userId: string, id: string, input?: RevisionActionInput) {
  return mutateEntry(deps, userId, id, "delete", parseRevisionAction(input), (entry, timestamp) => {
    assertInactive(entry);
    return { ...entry, deletedAt: timestamp };
  });
}

export function restoreTimeEntry(deps: UseCaseDeps, userId: string, id: string, input?: RevisionActionInput) {
  return mutateEntry(deps, userId, id, "restore", parseRevisionAction(input), (entry) => {
    assertInactive(entry);
    return { ...entry, deletedAt: null };
  });
}
