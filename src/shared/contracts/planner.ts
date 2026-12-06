import { z } from "zod";
import {
  baseServerRevisionSchema,
  ianaTimeZoneSchema,
  isoDateSchema,
  timestampInputSchema,
  uuidSchema,
} from "./common";

const blockFields = z.object({
  title: z.string().trim().min(1).max(200).nullable(),
  activityId: uuidSchema.nullable(),
  startsAt: timestampInputSchema,
  endsAt: timestampInputSchema,
  timezone: ianaTimeZoneSchema,
  isAllDay: z.boolean(),
  state: z.enum(["planned", "cancelled"]),
  clientModifiedAt: timestampInputSchema.nullable(),
});

export const createTimeBlockSchema = blockFields.extend({
  title: blockFields.shape.title.default(null),
  activityId: blockFields.shape.activityId.default(null),
  isAllDay: z.boolean().default(false),
  state: blockFields.shape.state.default("planned"),
  clientModifiedAt: blockFields.shape.clientModifiedAt.default(null),
}).strict();

export const updateTimeBlockSchema = blockFields.partial().extend({
  baseServerRevision: baseServerRevisionSchema,
}).strict();

export const plannerQuerySchema = z.object({
  date: isoDateSchema,
  view: z.enum(["day", "week"]).default("week"),
  queueAfter: uuidSchema.optional(),
}).strict();

export type CreateTimeBlockInput = z.input<typeof createTimeBlockSchema>;
export type UpdateTimeBlockInput = z.input<typeof updateTimeBlockSchema>;
export type PlannerQueryInput = z.input<typeof plannerQuerySchema>;

export const timeBlockDtoSchema = blockFields.extend({
  id: uuidSchema,
  userId: uuidSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
  deletedAt: z.date().nullable(),
  serverRevision: z.number().int().positive(),
});

export type TimeBlockDto = z.infer<typeof timeBlockDtoSchema>;

export type PlannerActivityDto = {
  readonly id: string;
  readonly title: string;
  readonly scheduledAt: Date | null;
  readonly dueAt: Date | null;
  readonly plannedForDate: string | null;
  readonly isAllDay: boolean;
  readonly recurringGroupId: string | null;
  readonly completionState: "open" | "completed" | "cancelled";
};

export type PlannerTimeBlockDto = TimeBlockDto & { readonly activityTitle: string | null };

export type PlannerDto = {
  readonly timezone: string;
  readonly days: readonly {
    readonly date: string;
    readonly startsAt: Date;
    readonly endsAt: Date;
    readonly allDayActivities: readonly PlannerActivityDto[];
    readonly timedActivities: readonly PlannerActivityDto[];
    readonly deadlines: readonly PlannerActivityDto[];
    readonly myDay: readonly PlannerActivityDto[];
    readonly blocks: readonly PlannerTimeBlockDto[];
  }[];
  readonly queue: readonly PlannerActivityDto[];
  readonly nextQueueAfter: string | null;
};
