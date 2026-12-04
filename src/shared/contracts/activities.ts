import { z } from "zod";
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
  habitTargetValue: z.number().nonnegative().nullable().optional(),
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
  habitTargetValue: z.number().nonnegative().nullable().optional(),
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
