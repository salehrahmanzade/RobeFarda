import { z } from "zod";
import {
  compareIsoDates,
  gregorianToJdn,
  isValidIsoDate,
  parseIsoDate,
} from "../date-time";
import {
  baseServerRevisionSchema,
  ianaTimeZoneSchema,
  isoDateSchema,
  listQuerySchema,
  serverRevisionSchema,
  sortKeySchema,
  timeOfDaySchema,
  timestampInputSchema,
  uuidSchema,
} from "./common";

export const activityTypeSchema = z.enum(["task", "todo", "habit"]);
export const completionStateSchema = z.enum(["open", "completed", "cancelled"]);
export const habitMeasurementSchema = z.enum([
  "boolean",
  "quantity",
  "duration",
]);
const habitTargetValueSchema = z.number().refine(isValidHabitRecordedValue, "Expected a nonnegative value with at most three decimal places").nullable();

export const habitTargetVersionDtoSchema = z.object({
  id: uuidSchema, userId: uuidSchema, activityId: uuidSchema, effectiveFrom: isoDateSchema,
  effectiveTo: isoDateSchema.nullable(), measurement: habitMeasurementSchema, targetValue: habitTargetValueSchema,
  unit: z.string().nullable(), createdAt: z.date(), updatedAt: z.date(), deletedAt: z.date().nullable(), serverRevision: serverRevisionSchema,
});
export type HabitTargetVersionDto = z.infer<typeof habitTargetVersionDtoSchema>;
export const habitReportQuerySchema = z.strictObject({
  date: isoDateSchema,
  view: z.enum(["month", "year"]).default("month"),
});
export type HabitReportQueryInput = z.input<typeof habitReportQuerySchema>;
export type HabitReportDto = {
  readonly fromDate: string;
  readonly throughDate: string;
  readonly completed: number;
  readonly missed: number;
  readonly completionRate: number;
  readonly months: readonly {
    readonly month: number;
    readonly completed: number;
    readonly missed: number;
  }[];
};

export const createActivitySchema = z.object({
  title: z.string().trim().min(1).max(240),
  type: activityTypeSchema.optional().default("todo"),
  description: z.string().max(50000).nullable().optional(),
  scheduledAt: timestampInputSchema.nullable().optional(),
  dueAt: timestampInputSchema.nullable().optional(),
  plannedForDate: isoDateSchema.nullable().optional(),
  isAllDay: z.boolean().optional().default(false),
  isStarred: z.boolean().optional().default(false),
  priority: z.number().int().min(0).max(3).optional().default(0),
  sortKey: sortKeySchema.optional(),
  estimatedDurationSeconds: z.number().int().min(0).nullable().optional(),
  completionState: completionStateSchema.optional().default("open"),
  habitScheduleRule: z.record(z.string(), z.unknown()).nullable().optional(),
  habitTimezone: ianaTimeZoneSchema.nullable().optional(),
  habitMeasurement: habitMeasurementSchema.nullable().optional(),
  habitTargetValue: habitTargetValueSchema.optional(),
  habitTargetUnit: z.string().trim().min(1).max(32).nullable().optional(),
  habitAdviceTime: timeOfDaySchema.nullable().optional(),
});

export const updateActivitySchema = z.object({
  // Accepted only so the application/domain layer can strictly reject immutable type changes.
  type: activityTypeSchema.optional(),
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().max(50000).nullable().optional(),
  scheduledAt: timestampInputSchema.nullable().optional(),
  dueAt: timestampInputSchema.nullable().optional(),
  plannedForDate: isoDateSchema.nullable().optional(),
  isAllDay: z.boolean().optional(),
  isStarred: z.boolean().optional(),
  priority: z.number().int().min(0).max(3).optional(),
  sortKey: sortKeySchema.optional(),
  estimatedDurationSeconds: z.number().int().min(0).nullable().optional(),
  completionState: completionStateSchema.optional(),
  habitScheduleRule: z.record(z.string(), z.unknown()).nullable().optional(),
  habitTimezone: ianaTimeZoneSchema.nullable().optional(),
  habitMeasurement: habitMeasurementSchema.nullable().optional(),
  habitTargetValue: habitTargetValueSchema.optional(),
  habitTargetUnit: z.string().trim().min(1).max(32).nullable().optional(),
  habitAdviceTime: timeOfDaySchema.nullable().optional(),
  baseServerRevision: baseServerRevisionSchema,
});

