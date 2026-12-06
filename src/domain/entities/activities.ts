import { isValidIanaTimeZone, isValidIsoDate } from "../../shared/date-time";
import { DEFAULT_SORT_KEY } from "../../shared/sort-key";
import { InvariantViolationError, ValidationError } from "../errors";

export type ActivityType = "task" | "todo" | "habit";
export type CompletionState = "open" | "completed" | "cancelled";
export type HabitMeasurement = "boolean" | "quantity" | "duration";
export type CalendarSystem = "gregorian" | "jalali";
export type MonthDayOverflowPolicy = "skip" | "clamp_last_day";
export type RecurringGroupState = "active" | "stopped" | "archived";

export interface RecurringActivityGroup {
  readonly id: string;
  readonly userId: string;
  readonly title: string | null;
  readonly activityType: "task" | "todo";
  readonly recurrenceRule: Record<string, unknown>;
  readonly ruleVersion: number;
  readonly calendarSystem: CalendarSystem;
  readonly monthDayOverflowPolicy: MonthDayOverflowPolicy;
  readonly timezone: string;
  readonly startsAt: Date;
  readonly endsAt: Date | null;
  readonly generationUntil: Date | null;
  readonly state: RecurringGroupState;
  readonly stoppedAt: Date | null;
  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export interface RecurrenceRuleVersion {
  readonly id: string;
  readonly userId: string;
  readonly recurringGroupId: string;
  readonly ruleVersion: number;
  readonly effectiveFrom: Date;
  readonly ruleJson: Record<string, unknown>;
  readonly createdAt: Date;
}

export interface Activity {
  readonly id: string;
  readonly userId: string;
  readonly recurringGroupId: string | null;
  readonly occurrenceKey: string | null;
  readonly generatedByRuleVersion: number | null;
  readonly isDetached: boolean;
  readonly overriddenFields: readonly string[];

  readonly type: ActivityType;
  readonly title: string;
  readonly description: string | null;

  readonly scheduledAt: Date | null;
  readonly dueAt: Date | null;
  readonly plannedForDate: string | null; // YYYY-MM-DD
  readonly isAllDay: boolean;
  readonly isStarred: boolean;
  readonly priority: number; // 0..3
  readonly sortKey: string;

  readonly estimatedDurationSeconds: number | null;
  readonly completionState: CompletionState;
  readonly completedAt: Date | null;

