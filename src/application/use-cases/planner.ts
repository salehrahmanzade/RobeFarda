import { NotFoundError, ValidationError } from "../../domain/errors";
import { assertTimeBlockSchedule, type TimeBlock } from "../../domain/entities/time-block";
import { assertCanRestore, assertRevisionMatch, computeNextRevision } from "../../domain/policies";
import {
  createTimeBlockSchema,
  ianaTimeZoneSchema,
  plannerQuerySchema,
  updateTimeBlockSchema,
  type CreateTimeBlockInput,
  type PlannerDto,
  type PlannerQueryInput,
  type RevisionActionInput,
  type UpdateTimeBlockInput,
} from "../../shared/contracts";
import {
  addDaysToIsoDate,
  formatLocalIsoDate,
  getJalaliWeekdayIndex,
  getGregorianDayOfWeek,
  getLocalDayBoundsUtc,
  isValidIsoDate,
  parseIsoDate,
} from "../../shared/date-time";
import type { RepositoryRegistry, UseCaseDeps } from "../ports";
import {
  parseInput,
  parseRevisionAction,
  requireEntityId,
  requireUserId,
  resolveDeps,
  serializeForChangeLog,
} from "./_shared/helpers";

function plannerRepository(repos: RepositoryRegistry) {
  if (!repos.planner) throw new Error("Planner repository is unavailable");
  return repos.planner;
}

export async function getPlanner(
  deps: UseCaseDeps,
  userId: string,
  timezone: string,
  input: PlannerQueryInput,
): Promise<PlannerDto> {
  const owner = requireUserId(userId);
  const zone = parseInput(ianaTimeZoneSchema, timezone);
  const query = parseInput(plannerQuerySchema, input);
  const { year, month, day } = parseIsoDate(query.date);
  const daysCount = query.view === "day" ? 1 : 7;
  const startDate = query.view === "day" ? query.date : addDaysToIsoDate(
    query.date, -getJalaliWeekdayIndex(getGregorianDayOfWeek(year, month, day)),
  );
  const endDateExclusive = addDaysToIsoDate(startDate, daysCount);
  const dates = Array.from({ length: daysCount }, (_, i) => addDaysToIsoDate(startDate, i));
  let bounds: { date: string; startUtc: Date; endUtc: Date }[];
  try {
    bounds = dates.map((date) => ({ date, ...getLocalDayBoundsUtc(date, zone) }));
  } catch (cause) {
    throw new ValidationError("Date is outside the supported planner calendar", { cause });
  }
  const range = { startDate, endDateExclusive, startsAt: bounds[0]!.startUtc, endsAt: bounds.at(-1)!.endUtc };

  return deps.uow.execute(async (repos) => {
    const repo = plannerRepository(repos);
    const queueSize = 25;
    const activities = await repo.listActivities(owner, range);
    const blocks = await repo.listBlocks(owner, range);
    const queue = await repo.listQueue(owner, queueSize + 1, query.queueAfter);
    const dayActivities = activities.map(({ occurrenceKey, overriddenFields, ...activity }) => {
      const nominalDate = occurrenceKey?.slice(0, 10);
      const scheduledDate = activity.scheduledAt === null ? null :
        activity.isAllDay && nominalDate && isValidIsoDate(nominalDate) &&
        !overriddenFields.includes("scheduledAt") && !overriddenFields.includes("isAllDay")
          ? nominalDate
          : formatLocalIsoDate(activity.scheduledAt, zone);
      return { activity, scheduledDate, dueDate: activity.dueAt && formatLocalIsoDate(activity.dueAt, zone) };
    });
    const localBlocks = blocks.map((block) => ({
      block,
      startDate: block.isAllDay ? formatLocalIsoDate(block.startsAt, block.timezone) : null,
      endDate: block.isAllDay ? formatLocalIsoDate(block.endsAt, block.timezone) : null,
    }));
    return {
      timezone: zone,
      days: bounds.map(({ date, startUtc, endUtc }) => ({
        date,
        startsAt: startUtc,
        endsAt: endUtc,
        allDayActivities: dayActivities.filter((row) => row.scheduledDate === date && row.activity.isAllDay).map((row) => row.activity),
        timedActivities: dayActivities.filter((row) => row.scheduledDate === date && !row.activity.isAllDay).map((row) => row.activity),
        deadlines: dayActivities.filter((row) => row.dueDate === date).map((row) => row.activity),
        myDay: dayActivities.filter((row) => row.activity.plannedForDate === date).map((row) => row.activity),
        blocks: localBlocks.filter(({ block, startDate: start, endDate: end }) => start && end
          ? start <= date && date < end
          : block.startsAt < endUtc && block.endsAt > startUtc,
        ).map((row) => row.block),
      })),
      queue: queue.slice(0, queueSize),
      nextQueueAfter: queue.length > queueSize ? queue[queueSize - 1]!.id : null,
    };
  });
}

