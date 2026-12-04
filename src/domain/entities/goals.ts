import { DEFAULT_SORT_KEY } from "../../shared/sort-key";
import { InvariantViolationError, ValidationError } from "../errors";

export type ProgressMode = "manual" | "automatic" | "weighted_automatic";
export type MilestoneCompletionMode = "manual" | "automatic" | "hybrid";
export type GoalStatus = "active" | "on_hold" | "completed" | "cancelled";
export type RoadmapStatus = GoalStatus;
export type ProjectStatus = GoalStatus;
export type MilestoneStatus = "active" | "completed";
export type ProgressEntityType = "goal" | "roadmap" | "milestone" | "project";

export interface Vision {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly description: string | null;
  readonly imageAttachmentId: string | null;
  readonly externalUrl: string | null;
  readonly sortKey: string;
  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export interface Goal {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly description: string | null;
  readonly why: string | null;
  readonly imageAttachmentId: string | null;
  readonly startAt: Date | null;
  readonly targetAt: Date | null;
  readonly progressMode: ProgressMode;
  readonly manualProgress: number | null;
  readonly status: GoalStatus;
  readonly sortKey: string;
  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export interface Roadmap {
  readonly id: string;
  readonly userId: string;
  readonly goalId: string;
  readonly title: string;
  readonly description: string | null;
  readonly sortKey: string;
  readonly weight: number | null;
  readonly progressMode: ProgressMode;
  readonly manualProgress: number | null;
  readonly status: RoadmapStatus;
  readonly startAt: Date | null;
  readonly targetAt: Date | null;
  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export interface Milestone {
  readonly id: string;
  readonly userId: string;
  readonly roadmapId: string;
  readonly title: string;
  readonly description: string | null;
  readonly sortKey: string;
  readonly weight: number | null;
  readonly completionMode: MilestoneCompletionMode;
  readonly manualProgress: number | null;
  readonly manualWeight: number | null;
  readonly status: MilestoneStatus;
  readonly targetAt: Date | null;
  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export interface Project {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly description: string | null;
  readonly startAt: Date | null;
  readonly targetAt: Date | null;
  readonly progressMode: ProgressMode;
  readonly manualProgress: number | null;
  readonly status: ProjectStatus;
  readonly sortKey: string;
  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export function assertValidDateRange(
  startAt: Date | null | undefined,
  targetAt: Date | null | undefined,
): void {
  if (startAt != null && targetAt != null && targetAt.getTime() < startAt.getTime()) {
    throw new InvariantViolationError("targetAt must be on or after startAt", {
      code: "INVALID_TIME_RANGE",
      details: {
        startAt: startAt.toISOString(),
        targetAt: targetAt.toISOString(),
      },
    });
  }
}

export function assertMilestoneHybridWeight(
  completionMode: MilestoneCompletionMode,
  manualWeight: number | null | undefined,
): void {
  if (completionMode === "hybrid" && (manualWeight === null || manualWeight === undefined)) {
    throw new InvariantViolationError(
      "manualWeight is required when milestone completionMode is 'hybrid'",
      {
        code: "INVARIANT_VIOLATION",
        details: { completionMode },
      },
    );
  }
  if (manualWeight !== null && manualWeight !== undefined && (manualWeight < 0 || manualWeight > 100)) {
    throw new ValidationError("manualWeight must be between 0 and 100", {
      details: { manualWeight },
    });
  }
}

export function assertPositiveWeight(weight: number | null | undefined): void {
  if (weight !== null && weight !== undefined && (!Number.isFinite(weight) || weight <= 0)) {
    throw new ValidationError("weight must be strictly greater than 0", {
      details: { weight },
    });
  }
}

export function assertManualProgressRange(manualProgress: number | null | undefined): void {
  if (
    manualProgress !== null &&
    manualProgress !== undefined &&
    (!Number.isFinite(manualProgress) || manualProgress < 0 || manualProgress > 100)
  ) {
    throw new ValidationError("manualProgress must be between 0 and 100", {
      details: { manualProgress },
    });
  }
}

export interface CreateVisionEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly description?: string | null;
  readonly imageAttachmentId?: string | null;
  readonly externalUrl?: string | null;
  readonly sortKey?: string;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createVisionEntity(params: CreateVisionEntityParams): Vision {
  const title = params.title.trim();
  if (title.length === 0) {
    throw new ValidationError("Vision title cannot be empty", {
      details: { field: "title" },
    });
  }
  return {
    id: params.id,
    userId: params.userId,
    title,
    description: params.description ?? null,
    imageAttachmentId: params.imageAttachmentId ?? null,
    externalUrl: params.externalUrl ?? null,
    sortKey: params.sortKey ?? DEFAULT_SORT_KEY,
    archivedAt: null,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}

export interface CreateGoalEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly description?: string | null;
  readonly why?: string | null;
  readonly imageAttachmentId?: string | null;
  readonly startAt?: Date | null;
  readonly targetAt?: Date | null;
  readonly progressMode?: ProgressMode;
  readonly manualProgress?: number | null;
  readonly status?: GoalStatus;
  readonly sortKey?: string;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createGoalEntity(params: CreateGoalEntityParams): Goal {
  const title = params.title.trim();
  if (title.length === 0) {
    throw new ValidationError("Goal title cannot be empty", {
      details: { field: "title" },
    });
  }
  const startAt = params.startAt ?? null;
  const targetAt = params.targetAt ?? null;
  assertValidDateRange(startAt, targetAt);
  assertManualProgressRange(params.manualProgress);

  return {
    id: params.id,
    userId: params.userId,
    title,
    description: params.description ?? null,
    why: params.why ?? null,
    imageAttachmentId: params.imageAttachmentId ?? null,
    startAt,
    targetAt,
    progressMode: params.progressMode ?? "automatic",
    manualProgress: params.manualProgress ?? null,
    status: params.status ?? "active",
    sortKey: params.sortKey ?? DEFAULT_SORT_KEY,
    archivedAt: null,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}

export interface CreateRoadmapEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly goalId: string;
  readonly title: string;
  readonly description?: string | null;
  readonly sortKey?: string;
  readonly weight?: number | null;
  readonly progressMode?: ProgressMode;
  readonly manualProgress?: number | null;
  readonly status?: RoadmapStatus;
  readonly startAt?: Date | null;
  readonly targetAt?: Date | null;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createRoadmapEntity(params: CreateRoadmapEntityParams): Roadmap {
  const title = params.title.trim();
  if (title.length === 0) {
    throw new ValidationError("Roadmap title cannot be empty", {
      details: { field: "title" },
    });
  }
  const startAt = params.startAt ?? null;
  const targetAt = params.targetAt ?? null;
  assertValidDateRange(startAt, targetAt);
  assertPositiveWeight(params.weight);
  assertManualProgressRange(params.manualProgress);

  return {
    id: params.id,
    userId: params.userId,
    goalId: params.goalId,
    title,
    description: params.description ?? null,
    sortKey: params.sortKey ?? DEFAULT_SORT_KEY,
    weight: params.weight ?? null,
    progressMode: params.progressMode ?? "automatic",
    manualProgress: params.manualProgress ?? null,
    status: params.status ?? "active",
    startAt,
    targetAt,
    archivedAt: null,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}

export interface CreateMilestoneEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly roadmapId: string;
  readonly title: string;
  readonly description?: string | null;
  readonly sortKey?: string;
  readonly weight?: number | null;
  readonly completionMode?: MilestoneCompletionMode;
  readonly manualProgress?: number | null;
  readonly manualWeight?: number | null;
  readonly status?: MilestoneStatus;
  readonly targetAt?: Date | null;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createMilestoneEntity(params: CreateMilestoneEntityParams): Milestone {
  const title = params.title.trim();
  if (title.length === 0) {
    throw new ValidationError("Milestone title cannot be empty", {
      details: { field: "title" },
    });
  }
  const completionMode = params.completionMode ?? "automatic";
  const manualWeight = params.manualWeight ?? null;
  assertPositiveWeight(params.weight);
  assertManualProgressRange(params.manualProgress);
  assertMilestoneHybridWeight(completionMode, manualWeight);

  return {
    id: params.id,
    userId: params.userId,
    roadmapId: params.roadmapId,
    title,
    description: params.description ?? null,
    sortKey: params.sortKey ?? DEFAULT_SORT_KEY,
    weight: params.weight ?? null,
    completionMode,
    manualProgress: params.manualProgress ?? null,
    manualWeight,
    status: params.status ?? "active",
    targetAt: params.targetAt ?? null,
    archivedAt: null,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}

export interface CreateProjectEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly description?: string | null;
  readonly startAt?: Date | null;
  readonly targetAt?: Date | null;
  readonly progressMode?: ProgressMode;
  readonly manualProgress?: number | null;
  readonly status?: ProjectStatus;
  readonly sortKey?: string;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createProjectEntity(params: CreateProjectEntityParams): Project {
  const title = params.title.trim();
  if (title.length === 0) {
    throw new ValidationError("Project title cannot be empty", {
      details: { field: "title" },
    });
  }
  const startAt = params.startAt ?? null;
  const targetAt = params.targetAt ?? null;
  assertValidDateRange(startAt, targetAt);
  assertManualProgressRange(params.manualProgress);

  return {
    id: params.id,
    userId: params.userId,
    title,
    description: params.description ?? null,
    startAt,
    targetAt,
    progressMode: params.progressMode ?? "automatic",
    manualProgress: params.manualProgress ?? null,
    status: params.status ?? "active",
    sortKey: params.sortKey ?? DEFAULT_SORT_KEY,
    archivedAt: null,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}
