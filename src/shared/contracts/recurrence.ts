import { z } from "zod";
import { activityDtoSchema } from "./activities";
import {
  baseServerRevisionSchema,
  ianaTimeZoneSchema,
  isoDateSchema,
  listQuerySchema,
  serverRevisionSchema,
  timeOfDaySchema,
  timestampInputSchema,
  uuidSchema,
} from "./common";

// Recurring activity groups exclusively support task/todo; habits use persistent rows + habit_checkins.
export const recurrenceActivityTypeSchema = z.enum(["task", "todo"]);
export const calendarSystemSchema = z.enum(["gregorian", "jalali"]);
export const monthDayOverflowPolicySchema = z.enum(["skip", "clamp_last_day"]);
export const recurringGroupStateSchema = z.enum([
  "active",
  "stopped",
  "archived",
]);
export const recurrenceFrequencySchema = z.enum([
  "daily",
  "weekly",
  "monthly",
  "yearly",
]);

export const recurrenceTemplateSchema = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().max(50000).nullable().optional(),
  priority: z.number().int().min(0).max(3).optional(),
  estimatedDurationSeconds: z.number().int().min(0).nullable().optional(),
  isAllDay: z.boolean().optional(),
  isStarred: z.boolean().optional(),
  dueOffsetSeconds: z.number().int().min(0).nullable().optional(),
});

export const recurrenceRuleSchema = z.object({
  frequency: recurrenceFrequencySchema,
  interval: z.number().int().min(1).max(365).optional().default(1),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  monthDay: z.number().int().min(1).max(31).optional(),
  month: z.number().int().min(1).max(12).optional(),
  localTime: timeOfDaySchema.optional(),
  isAllDay: z.boolean().optional().default(false),
  count: z.number().int().min(1).max(1000).nullable().optional(),
  untilDate: isoDateSchema.nullable().optional(),
  template: recurrenceTemplateSchema.optional(),
  // Optional immutable per-version snapshot fields stored inside rule_json
  timezone: ianaTimeZoneSchema.optional(),
  calendarSystem: calendarSystemSchema.optional(),
  monthDayOverflowPolicy: monthDayOverflowPolicySchema.optional(),
});

export const recurringActivityGroupDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  title: z.string().nullable(),
  activityType: recurrenceActivityTypeSchema,
  recurrenceRule: z.record(z.string(), z.unknown()),
  ruleVersion: z.number().int().positive(),
  calendarSystem: calendarSystemSchema,
  monthDayOverflowPolicy: monthDayOverflowPolicySchema,
  timezone: z.string(),
  startsAt: z.date(),
  endsAt: z.date().nullable(),
  generationUntil: z.date().nullable(),
  state: recurringGroupStateSchema,
  stoppedAt: z.date().nullable(),
  archivedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

export const recurrenceRuleVersionDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  recurringGroupId: uuidSchema,
  ruleVersion: z.number().int().positive(),
  effectiveFrom: z.date(),
  ruleJson: z.record(z.string(), z.unknown()),
  createdAt: z.date(),
});

export const recurringGroupWithDetailsDtoSchema = z.object({
  group: recurringActivityGroupDtoSchema,
  ruleVersions: z.array(recurrenceRuleVersionDtoSchema),
  occurrences: z.array(activityDtoSchema),
});

export const createRecurringGroupSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    activityType: recurrenceActivityTypeSchema,
    calendarSystem: calendarSystemSchema.optional().default("gregorian"),
    monthDayOverflowPolicy: monthDayOverflowPolicySchema
      .optional()
      .default("skip"),
    timezone: ianaTimeZoneSchema.optional().default("Asia/Tehran"),
    startsAt: timestampInputSchema,
    endsAt: timestampInputSchema.nullable().optional(),
    recurrenceRule: recurrenceRuleSchema,
    horizonDays: z.number().int().min(1).max(365).optional().default(60),
  })
  .refine(
    (data) =>
      data.endsAt === undefined ||
      data.endsAt === null ||
      data.endsAt.getTime() >= data.startsAt.getTime(),
    {
      path: ["endsAt"],
      message: "endsAt must be greater than or equal to startsAt",
    },
  );

export const listRecurringGroupsQuerySchema = listQuerySchema.extend({
  activityType: recurrenceActivityTypeSchema.optional(),
  state: recurringGroupStateSchema.optional(),
});

