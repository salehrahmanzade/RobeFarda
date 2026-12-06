import { z } from "zod";
import { baseServerRevisionSchema, timestampInputSchema, uuidSchema } from "./common";

const duration = z.number().int().min(1).max(2_147_483_647);
const note = z.string().trim().max(2000).nullable();

export const createTimeEntrySchema = z.discriminatedUnion("entryKind", [
  z.strictObject({
    entryKind: z.literal("manual"), activityId: uuidSchema, id: uuidSchema.optional(), durationSeconds: duration,
    endedAt: timestampInputSchema.optional(), note: note.optional(),
  }),
  z.strictObject({ entryKind: z.literal("timer"), activityId: uuidSchema, id: uuidSchema }),
  z.strictObject({
    entryKind: z.literal("focus_session"), activityId: uuidSchema, id: uuidSchema,
    targetDurationSeconds: z.number().int().min(60).max(4 * 3600),
  }),
]);

export const timeEntryActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("stop"), baseServerRevision: baseServerRevisionSchema, note: note.optional() }),
  z.strictObject({ action: z.literal("distraction"), baseServerRevision: baseServerRevisionSchema }),
  z.strictObject({
    action: z.literal("edit"), baseServerRevision: baseServerRevisionSchema,
    durationSeconds: duration.optional(), endedAt: timestampInputSchema.optional(), note: note.optional(),
  }),
]);

export const timeEntryQuerySchema = z.strictObject({ activityId: uuidSchema.optional(), before: uuidSchema.optional() });

export const timeEntryDtoSchema = z.object({
  id: uuidSchema, userId: uuidSchema, activityId: uuidSchema,
  entryKind: z.enum(["manual", "timer", "focus_session"]),
  startedAt: z.date().nullable(), endedAt: z.date().nullable(),
  durationSeconds: z.number().int().nonnegative(), targetDurationSeconds: duration.nullable(),
  focusStatus: z.enum(["completed", "abandoned"]).nullable(),
  distractionCount: z.number().int().nonnegative(), note,
  createdAt: z.date(), updatedAt: z.date(), deletedAt: z.date().nullable(),
  serverRevision: z.number().int().positive(),
});

export type TimeEntryDto = z.infer<typeof timeEntryDtoSchema>;
export type TimeEntryWithActivityDto = TimeEntryDto & { readonly activityTitle: string };
export type CreateTimeEntryInput = z.input<typeof createTimeEntrySchema>;
export type TimeEntryActionInput = z.input<typeof timeEntryActionSchema>;
export type TimeEntryQueryInput = z.input<typeof timeEntryQuerySchema>;
export type TimeEntriesDto = {
  readonly entries: readonly TimeEntryWithActivityDto[];
  readonly active: TimeEntryWithActivityDto | null;
  readonly totalSeconds: number;
  readonly nextBefore: string | null;
  readonly serverTime: Date;
};
