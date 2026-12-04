import { z } from "zod";
import {
  baseServerRevisionSchema,
  goalStatusSchema,
  listQuerySchema,
  manualProgressSchema,
  manualWeightSchema,
  milestoneCompletionModeSchema,
  milestoneStatusSchema,
  progressModeSchema,
  projectStatusSchema,
  roadmapStatusSchema,
  serverRevisionSchema,
  sortKeySchema,
  timestampInputSchema,
  uuidSchema,
  weightSchema,
} from "./common";

function hasValidDateRange(
  startAt: Date | null | undefined,
  targetAt: Date | null | undefined,
): boolean {
  if (startAt == null || targetAt == null) return true;
  return targetAt.getTime() >= startAt.getTime();
}

// Vision
export const createVisionSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(20000).nullable().optional(),
  imageAttachmentId: uuidSchema.nullable().optional(),
  externalUrl: z.string().url().max(2048).nullable().optional(),
  sortKey: sortKeySchema.optional(),
});

export const updateVisionSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(20000).nullable().optional(),
  imageAttachmentId: uuidSchema.nullable().optional(),
  externalUrl: z.string().url().max(2048).nullable().optional(),
  sortKey: sortKeySchema.optional(),
  baseServerRevision: baseServerRevisionSchema,
});

export const visionQuerySchema = listQuerySchema;

export const visionDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  title: z.string(),
  description: z.string().nullable(),
  imageAttachmentId: uuidSchema.nullable(),
  externalUrl: z.string().nullable(),
  sortKey: z.string(),
  archivedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

// Goal (Simple-first: only title is required on create)
export const createGoalSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(20000).nullable().optional(),
    why: z.string().max(10000).nullable().optional(),
    imageAttachmentId: uuidSchema.nullable().optional(),
    startAt: timestampInputSchema.nullable().optional(),
    targetAt: timestampInputSchema.nullable().optional(),
    progressMode: progressModeSchema.optional().default("automatic"),
    manualProgress: manualProgressSchema.nullable().optional(),
    status: goalStatusSchema.optional().default("active"),
    sortKey: sortKeySchema.optional(),
    lifeAreaId: uuidSchema.optional(),
    visionId: uuidSchema.optional(),
  })
  .refine((data) => hasValidDateRange(data.startAt, data.targetAt), {
    message: "targetAt must be on or after startAt",
    path: ["targetAt"],
  });

export const updateGoalSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(20000).nullable().optional(),
    why: z.string().max(10000).nullable().optional(),
    imageAttachmentId: uuidSchema.nullable().optional(),
    startAt: timestampInputSchema.nullable().optional(),
    targetAt: timestampInputSchema.nullable().optional(),
    progressMode: progressModeSchema.optional(),
    manualProgress: manualProgressSchema.nullable().optional(),
    status: goalStatusSchema.optional(),
    sortKey: sortKeySchema.optional(),
    baseServerRevision: baseServerRevisionSchema,
  })
  .refine((data) => hasValidDateRange(data.startAt, data.targetAt), {
    message: "targetAt must be on or after startAt",
    path: ["targetAt"],
  });

export const goalQuerySchema = listQuerySchema.extend({
  status: goalStatusSchema.optional(),
});

export const goalDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  title: z.string(),
  description: z.string().nullable(),
  why: z.string().nullable(),
  imageAttachmentId: uuidSchema.nullable(),
  startAt: z.date().nullable(),
  targetAt: z.date().nullable(),
  progressMode: progressModeSchema,
  manualProgress: z.number().nullable(),
  status: goalStatusSchema,
  sortKey: z.string(),
  archivedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