export const generateRecurringOccurrencesSchema = z.object({
  horizonDays: z.number().int().min(1).max(365).optional().default(60),
  until: timestampInputSchema.optional(),
});

export const editRecurringFollowingSchema = z
  .object({
    effectiveFrom: timestampInputSchema.optional(),
    fromActivityId: uuidSchema.optional(),
    title: z.string().trim().min(1).max(200).optional(),
    calendarSystem: calendarSystemSchema.optional(),
    monthDayOverflowPolicy: monthDayOverflowPolicySchema.optional(),
    timezone: ianaTimeZoneSchema.optional(),
    endsAt: timestampInputSchema.nullable().optional(),
    recurrenceRule: recurrenceRuleSchema.optional(),
    horizonDays: z.number().int().min(1).max(365).optional().default(60),
    baseServerRevision: baseServerRevisionSchema,
  })
  .refine(
    (data) =>
      data.effectiveFrom !== undefined || data.fromActivityId !== undefined,
    {
      path: ["effectiveFrom"],
      message: "Either effectiveFrom or fromActivityId must be provided",
    },
  );

export const cancelRecurringFollowingSchema = z
  .object({
    effectiveFrom: timestampInputSchema.optional(),
    fromActivityId: uuidSchema.optional(),
    baseServerRevision: baseServerRevisionSchema,
  })
  .refine(
    (data) =>
      data.effectiveFrom !== undefined || data.fromActivityId !== undefined,
    {
      path: ["effectiveFrom"],
      message: "Either effectiveFrom or fromActivityId must be provided",
    },
  );

export const stopRecurringGroupSchema = z.object({
  cutoffAt: timestampInputSchema.optional(),
  baseServerRevision: baseServerRevisionSchema,
});

export type RecurrenceActivityTypeDto = z.infer<
  typeof recurrenceActivityTypeSchema
>;
export type CalendarSystemDto = z.infer<typeof calendarSystemSchema>;
export type MonthDayOverflowPolicyDto = z.infer<
  typeof monthDayOverflowPolicySchema
>;
export type RecurringGroupStateDto = z.infer<typeof recurringGroupStateSchema>;
export type RecurrenceFrequencyDto = z.infer<typeof recurrenceFrequencySchema>;
export type RecurrenceTemplateInput = z.input<typeof recurrenceTemplateSchema>;
export type RecurrenceTemplateDto = z.infer<typeof recurrenceTemplateSchema>;
export type RecurrenceRuleInput = z.input<typeof recurrenceRuleSchema>;
export type RecurrenceRuleDto = z.infer<typeof recurrenceRuleSchema>;
export type RecurringActivityGroupDto = z.infer<
  typeof recurringActivityGroupDtoSchema
>;
export type RecurrenceRuleVersionDto = z.infer<
  typeof recurrenceRuleVersionDtoSchema
>;
export type RecurringGroupWithDetailsDto = z.infer<
  typeof recurringGroupWithDetailsDtoSchema
>;
export type CreateRecurringGroupInput = z.input<
  typeof createRecurringGroupSchema
>;
export type CreateRecurringGroupDto = z.infer<
  typeof createRecurringGroupSchema
>;
export type ListRecurringGroupsQueryInput = z.input<
  typeof listRecurringGroupsQuerySchema
>;
export type ListRecurringGroupsQuery = z.infer<
  typeof listRecurringGroupsQuerySchema
>;
export type GenerateRecurringOccurrencesInput = z.input<
  typeof generateRecurringOccurrencesSchema
>;
export type GenerateRecurringOccurrencesDto = z.infer<
  typeof generateRecurringOccurrencesSchema
>;
export type EditRecurringFollowingInput = z.input<
  typeof editRecurringFollowingSchema
>;
export type EditRecurringFollowingDto = z.infer<
  typeof editRecurringFollowingSchema
>;
export type CancelRecurringFollowingInput = z.input<
  typeof cancelRecurringFollowingSchema
>;
export type CancelRecurringFollowingDto = z.infer<
  typeof cancelRecurringFollowingSchema
>;
export type StopRecurringGroupInput = z.input<typeof stopRecurringGroupSchema>;
export type StopRecurringGroupDto = z.infer<typeof stopRecurringGroupSchema>;