export const convertActivityTypeSchema = z.object({
  targetType: activityTypeSchema,
  baseServerRevision: baseServerRevisionSchema,
});

export const activityQuerySchema = listQuerySchema.extend({
  inactiveOnly: z.boolean().optional(),
  type: activityTypeSchema.optional(),
  completionState: completionStateSchema.optional(),
  plannedForDate: isoDateSchema.optional(),
  isStarred: z.boolean().optional(),
});

export const activityDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  recurringGroupId: uuidSchema.nullable(),
  occurrenceKey: z.string().nullable(),
  generatedByRuleVersion: z.number().int().nullable(),
  isDetached: z.boolean(),
  overriddenFields: z.array(z.string()),
  type: activityTypeSchema,
  title: z.string(),
  description: z.string().nullable(),
  scheduledAt: z.date().nullable(),
  dueAt: z.date().nullable(),
  plannedForDate: isoDateSchema.nullable(),
  isAllDay: z.boolean(),
  isStarred: z.boolean(),
  priority: z.number().int().min(0).max(3),
  sortKey: z.string(),
  estimatedDurationSeconds: z.number().int().nullable(),
  completionState: completionStateSchema,
  completedAt: z.date().nullable(),
  habitScheduleRule: z.record(z.string(), z.unknown()).nullable(),
  habitTimezone: z.string().nullable(),
  habitMeasurement: habitMeasurementSchema.nullable(),
  habitTargetValue: z.number().nullable(),
  habitTargetUnit: z.string().nullable(),
  habitAdviceTime: z.string().nullable(),
  archivedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

// ActivityStep
export const createActivityStepSchema = z.object({
  title: z.string().trim().min(1).max(240),
  isCompleted: z.boolean().optional().default(false),
  sortKey: sortKeySchema.optional(),
});

export const updateActivityStepSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  isCompleted: z.boolean().optional(),
  sortKey: sortKeySchema.optional(),
  baseServerRevision: baseServerRevisionSchema,
});

export const activityStepDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  activityId: uuidSchema,
  title: z.string(),
  isCompleted: z.boolean(),
  sortKey: z.string(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

// HabitCheckin & HabitOverview
export const MAX_HABIT_WINDOW_DAYS = 90;
export const MAX_HABIT_RECORDED_VALUE = 999_999_999.999;

export function isValidHabitRecordedValue(value: number): boolean {
  return value >= 0 && value <= MAX_HABIT_RECORDED_VALUE &&
    /^\d+(?:\.\d{1,3})?$/.test(String(value));
}

function addHabitDateWindowIssues(
  data: { readonly fromDate?: string; readonly toDate?: string },
  ctx: z.RefinementCtx,
): void {
  if (
    data.fromDate === undefined ||
    data.toDate === undefined ||
    !isValidIsoDate(data.fromDate) ||
    !isValidIsoDate(data.toDate)
  ) {
    return;
  }

  if (compareIsoDates(data.fromDate, data.toDate) > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["fromDate"],
      message: "fromDate must be on or before toDate",
    });
    return;
  }

  const from = parseIsoDate(data.fromDate);
  const to = parseIsoDate(data.toDate);
  const inclusiveDays =
    gregorianToJdn(to.year, to.month, to.day) -
    gregorianToJdn(from.year, from.month, from.day) +
    1;
  if (inclusiveDays > MAX_HABIT_WINDOW_DAYS) {
    ctx.addIssue({
      code: "custom",
      path: ["toDate"],
      message: `Date window must not exceed ${MAX_HABIT_WINDOW_DAYS} days`,
    });
  }
}

export const habitDayStatusSchema = z.enum([
  "completed",
  "missed",
  "pending",
  "future",
  "unscheduled",
]);

export const recordHabitCheckinSchema = z.object({
  occurrenceDate: isoDateSchema.optional(),
  expectedTodayDate: isoDateSchema.optional(),
  expectedCheckinId: uuidSchema.optional(),
  isCompleted: z.boolean(),
  recordedValue: z
    .number()
    .finite()
    .nonnegative()
    .max(MAX_HABIT_RECORDED_VALUE)
    .refine(
      isValidHabitRecordedValue,
      "recordedValue must have at most 3 decimal places",
    )
    .nullable()
    .optional(),
  note: z.string().max(5000).nullable().optional(),
  clientRecordedAt: timestampInputSchema.nullable().optional(),
  baseServerRevision: baseServerRevisionSchema,
}).refine(
  (input) => input.expectedTodayDate === undefined || input.occurrenceDate === undefined,
  { path: ["occurrenceDate"], message: "Use either expectedTodayDate or occurrenceDate" },
);

