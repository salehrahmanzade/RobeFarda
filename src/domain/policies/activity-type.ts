import type { Activity, ActivityType } from "../entities";
import { InvariantViolationError } from "../errors";
import { assertNotDeleted } from "./lifecycle";

export function assertActivityTypeImmutable(
  existingType: ActivityType,
  requestedType: ActivityType | undefined,
): void {
  if (requestedType !== undefined && requestedType !== existingType) {
    throw new InvariantViolationError(
      `Activity.type is immutable and cannot change from '${existingType}' to '${requestedType}'`,
      {
        code: "IMMUTABLE_TYPE_VIOLATION",
        details: {
          existingType,
          requestedType,
        },
      },
    );
  }
}

/**
 * Builds a fresh Activity draft for controlled type conversion (caller must
 * soft-delete the source activity in the same transaction and persist the new
 * record with `newId`).
 * - Always clears `recurringGroupId`, `occurrenceKey`, `generatedByRuleVersion`,
 *   `isDetached`, and `overriddenFields` (required so habits have `recurringGroupId = null`).
 * - Clears habit-only fields whenever `targetType !== 'habit'`.
 */
export function buildConvertedActivityDraft(
  source: Activity,
  targetType: ActivityType,
  newId: string,
  now: Date,
): Activity {
  assertNotDeleted(source, "activity", source.id);

  const isTargetHabit = targetType === "habit";
  const preserveHabitFields = isTargetHabit && source.type === "habit";

  return {
    id: newId,
    userId: source.userId,
    recurringGroupId: null,
    occurrenceKey: null,
    generatedByRuleVersion: null,
    isDetached: false,
    overriddenFields: [],
    type: targetType,
    title: source.title,
    description: source.description,
    scheduledAt: source.scheduledAt,
    dueAt: source.dueAt,
    plannedForDate: source.plannedForDate,
    isAllDay: source.isAllDay,
    isStarred: source.isStarred,
    priority: source.priority,
    sortKey: source.sortKey,
    estimatedDurationSeconds: source.estimatedDurationSeconds,
    completionState: isTargetHabit ? "open" : source.completionState,
    completedAt: isTargetHabit ? null : source.completedAt,
    habitScheduleRule: preserveHabitFields ? source.habitScheduleRule : null,
    habitTimezone: preserveHabitFields ? source.habitTimezone : null,
    habitMeasurement: preserveHabitFields ? source.habitMeasurement : null,
    habitTargetValue: preserveHabitFields ? source.habitTargetValue : null,
    habitTargetUnit: preserveHabitFields ? source.habitTargetUnit : null,
    habitAdviceTime: preserveHabitFields ? source.habitAdviceTime : null,
    archivedAt: null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    clientModifiedAt: null,
    serverRevision: 1,
  };
}