// Roadmap
export const createRoadmapSchema = z
  .object({
    goalId: uuidSchema,
    title: z.string().trim().min(1).max(200),
    description: z.string().max(20000).nullable().optional(),
    sortKey: sortKeySchema.optional(),
    weight: weightSchema.nullable().optional(),
    progressMode: progressModeSchema.optional().default("automatic"),
    manualProgress: manualProgressSchema.nullable().optional(),
    status: roadmapStatusSchema.optional().default("active"),
    startAt: timestampInputSchema.nullable().optional(),
    targetAt: timestampInputSchema.nullable().optional(),
  })
  .refine((data) => hasValidDateRange(data.startAt, data.targetAt), {
    message: "targetAt must be on or after startAt",
    path: ["targetAt"],
  });

export const updateRoadmapSchema = z
  .object({
    goalId: uuidSchema.optional(),
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(20000).nullable().optional(),
    sortKey: sortKeySchema.optional(),
    weight: weightSchema.nullable().optional(),
    progressMode: progressModeSchema.optional(),
    manualProgress: manualProgressSchema.nullable().optional(),
    status: roadmapStatusSchema.optional(),
    startAt: timestampInputSchema.nullable().optional(),
    targetAt: timestampInputSchema.nullable().optional(),
    baseServerRevision: baseServerRevisionSchema,
  })
  .refine((data) => hasValidDateRange(data.startAt, data.targetAt), {
    message: "targetAt must be on or after startAt",
    path: ["targetAt"],
  });

export const roadmapQuerySchema = listQuerySchema.extend({
  goalId: uuidSchema.optional(),
  status: roadmapStatusSchema.optional(),
});

export const roadmapDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  goalId: uuidSchema,
  title: z.string(),
  description: z.string().nullable(),
  sortKey: z.string(),
  weight: z.number().nullable(),
  progressMode: progressModeSchema,
  manualProgress: z.number().nullable(),
  status: roadmapStatusSchema,
  startAt: z.date().nullable(),
  targetAt: z.date().nullable(),
  archivedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

// Milestone
export const createMilestoneSchema = z
  .object({
    roadmapId: uuidSchema,
    title: z.string().trim().min(1).max(200),
    description: z.string().max(20000).nullable().optional(),
    sortKey: sortKeySchema.optional(),
    weight: weightSchema.nullable().optional(),
    completionMode: milestoneCompletionModeSchema
      .optional()
      .default("automatic"),
    manualProgress: manualProgressSchema.nullable().optional(),
    manualWeight: manualWeightSchema.nullable().optional(),
    status: milestoneStatusSchema.optional().default("active"),
    targetAt: timestampInputSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.completionMode === "hybrid" &&
      (data.manualWeight === null || data.manualWeight === undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "manualWeight is required when completionMode is 'hybrid'",
        path: ["manualWeight"],
      });
    }
  });

export const updateMilestoneSchema = z
  .object({
    roadmapId: uuidSchema.optional(),
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(20000).nullable().optional(),
    sortKey: sortKeySchema.optional(),
    weight: weightSchema.nullable().optional(),
    completionMode: milestoneCompletionModeSchema.optional(),
    manualProgress: manualProgressSchema.nullable().optional(),
    manualWeight: manualWeightSchema.nullable().optional(),
    status: milestoneStatusSchema.optional(),
    targetAt: timestampInputSchema.nullable().optional(),
    baseServerRevision: baseServerRevisionSchema,
  })
  .superRefine((data, ctx) => {
    if (data.completionMode === "hybrid" && data.manualWeight === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "manualWeight cannot be null when completionMode is 'hybrid'",
        path: ["manualWeight"],
      });
    }
  });

export const milestoneQuerySchema = listQuerySchema.extend({
  roadmapId: uuidSchema.optional(),
  status: milestoneStatusSchema.optional(),
});

export const milestoneDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  roadmapId: uuidSchema,
  title: z.string(),
  description: z.string().nullable(),
  sortKey: z.string(),
  weight: z.number().nullable(),
  completionMode: milestoneCompletionModeSchema,
  manualProgress: z.number().nullable(),
  manualWeight: z.number().nullable(),
  status: milestoneStatusSchema,
  targetAt: z.date().nullable(),
  archivedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