async function assertLink(repos: RepositoryRegistry, block: TimeBlock) {
  if (block.activityId && !await repos.activities.findById(block.userId, block.activityId)) {
    throw NotFoundError.forEntity("activity", block.activityId);
  }
}

async function appendBlockChange(repos: RepositoryRegistry, block: TimeBlock, operationKind: "create" | "update" | "delete" | "restore") {
  await repos.changeLog.append({
    userId: block.userId,
    entityType: "time_block",
    entityId: block.id,
    operationKind,
    entityRevision: block.serverRevision,
    payload: serializeForChangeLog({ ...block }),
  });
}

export async function createTimeBlock(deps: UseCaseDeps, userId: string, input: CreateTimeBlockInput) {
  const owner = requireUserId(userId);
  const fields = parseInput(createTimeBlockSchema, input);
  const { uow, now, idGenerator } = resolveDeps(deps);
  const timestamp = now();
  const block = {
    ...fields, id: idGenerator(), userId: owner, createdAt: timestamp, updatedAt: timestamp,
    deletedAt: null, serverRevision: 1,
  };
  assertTimeBlockSchedule(block);
  return uow.execute(async (repos) => {
    await assertLink(repos, block);
    const created = await plannerRepository(repos).createBlock(block);
    await appendBlockChange(repos, created, "create");
    return created;
  });
}

export async function getTimeBlock(deps: UseCaseDeps, userId: string, id: string) {
  const owner = requireUserId(userId);
  const blockId = requireEntityId(id);
  return deps.uow.execute(async (repos) => {
    const block = await plannerRepository(repos).findBlock(owner, blockId);
    if (!block) throw NotFoundError.forEntity("time_block", blockId);
    return block;
  });
}

async function mutateBlock(
  deps: UseCaseDeps, userId: string, id: string,
  operation: "update" | "delete" | "restore",
  baseServerRevision: number | undefined,
  patch: Partial<TimeBlock> = {},
) {
  const owner = requireUserId(userId);
  const blockId = requireEntityId(id);
  const { uow, now } = resolveDeps(deps);
  return uow.execute(async (repos) => {
    const repo = plannerRepository(repos);
    const restoring = operation === "restore";
    const existing = await repo.findBlock(owner, blockId, restoring);
    if (!existing) throw NotFoundError.forEntity("time_block", blockId);
    if (restoring) assertCanRestore(existing, "time_block", blockId);
    assertRevisionMatch(baseServerRevision, existing.serverRevision, { entityType: "time_block", id: blockId });
    const updatedAt = now();
    const updated = {
      ...existing, ...patch, updatedAt,
      deletedAt: operation === "delete" ? updatedAt : null,
      serverRevision: computeNextRevision(existing.serverRevision),
    };
    if (operation === "update") {
      assertTimeBlockSchedule(updated);
      if (updated.activityId !== existing.activityId) await assertLink(repos, updated);
    }
    const saved = await repo.updateBlock(updated, existing.serverRevision, restoring);
    await appendBlockChange(repos, saved, operation);
    return saved;
  });
}

export function updateTimeBlock(deps: UseCaseDeps, userId: string, id: string, input: UpdateTimeBlockInput) {
  const { baseServerRevision, ...patch } = parseInput(updateTimeBlockSchema, input);
  return mutateBlock(deps, userId, id, "update", baseServerRevision, patch);
}

export function softDeleteTimeBlock(deps: UseCaseDeps, userId: string, id: string, input?: RevisionActionInput) {
  return mutateBlock(deps, userId, id, "delete", parseRevisionAction(input));
}

export function restoreTimeBlock(deps: UseCaseDeps, userId: string, id: string, input?: RevisionActionInput) {
  return mutateBlock(deps, userId, id, "restore", parseRevisionAction(input));
}