export const deleteHabitCheckinSchema = z.object({
  baseServerRevision: baseServerRevisionSchema,
  expectedTodayDate: isoDateSchema.optional(),
});

export type DeleteHabitCheckinInput = z.input<typeof deleteHabitCheckinSchema>;

export const listHabitCheckinsQuerySchema = z
  .object({
    fromDate: isoDateSchema.optional(),
    toDate: isoDateSchema.optional(),
    includeDeleted: z.boolean().optional().default(false),
  })
  .superRefine(addHabitDateWindowIssues);

export const habitOverviewQuerySchema = z
  .object({
    days: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_HABIT_WINDOW_DAYS)
      .optional()
      .default(14),
    fromDate: isoDateSchema.optional(),
    toDate: isoDateSchema.optional(),
  })
  .superRefine(addHabitDateWindowIssues);

export const habitCheckinDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  activityId: uuidSchema,
  occurrenceDate: isoDateSchema,
  isCompleted: z.boolean(),
  recordedValue: z.number().nullable(),
  note: z.string().nullable(),
  recordedAt: z.date(),
  clientRecordedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
  updatedAt: z.date(),
  serverRevision: serverRevisionSchema,
});

export const habitDaySummaryDtoSchema = z.object({
  occurrenceDate: isoDateSchema,
  status: habitDayStatusSchema,
  checkin: habitCheckinDtoSchema.nullable(),
});

export const habitOverviewDtoSchema = z.object({
  habit: activityDtoSchema,
  effectiveTimezone: ianaTimeZoneSchema,
  todayIso: isoDateSchema,
  todayStatus: habitDayStatusSchema,
  todayCheckin: habitCheckinDtoSchema.nullable(),
  days: z.array(habitDaySummaryDtoSchema),
  currentStreak: z.number().int().min(0),
  bestStreak: z.number().int().min(0),
  completedCount: z.number().int().min(0),
  missedCount: z.number().int().min(0),
  periodProgress: z.number().min(0).max(100),
});

export type ActivityTypeDto = z.infer<typeof activityTypeSchema>;
export type CompletionStateDto = z.infer<typeof completionStateSchema>;
export type HabitMeasurementDto = z.infer<typeof habitMeasurementSchema>;

export type CreateActivityInput = z.input<typeof createActivitySchema>;
export type CreateActivityDto = z.infer<typeof createActivitySchema>;
export type UpdateActivityInput = z.input<typeof updateActivitySchema>;
export type UpdateActivityDto = z.infer<typeof updateActivitySchema>;
export type ConvertActivityTypeInput = z.input<
  typeof convertActivityTypeSchema
>;
export type ConvertActivityTypeDto = z.infer<typeof convertActivityTypeSchema>;
export type ActivityQuery = z.infer<typeof activityQuerySchema>;
export type ActivityDto = z.infer<typeof activityDtoSchema>;

export type CreateActivityStepInput = z.input<typeof createActivityStepSchema>;
export type CreateActivityStepDto = z.infer<typeof createActivityStepSchema>;
export type UpdateActivityStepInput = z.input<typeof updateActivityStepSchema>;
export type UpdateActivityStepDto = z.infer<typeof updateActivityStepSchema>;
export type ActivityStepDto = z.infer<typeof activityStepDtoSchema>;

export type HabitDayStatusDto = z.infer<typeof habitDayStatusSchema>;
export type RecordHabitCheckinInput = z.input<typeof recordHabitCheckinSchema>;
export type RecordHabitCheckinDto = z.infer<typeof recordHabitCheckinSchema>;
export type ListHabitCheckinsQueryInput = z.input<
  typeof listHabitCheckinsQuerySchema
>;
export type ListHabitCheckinsQuery = z.infer<
  typeof listHabitCheckinsQuerySchema
>;
export type HabitOverviewQueryInput = z.input<typeof habitOverviewQuerySchema>;
export type HabitOverviewQuery = z.infer<typeof habitOverviewQuerySchema>;
export type HabitCheckinDto = z.infer<typeof habitCheckinDtoSchema>;
export type HabitDaySummaryDto = z.infer<typeof habitDaySummaryDtoSchema>;
export type HabitOverviewDto = z.infer<typeof habitOverviewDtoSchema>;
