import { ValidationError } from "../errors";

export const DOMAIN_RELATION_KINDS = [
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

export const WEIGHTED_DOMAIN_RELATION_KINDS = [
  "project_goals",
  "project_milestones",
  "activity_goals",
  "activity_projects",
  "activity_milestones",
] as const;

export type DomainRelationKind = (typeof DOMAIN_RELATION_KINDS)[number];
export type WeightedDomainRelationKind =
  (typeof WEIGHTED_DOMAIN_RELATION_KINDS)[number];

const WEIGHTED_SET: ReadonlySet<DomainRelationKind> = new Set(
  WEIGHTED_DOMAIN_RELATION_KINDS,
);

export function isWeightedDomainRelationKind(
  kind: DomainRelationKind,
): kind is WeightedDomainRelationKind {
  return WEIGHTED_SET.has(kind);
}

export interface RelationSyncMetadata {
  readonly userId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly deletedAt: Date | null;
  readonly serverRevision: number;
}

export interface GoalVisionLink extends RelationSyncMetadata {
  readonly goalId: string;
  readonly visionId: string;
}

export interface GoalLifeAreaLink extends RelationSyncMetadata {
  readonly goalId: string;
  readonly lifeAreaId: string;
}

export interface ProjectGoalLink extends RelationSyncMetadata {
  readonly projectId: string;
  readonly goalId: string;
  readonly weight: number | null;
}

export interface ProjectMilestoneLink extends RelationSyncMetadata {
  readonly projectId: string;
  readonly milestoneId: string;
  readonly weight: number | null;
}

export interface ActivityGoalLink extends RelationSyncMetadata {
  readonly activityId: string;
  readonly goalId: string;
  readonly weight: number | null;
}

export interface ActivityProjectLink extends RelationSyncMetadata {
  readonly activityId: string;
  readonly projectId: string;
  readonly weight: number | null;
}

export interface ActivityMilestoneLink extends RelationSyncMetadata {
  readonly activityId: string;
  readonly milestoneId: string;
  readonly weight: number | null;
}

export interface ActivityVisionLink extends RelationSyncMetadata {
  readonly activityId: string;
  readonly visionId: string;
}

export interface ActivityLifeAreaLink extends RelationSyncMetadata {
  readonly activityId: string;
  readonly lifeAreaId: string;
}

export interface ActivityTagLink extends RelationSyncMetadata {
  readonly activityId: string;
  readonly tagId: string;
}

export interface NoteTagLink extends RelationSyncMetadata {
  readonly noteId: string;
  readonly tagId: string;
}

export interface NoteProjectLink extends RelationSyncMetadata {
  readonly noteId: string;
  readonly projectId: string;
}

export interface NoteGoalLink extends RelationSyncMetadata {
  readonly noteId: string;
  readonly goalId: string;
}

export interface NoteLifeAreaLink extends RelationSyncMetadata {
  readonly noteId: string;
  readonly lifeAreaId: string;
}

export interface NormalizedRelationLink extends RelationSyncMetadata {
  readonly relationKind: DomainRelationKind;
  readonly sourceId: string;
  readonly targetId: string;
  readonly weight: number | null;
}

export function assertWeightAllowedForRelation(
  relationKind: DomainRelationKind,
  weight: number | null | undefined,
): void {
  if (weight === undefined || weight === null) return;
  if (!isWeightedDomainRelationKind(relationKind)) {
    throw new ValidationError(
      `Relation kind '${relationKind}' does not support weights`,
      { details: { relationKind, weight } },
    );
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    throw new ValidationError("Relation weight must be strictly greater than 0", {
      details: { relationKind, weight },
    });
  }
}

export function createNormalizedRelationLink(params: {
  readonly relationKind: DomainRelationKind;
  readonly userId: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly weight?: number | null;
  readonly now: Date;
}): NormalizedRelationLink {
  assertWeightAllowedForRelation(params.relationKind, params.weight);
  return {
    relationKind: params.relationKind,
    userId: params.userId,
    sourceId: params.sourceId,
    targetId: params.targetId,
    weight: params.weight ?? null,
    createdAt: params.now,
    updatedAt: params.now,
    deletedAt: null,
    serverRevision: 1,
  };
}
