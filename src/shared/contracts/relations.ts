import { z } from "zod";
import { serverRevisionSchema, uuidSchema, weightSchema } from "./common";

export const RELATION_KINDS = [
  "goal_visions",
  "goal_life_areas",
  "project_goals",
  "project_milestones",
  "activity_goals",
  "activity_projects",
  "activity_milestones",
  "activity_visions",
  "activity_life_areas",
  "activity_tags",
  "note_tags",
  "note_projects",
  "note_goals",
  "note_life_areas",
] as const;

export const WEIGHTED_RELATION_KINDS = [
  "project_goals",
  "project_milestones",
  "activity_goals",
  "activity_projects",
  "activity_milestones",
] as const;

export const relationKindSchema = z.enum(RELATION_KINDS);
export const relationBatchSchema = z.strictObject({
  relationKind: relationKindSchema,
  side: z.enum(["source", "target"]),
  ids: z.array(uuidSchema).max(500),
});
export type RelationBatchInput = z.infer<typeof relationBatchSchema>;
export const weightedRelationKindSchema = z.enum(WEIGHTED_RELATION_KINDS);

export type RelationKindDto = z.infer<typeof relationKindSchema>;
export type WeightedRelationKindDto = z.infer<
  typeof weightedRelationKindSchema
>;

const WEIGHTED_RELATION_KIND_SET: ReadonlySet<RelationKindDto> = new Set(
  WEIGHTED_RELATION_KINDS,
);

export function isWeightedRelationKind(
  kind: RelationKindDto,
): kind is WeightedRelationKindDto {
  return WEIGHTED_RELATION_KIND_SET.has(kind);
}

export const linkRelationSchema = z
  .object({
    relationKind: relationKindSchema,
    sourceId: uuidSchema,
    targetId: uuidSchema,
    weight: weightSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.weight !== undefined &&
      data.weight !== null &&
      !isWeightedRelationKind(data.relationKind)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `weight is not supported on relation kind '${data.relationKind}'`,
        path: ["weight"],
      });
    }
  });

export const unlinkRelationSchema = z.object({
  relationKind: relationKindSchema,
  sourceId: uuidSchema,
  targetId: uuidSchema,
});

export const relationLinkDtoSchema = z.object({
  relationKind: relationKindSchema,
  userId: uuidSchema,
  sourceId: uuidSchema,
  targetId: uuidSchema,
  weight: z.number().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  deletedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

export type LinkRelationInput = z.input<typeof linkRelationSchema>;
export type LinkRelationDto = z.infer<typeof linkRelationSchema>;
export type UnlinkRelationInput = z.input<typeof unlinkRelationSchema>;
export type UnlinkRelationDto = z.infer<typeof unlinkRelationSchema>;
export type RelationLinkDto = z.infer<typeof relationLinkDtoSchema>;
