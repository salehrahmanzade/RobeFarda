import { z } from "zod";
import { isValidIanaTimeZone, isValidIsoDate } from "../date-time";
import { isValidSortKey } from "../sort-key";

export const uuidSchema = z.string().uuid();

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date string")
  .refine(isValidIsoDate, "Invalid calendar date (YYYY-MM-DD)");

export const timestampInputSchema = z
  .union([
    z.date().refine((d) => !Number.isNaN(d.getTime()), "Invalid Date"),
    z.iso.datetime({ offset: true }),
  ])
  .transform((value) => (value instanceof Date ? value : new Date(value)));

export const timeOfDaySchema = z
  .string()
  .regex(
    /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/,
    "Expected time in HH:MM or HH:MM:SS format",
  );

export const ianaTimeZoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isValidIanaTimeZone, "Invalid IANA timezone identifier");

export const sortKeySchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isValidSortKey, "Invalid LexoRank sortKey");

export const colorSchema = z.string().trim().min(1).max(32);

export const serverRevisionSchema = z.number().int().positive();
export const baseServerRevisionSchema = serverRevisionSchema.optional();

export const progressModeSchema = z.enum([
  "manual",
  "automatic",
  "weighted_automatic",
]);

export const milestoneCompletionModeSchema = z.enum([
  "manual",
  "automatic",
  "hybrid",
]);

export const goalStatusSchema = z.enum([
  "active",
  "on_hold",
  "completed",
  "cancelled",
]);

export const roadmapStatusSchema = goalStatusSchema;
export const projectStatusSchema = goalStatusSchema;
export const milestoneStatusSchema = z.enum(["active", "completed"]);

export const manualProgressSchema = z.number().min(0).max(100);
export const weightSchema = z.number().positive().max(1000);
export const manualWeightSchema = z.number().min(0).max(100);

export const listQuerySchema = z.object({
  includeArchived: z.boolean().optional().default(false),
  includeDeleted: z.boolean().optional().default(false),
  limit: z.number().int().min(1).max(500).optional(),
  cursor: z.string().min(1).optional(),
  cursorId: uuidSchema.optional(),
});

export const revisionActionSchema = z.object({
  baseServerRevision: baseServerRevisionSchema,
});

export const progressEntityTypeSchema = z.enum([
  "goal",
  "roadmap",
  "milestone",
  "project",
]);

export const progressResponseSchema = z.object({
  entityType: progressEntityTypeSchema,
  entityId: uuidSchema,
  progress: z.number().min(0).max(100),
  mode: z.enum(["manual", "automatic", "weighted_automatic", "hybrid"]),
  completedCount: z.number().int().min(0),
  totalCount: z.number().int().min(0),
  calculatedAt: z.date(),
});

export type ProgressModeDto = z.infer<typeof progressModeSchema>;
export type MilestoneCompletionModeDto = z.infer<
  typeof milestoneCompletionModeSchema
>;
export type GoalStatusDto = z.infer<typeof goalStatusSchema>;
export type MilestoneStatusDto = z.infer<typeof milestoneStatusSchema>;
export type ListQueryInput = z.input<typeof listQuerySchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
export type RevisionActionInput = z.infer<typeof revisionActionSchema>;
export type ProgressEntityTypeDto = z.infer<typeof progressEntityTypeSchema>;
export type ProgressResponse = z.infer<typeof progressResponseSchema>;