  readonly habitScheduleRule: Record<string, unknown> | null;
  readonly habitTimezone: string | null;
  readonly habitMeasurement: HabitMeasurement | null;
  readonly habitTargetValue: number | null;
  readonly habitTargetUnit: string | null;
  readonly habitAdviceTime: string | null;

  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export interface ActivityStep {
  readonly id: string;
  readonly userId: string;
  readonly activityId: string;
  readonly title: string;
  readonly isCompleted: boolean;
  readonly sortKey: string;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export interface HabitTargetVersion {
  readonly id: string;
  readonly userId: string;
  readonly activityId: string;
  readonly effectiveFrom: string; // YYYY-MM-DD
  readonly effectiveTo: string | null; // YYYY-MM-DD
  readonly measurement: HabitMeasurement;
  readonly targetValue: number | null;
  readonly unit: string | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly serverRevision: number;
}

export interface HabitCheckin {
  readonly id: string;
  readonly userId: string;
  readonly activityId: string;
  readonly occurrenceDate: string; // YYYY-MM-DD
  readonly isCompleted: boolean;
  readonly recordedValue: number | null;
  readonly note: string | null;
  readonly recordedAt: Date;
  readonly clientRecordedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly updatedAt: Date;
  readonly serverRevision: number;
}

export function isHabitActivity(activity: Pick<Activity, "type">): boolean {
  return activity.type === "habit";
}

export function isRecurringInstance(
  activity: Pick<Activity, "recurringGroupId">,
): boolean {
  return activity.recurringGroupId !== null;
}

export function isCompletedActivity(
  activity: Pick<Activity, "completionState">,
): boolean {
  return activity.completionState === "completed";
}

export function isCancelledActivity(
  activity: Pick<Activity, "completionState">,
): boolean {
  return activity.completionState === "cancelled";
}

export function assertHabitHasNoRecurringGroup(
  type: ActivityType,
  recurringGroupId: string | null | undefined,
): void {
  if (type === "habit" && recurringGroupId != null) {
    throw new InvariantViolationError(
      "Habit activities cannot belong to a recurring_activity_group",
      {
        code: "INVARIANT_VIOLATION",
        details: { type, recurringGroupId },
      },
    );
  }
}

export function assertHabitCompletionStateAllowed(
  type: ActivityType,
  completionState: CompletionState,
): void {
  if (type === "habit" && completionState === "completed") {
    throw new InvariantViolationError(
      "Habit activities cannot have completionState 'completed'; daily completion belongs in habit_checkins",
      {
        code: "INVALID_LIFECYCLE_TRANSITION",
        details: { type, completionState },
      },
    );
  }
}

export function assertActivityPriority(priority: number): void {
  if (!Number.isInteger(priority) || priority < 0 || priority > 3) {
    throw new ValidationError("Activity priority must be an integer between 0 and 3", {
      details: { priority },
    });
  }
}

export interface CreateActivityEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly type?: ActivityType;
  readonly title: string;
  readonly description?: string | null;
  readonly recurringGroupId?: string | null;
  readonly occurrenceKey?: string | null;
  readonly generatedByRuleVersion?: number | null;
  readonly isDetached?: boolean;
  readonly overriddenFields?: readonly string[];
  readonly scheduledAt?: Date | null;
  readonly dueAt?: Date | null;
  readonly plannedForDate?: string | null;
  readonly isAllDay?: boolean;
  readonly isStarred?: boolean;
  readonly priority?: number;
  readonly sortKey?: string;
  readonly estimatedDurationSeconds?: number | null;
  readonly completionState?: CompletionState;
  readonly completedAt?: Date | null;
  readonly habitScheduleRule?: Record<string, unknown> | null;
  readonly habitTimezone?: string | null;
  readonly habitMeasurement?: HabitMeasurement | null;
  readonly habitTargetValue?: number | null;
  readonly habitTargetUnit?: string | null;
  readonly habitAdviceTime?: string | null;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createActivityEntity(params: CreateActivityEntityParams): Activity {
  const title = params.title.trim();
  if (title.length === 0) {
    throw new ValidationError("Activity title cannot be empty", {
      details: { field: "title" },
    });
  }

  const type: ActivityType = params.type ?? "todo";
  const recurringGroupId = params.recurringGroupId ?? null;
  assertHabitHasNoRecurringGroup(type, recurringGroupId);

  const priority = params.priority ?? 0;
  assertActivityPriority(priority);

  if (
    params.estimatedDurationSeconds !== null &&
    params.estimatedDurationSeconds !== undefined &&
    (!Number.isInteger(params.estimatedDurationSeconds) ||
      params.estimatedDurationSeconds < 0)
  ) {
    throw new ValidationError(
      "estimatedDurationSeconds must be a non-negative integer",
      { details: { estimatedDurationSeconds: params.estimatedDurationSeconds } },
    );
  }

  if (
    params.habitTimezone !== null &&
    params.habitTimezone !== undefined &&
    !isValidIanaTimeZone(params.habitTimezone)
  ) {
    throw new ValidationError("habitTimezone must be a valid IANA timezone", {
      details: { habitTimezone: params.habitTimezone },
    });
  }

  const completionState: CompletionState = params.completionState ?? "open";
  assertHabitCompletionStateAllowed(type, completionState);
  const completedAt =
    params.completedAt !== undefined
      ? params.completedAt
      : completionState === "completed"
        ? params.now
        : null;

  return {
    id: params.id,
    userId: params.userId,
    recurringGroupId,
    occurrenceKey: params.occurrenceKey ?? null,
    generatedByRuleVersion: params.generatedByRuleVersion ?? null,
    isDetached: params.isDetached ?? false,
    overriddenFields: params.overriddenFields ?? [],
    type,
    title,
    description: params.description ?? null,
    scheduledAt: params.scheduledAt ?? null,
    dueAt: params.dueAt ?? null,
    plannedForDate: params.plannedForDate ?? null,
    isAllDay: params.isAllDay ?? false,
    isStarred: params.isStarred ?? false,
    priority,
    sortKey: params.sortKey ?? DEFAULT_SORT_KEY,
    estimatedDurationSeconds: params.estimatedDurationSeconds ?? null,
    completionState,
    completedAt,
    habitScheduleRule: type === "habit" ? (params.habitScheduleRule ?? null) : null,
    habitTimezone: type === "habit" ? (params.habitTimezone ?? null) : null,
    habitMeasurement: type === "habit" ? (params.habitMeasurement ?? null) : null,
    habitTargetValue: type === "habit" ? (params.habitTargetValue ?? null) : null,
    habitTargetUnit: type === "habit" ? (params.habitTargetUnit ?? null) : null,
    habitAdviceTime: type === "habit" ? (params.habitAdviceTime ?? null) : null,
    archivedAt: null,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}

export interface CreateActivityStepEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly activityId: string;
  readonly title: string;
  readonly isCompleted?: boolean;
  readonly sortKey?: string;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createActivityStepEntity(
  params: CreateActivityStepEntityParams,
): ActivityStep {
  const title = params.title.trim();
  if (title.length === 0) {
    throw new ValidationError("ActivityStep title cannot be empty", {
      details: { field: "title" },
    });
  }
  return {
    id: params.id,
    userId: params.userId,
    activityId: params.activityId,
    title,
    isCompleted: params.isCompleted ?? false,
    sortKey: params.sortKey ?? DEFAULT_SORT_KEY,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}

export interface CreateHabitCheckinEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly activityId: string;
  readonly occurrenceDate: string;
  readonly isCompleted: boolean;
  readonly recordedValue?: number | null;
  readonly note?: string | null;
  readonly recordedAt?: Date;
  readonly clientRecordedAt?: Date | null;
  readonly now: Date;
}

export function createHabitCheckinEntity(
  params: CreateHabitCheckinEntityParams,
): HabitCheckin {
  if (!isValidIsoDate(params.occurrenceDate)) {
    throw new ValidationError("occurrenceDate must be a valid YYYY-MM-DD date", {
      details: { field: "occurrenceDate", occurrenceDate: params.occurrenceDate },
    });
  }

  if (
    params.recordedValue !== null &&
    params.recordedValue !== undefined &&
    (!Number.isFinite(params.recordedValue) || params.recordedValue < 0)
  ) {
    throw new ValidationError(
      "recordedValue must be a finite non-negative number",
      {
        details: { field: "recordedValue", recordedValue: params.recordedValue },
      },
    );
  }

  return {
    id: params.id,
    userId: params.userId,
    activityId: params.activityId,
    occurrenceDate: params.occurrenceDate,
    isCompleted: params.isCompleted,
    recordedValue: params.recordedValue ?? null,
    note: params.note ?? null,
    recordedAt: params.recordedAt ?? params.now,
    clientRecordedAt: params.clientRecordedAt ?? null,
    deletedAt: null,
    updatedAt: params.now,
    serverRevision: 1,
  };
}

export interface CreateRecurringActivityGroupEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly activityType: "task" | "todo" | ActivityType;
  readonly recurrenceRule: Record<string, unknown>;
  readonly ruleVersion?: number;
  readonly calendarSystem?: CalendarSystem;
  readonly monthDayOverflowPolicy?: MonthDayOverflowPolicy;
  readonly timezone: string;
  readonly startsAt: Date;
  readonly endsAt?: Date | null;
  readonly generationUntil?: Date | null;
  readonly state?: RecurringGroupState;
  readonly stoppedAt?: Date | null;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createRecurringActivityGroupEntity(
  params: CreateRecurringActivityGroupEntityParams,
): RecurringActivityGroup {
  if (params.activityType !== "task" && params.activityType !== "todo") {
    throw new InvariantViolationError(
      "Recurring activity groups only support 'task' and 'todo' activity types",
      {
        code: "INVARIANT_VIOLATION",
        details: { activityType: params.activityType },
      },
    );
  }

  const title = params.title.trim();
  if (title.length === 0) {
    throw new ValidationError("Recurring activity group title cannot be empty", {
      details: { field: "title" },
    });
  }

  if (!isValidIanaTimeZone(params.timezone)) {
    throw new ValidationError("timezone must be a valid IANA timezone", {
      details: { field: "timezone", timezone: params.timezone },
    });
  }

  if (
    !(params.startsAt instanceof Date) ||
    Number.isNaN(params.startsAt.getTime())
  ) {
    throw new ValidationError("startsAt must be a valid Date", {
      details: { field: "startsAt" },
    });
  }

  const endsAt = params.endsAt ?? null;
  if (endsAt !== null) {
    if (!(endsAt instanceof Date) || Number.isNaN(endsAt.getTime())) {
      throw new ValidationError("endsAt must be a valid Date", {
        details: { field: "endsAt" },
      });
    }
    if (endsAt.getTime() < params.startsAt.getTime()) {
      throw new InvariantViolationError(
        "endsAt must be greater than or equal to startsAt",
        {
          code: "INVALID_TIME_RANGE",
          details: {
            startsAt: params.startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
          },
        },
      );
    }
  }

  const ruleVersion = params.ruleVersion ?? 1;
  if (!Number.isInteger(ruleVersion) || ruleVersion < 1) {
    throw new ValidationError("ruleVersion must be a positive integer", {
      details: { field: "ruleVersion", ruleVersion },
    });
  }

  if (
    typeof params.recurrenceRule !== "object" ||
    params.recurrenceRule === null ||
    Array.isArray(params.recurrenceRule)
  ) {
    throw new ValidationError("recurrenceRule must be an object", {
      details: { field: "recurrenceRule" },
    });
  }

  return {
    id: params.id,
    userId: params.userId,
    title,
    activityType: params.activityType,
    recurrenceRule: { ...params.recurrenceRule },
    ruleVersion,
    calendarSystem: params.calendarSystem ?? "gregorian",
    monthDayOverflowPolicy: params.monthDayOverflowPolicy ?? "skip",
    timezone: params.timezone,
    startsAt: params.startsAt,
    endsAt,
    generationUntil: params.generationUntil ?? null,
    state: params.state ?? "active",
    stoppedAt: params.stoppedAt ?? null,
    archivedAt: null,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}

export interface CreateRecurrenceRuleVersionEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly recurringGroupId: string;
  readonly ruleVersion: number;
  readonly effectiveFrom: Date;
  readonly ruleJson: Record<string, unknown>;
  readonly now: Date;
}

export function createRecurrenceRuleVersionEntity(
  params: CreateRecurrenceRuleVersionEntityParams,
): RecurrenceRuleVersion {
  if (!Number.isInteger(params.ruleVersion) || params.ruleVersion < 1) {
    throw new ValidationError("ruleVersion must be a positive integer", {
      details: { field: "ruleVersion", ruleVersion: params.ruleVersion },
    });
  }

  if (
    !(params.effectiveFrom instanceof Date) ||
    Number.isNaN(params.effectiveFrom.getTime())
  ) {
    throw new ValidationError("effectiveFrom must be a valid Date", {
      details: { field: "effectiveFrom" },
    });
  }

  if (
    typeof params.ruleJson !== "object" ||
    params.ruleJson === null ||
    Array.isArray(params.ruleJson)
  ) {
    throw new ValidationError("ruleJson must be an object", {
      details: { field: "ruleJson" },
    });
  }

  return {
    id: params.id,
    userId: params.userId,
    recurringGroupId: params.recurringGroupId,
    ruleVersion: params.ruleVersion,
    effectiveFrom: params.effectiveFrom,
    ruleJson: { ...params.ruleJson },
    createdAt: params.now,
  };
}
