import type { Activity } from "../../../domain/entities";
import { ConflictError, InvariantViolationError, NotFoundError } from "../../../domain/errors";
import { computeNextRevision, getHabitTodayIso } from "../../../domain/policies";
import type { HabitTargetVersionDto } from "../../../shared/contracts";
import type { ChangeLogRecordInput, RepositoryRegistry, UseCaseDeps } from "../../ports";
import { requireEntityId, requireUserId, serializeForChangeLog } from "../_shared/helpers";

type HabitTarget = Pick<HabitTargetVersionDto, "measurement" | "targetValue" | "unit">;

function target(activity: Activity): HabitTarget {
  return {
    measurement: activity.habitMeasurement ?? "boolean",
    targetValue: activity.habitTargetValue,
    unit: activity.habitTargetUnit,
  };
}

function sameTarget(left: HabitTarget, right: HabitTarget) {
  return left.measurement === right.measurement && left.targetValue === right.targetValue && left.unit === right.unit;
}

export async function writeHabitTargetChanges(
  repos: RepositoryRegistry,
  activity: Activity,
  previous: Activity | null,
  timestamp: Date,
  idGenerator: () => string,
): Promise<readonly ChangeLogRecordInput[]> {
  const repo = repos.habitTargets;
  if (activity.type !== "habit" || !repo) return [];
  const nextTarget = target(activity);
  if (previous && sameTarget(target(previous), nextTarget)) return [];
  const zone = await repo.accountTimezone(activity.userId);
  // Keep the date boundary in the timezone in effect before this edit.
  const today = getHabitTodayIso(previous ?? activity, zone, timestamp);
  const birth = getHabitTodayIso(previous ?? activity, zone, activity.createdAt);
  const versions = previous ? await repo.list(activity.userId, activity.id) : [];
  const current = versions[0];
  if (current && (today < current.effectiveFrom || current.effectiveTo !== null)) {
    throw ConflictError.revisionConflict("The new target date would change existing history", { effectiveFrom: today });
  }
  const changes: ChangeLogRecordInput[] = [];
  function record(version: HabitTargetVersionDto, operationKind: "create" | "update") {
    changes.push({
      userId: activity.userId, entityType: "habit_target_version", entityId: version.id, relatedEntityId: activity.id,
      operationKind, entityRevision: version.serverRevision, payload: serializeForChangeLog({ ...version }),
    });
  }
  const insert = async (value: HabitTarget, from: string, to: string | null) => {
    record(await repo.create({
      ...value, id: idGenerator(), userId: activity.userId, activityId: activity.id,
      effectiveFrom: from, effectiveTo: to, createdAt: timestamp, updatedAt: timestamp, deletedAt: null, serverRevision: 1,
    }), "create");
  };
  if (current?.effectiveFrom === today) {
    record(await repo.update({
      ...current, ...nextTarget, updatedAt: timestamp, serverRevision: computeNextRevision(current.serverRevision),
    }), "update");
    return changes;
  }
  if (current) {
    record(await repo.update({
      ...current, effectiveTo: today, updatedAt: timestamp, serverRevision: computeNextRevision(current.serverRevision),
    }), "update");
  } else if (previous && birth < today) {
    await insert(target(previous), birth, today);
  }
  await insert(nextTarget, previous ? today : birth, null);
  return changes;
}

export async function listHabitTargets(deps: UseCaseDeps, userId: string, id: string) {
  const owner = requireUserId(userId);
  const activityId = requireEntityId(id);
  return deps.uow.execute(async (repos) => {
    const habit = await repos.activities.findById(owner, activityId);
    if (!habit) throw NotFoundError.forEntity("activity", activityId);
    if (habit.type !== "habit") throw new InvariantViolationError("Target history requires a habit");
    if (!repos.habitTargets) throw new Error("Habit target repository is unavailable");
    return repos.habitTargets.list(owner, activityId);
  });
}