// Project
export const createProjectSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(20000).nullable().optional(),
    startAt: timestampInputSchema.nullable().optional(),
    targetAt: timestampInputSchema.nullable().optional(),
    progressMode: progressModeSchema.optional().default("automatic"),
    manualProgress: manualProgressSchema.nullable().optional(),
    status: projectStatusSchema.optional().default("active"),
    sortKey: sortKeySchema.optional(),
  })
  .refine((data) => hasValidDateRange(data.startAt, data.targetAt), {
    message: "targetAt must be on or after startAt",
    path: ["targetAt"],
  });

export const updateProjectSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(20000).nullable().optional(),
    startAt: timestampInputSchema.nullable().optional(),
    targetAt: timestampInputSchema.nullable().optional(),
    progressMode: progressModeSchema.optional(),
    manualProgress: manualProgressSchema.nullable().optional(),
    status: projectStatusSchema.optional(),
    sortKey: sortKeySchema.optional(),
    baseServerRevision: baseServerRevisionSchema,
  })
  .refine((data) => hasValidDateRange(data.startAt, data.targetAt), {
    message: "targetAt must be on or after startAt",
    path: ["targetAt"],
  });

export const projectQuerySchema = listQuerySchema.extend({
  status: projectStatusSchema.optional(),
});

export const projectDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  title: z.string(),
  description: z.string().nullable(),
  startAt: z.date().nullable(),
  targetAt: z.date().nullable(),
  progressMode: progressModeSchema,
  manualProgress: z.number().nullable(),
  status: projectStatusSchema,
  sortKey: z.string(),
  archivedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

export type CreateVisionInput = z.input<typeof createVisionSchema>;
export type CreateVisionDto = z.infer<typeof createVisionSchema>;
export type UpdateVisionInput = z.input<typeof updateVisionSchema>;
export type UpdateVisionDto = z.infer<typeof updateVisionSchema>;
export type VisionQuery = z.infer<typeof visionQuerySchema>;
export type VisionDto = z.infer<typeof visionDtoSchema>;

export type CreateGoalInput = z.input<typeof createGoalSchema>;
export type CreateGoalDto = z.infer<typeof createGoalSchema>;
export type UpdateGoalInput = z.input<typeof updateGoalSchema>;
export type UpdateGoalDto = z.infer<typeof updateGoalSchema>;
export type GoalQuery = z.infer<typeof goalQuerySchema>;
export type GoalDto = z.infer<typeof goalDtoSchema>;

export type CreateRoadmapInput = z.input<typeof createRoadmapSchema>;
export type CreateRoadmapDto = z.infer<typeof createRoadmapSchema>;
export type UpdateRoadmapInput = z.input<typeof updateRoadmapSchema>;
export type UpdateRoadmapDto = z.infer<typeof updateRoadmapSchema>;
export type RoadmapQuery = z.infer<typeof roadmapQuerySchema>;
export type RoadmapDto = z.infer<typeof roadmapDtoSchema>;

export type CreateMilestoneInput = z.input<typeof createMilestoneSchema>;
export type CreateMilestoneDto = z.infer<typeof createMilestoneSchema>;
export type UpdateMilestoneInput = z.input<typeof updateMilestoneSchema>;
export type UpdateMilestoneDto = z.infer<typeof updateMilestoneSchema>;
export type MilestoneQuery = z.infer<typeof milestoneQuerySchema>;
export type MilestoneDto = z.infer<typeof milestoneDtoSchema>;

export type CreateProjectInput = z.input<typeof createProjectSchema>;
export type CreateProjectDto = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.input<typeof updateProjectSchema>;
export type UpdateProjectDto = z.infer<typeof updateProjectSchema>;
export type ProjectQuery = z.infer<typeof projectQuerySchema>;
export type ProjectDto = z.infer<typeof projectDtoSchema>;
