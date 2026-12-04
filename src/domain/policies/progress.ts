import type {
  Activity,
  Goal,
  Milestone,
  MilestoneCompletionMode,
  ProgressEntityType,
  ProgressMode,
  Project,
  Roadmap,
} from "../entities";
import { InvariantViolationError, NotFoundError } from "../errors";
import {
  isActivityIncludedInProgress,
  isContainerIncludedInProgress,
} from "./lifecycle";

export type ProgressGoalNode = Pick<
  Goal,
  | "id"
  | "progressMode"
  | "manualProgress"
  | "status"
  | "archivedAt"
  | "deletedAt"
>;

export type ProgressRoadmapNode = Pick<
  Roadmap,
  | "id"
  | "goalId"
  | "weight"
  | "progressMode"
  | "manualProgress"
  | "status"
  | "archivedAt"
  | "deletedAt"
>;

export type ProgressMilestoneNode = Pick<
  Milestone,
  | "id"
  | "roadmapId"
  | "weight"
  | "completionMode"
  | "manualProgress"
  | "manualWeight"
  | "status"
  | "archivedAt"
  | "deletedAt"
>;

export type ProgressProjectNode = Pick<
  Project,
  | "id"
  | "progressMode"
  | "manualProgress"
  | "status"
  | "archivedAt"
  | "deletedAt"
>;

export type ProgressActivityNode = Pick<
  Activity,
  "id" | "type" | "completionState" | "archivedAt" | "deletedAt"
>;

export interface ProgressLinkBase {
  readonly weight?: number | null;
  readonly deletedAt?: Date | null;
}

export interface ProgressProjectGoalLink extends ProgressLinkBase {
  readonly projectId: string;
  readonly goalId: string;
}

export interface ProgressProjectMilestoneLink extends ProgressLinkBase {
  readonly projectId: string;
  readonly milestoneId: string;
}

export interface ProgressActivityGoalLink extends ProgressLinkBase {
  readonly activityId: string;
  readonly goalId: string;
}

export interface ProgressActivityProjectLink extends ProgressLinkBase {
  readonly activityId: string;
  readonly projectId: string;
}

export interface ProgressActivityMilestoneLink extends ProgressLinkBase {
  readonly activityId: string;
  readonly milestoneId: string;
}

export interface ProgressSubProjectLink extends ProgressLinkBase {
  readonly parentProjectId: string;
  readonly childProjectId: string;
}

export interface ProgressGraphSnapshot {
  readonly goals?: readonly ProgressGoalNode[];
  readonly roadmaps?: readonly ProgressRoadmapNode[];
  readonly milestones?: readonly ProgressMilestoneNode[];
  readonly projects?: readonly ProgressProjectNode[];
  readonly activities?: readonly ProgressActivityNode[];
  readonly projectGoals?: readonly ProgressProjectGoalLink[];
  readonly projectMilestones?: readonly ProgressProjectMilestoneLink[];
  readonly activityGoals?: readonly ProgressActivityGoalLink[];
  readonly activityProjects?: readonly ProgressActivityProjectLink[];
  readonly activityMilestones?: readonly ProgressActivityMilestoneLink[];
  readonly subProjects?: readonly ProgressSubProjectLink[];
  readonly habitProgressByActivityId?:
    | ReadonlyMap<string, number>
    | Readonly<Record<string, number>>;
}

export interface ProgressResult {
  readonly entityType: ProgressEntityType;
  readonly entityId: string;
  readonly progress: number;
  readonly mode: ProgressMode | MilestoneCompletionMode;
  readonly completedCount: number;
  readonly totalCount: number;
  readonly calculatedAt: Date;
}

interface InternalEvalResult {
  readonly rawProgress: number;
  readonly completedCount: number;
  readonly totalCount: number;
}

const WEIGHT_SUM_TOLERANCE = 0.01;

function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

function roundProgress(value: number): number {
  return Math.round(clampProgress(value) * 100) / 100;
}

function isActiveLink(link: { readonly deletedAt?: Date | null }): boolean {
  return (link.deletedAt ?? null) === null;
}

interface IndexedProgressGraph {
  readonly goalsById: Map<string, ProgressGoalNode>;
  readonly roadmapsById: Map<string, ProgressRoadmapNode>;
  readonly milestonesById: Map<string, ProgressMilestoneNode>;
  readonly projectsById: Map<string, ProgressProjectNode>;
  readonly activitiesById: Map<string, ProgressActivityNode>;
  readonly roadmapsByGoalId: Map<string, ProgressRoadmapNode[]>;
  readonly milestonesByRoadmapId: Map<string, ProgressMilestoneNode[]>;
  readonly projectGoalsByGoalId: Map<string, ProgressProjectGoalLink[]>;
  readonly projectMilestonesByMilestoneId: Map<
    string,
    ProgressProjectMilestoneLink[]
  >;
  readonly activityGoalsByGoalId: Map<string, ProgressActivityGoalLink[]>;
  readonly activityProjectsByProjectId: Map<
    string,
    ProgressActivityProjectLink[]
  >;
  readonly activityMilestonesByMilestoneId: Map<
    string,
    ProgressActivityMilestoneLink[]
  >;
  readonly subProjectsByParentId: Map<string, ProgressSubProjectLink[]>;
  readonly habitProgressByActivityId: Map<string, number>;
}

function pushGrouped<T>(map: Map<string, T[]>, key: string, value: T): void {
  const existing = map.get(key);
  if (existing) {
    existing.push(value);
  } else {
    map.set(key, [value]);
  }
}

/**
 * Builds lookup maps once so recursive calculations avoid rescanning the
 * complete snapshot for every related entity and activity.
 */
function buildIndexedGraph(
  snapshot: ProgressGraphSnapshot,
): IndexedProgressGraph {
  const goalsById = new Map<string, ProgressGoalNode>();
  for (const goal of snapshot.goals ?? []) {
    goalsById.set(goal.id, goal);
  }

  const roadmapsById = new Map<string, ProgressRoadmapNode>();
  const roadmapsByGoalId = new Map<string, ProgressRoadmapNode[]>();
  for (const roadmap of snapshot.roadmaps ?? []) {
    roadmapsById.set(roadmap.id, roadmap);
    pushGrouped(roadmapsByGoalId, roadmap.goalId, roadmap);
  }

  const milestonesById = new Map<string, ProgressMilestoneNode>();
  const milestonesByRoadmapId = new Map<string, ProgressMilestoneNode[]>();
  for (const milestone of snapshot.milestones ?? []) {
    milestonesById.set(milestone.id, milestone);
    pushGrouped(milestonesByRoadmapId, milestone.roadmapId, milestone);
  }

  const projectsById = new Map<string, ProgressProjectNode>();
  for (const project of snapshot.projects ?? []) {
    projectsById.set(project.id, project);
  }

  const activitiesById = new Map<string, ProgressActivityNode>();
  for (const activity of snapshot.activities ?? []) {
    activitiesById.set(activity.id, activity);
  }

  const projectGoalsByGoalId = new Map<string, ProgressProjectGoalLink[]>();
  for (const link of snapshot.projectGoals ?? []) {
    if (isActiveLink(link)) {
      pushGrouped(projectGoalsByGoalId, link.goalId, link);
    }
  }

  const projectMilestonesByMilestoneId = new Map<
    string,
    ProgressProjectMilestoneLink[]
  >();
  for (const link of snapshot.projectMilestones ?? []) {
    if (isActiveLink(link)) {
      pushGrouped(projectMilestonesByMilestoneId, link.milestoneId, link);
    }
  }

  const activityGoalsByGoalId = new Map<string, ProgressActivityGoalLink[]>();
  for (const link of snapshot.activityGoals ?? []) {
    if (isActiveLink(link)) {
      pushGrouped(activityGoalsByGoalId, link.goalId, link);
    }
  }

  const activityProjectsByProjectId = new Map<
    string,
    ProgressActivityProjectLink[]
  >();
  for (const link of snapshot.activityProjects ?? []) {
    if (isActiveLink(link)) {
      pushGrouped(activityProjectsByProjectId, link.projectId, link);
    }
  }

  const activityMilestonesByMilestoneId = new Map<
    string,
    ProgressActivityMilestoneLink[]
  >();
  for (const link of snapshot.activityMilestones ?? []) {
    if (isActiveLink(link)) {
      pushGrouped(activityMilestonesByMilestoneId, link.milestoneId, link);
    }
  }

  const subProjectsByParentId = new Map<string, ProgressSubProjectLink[]>();
  for (const link of snapshot.subProjects ?? []) {
    if (isActiveLink(link)) {
      pushGrouped(subProjectsByParentId, link.parentProjectId, link);
    }
  }

  const habitProgressByActivityId = new Map<string, number>();
  if (snapshot.habitProgressByActivityId instanceof Map) {
    for (const [id, score] of snapshot.habitProgressByActivityId.entries()) {
      habitProgressByActivityId.set(id, clampProgress(score));
    }
  } else if (snapshot.habitProgressByActivityId) {
    for (const [id, score] of Object.entries(
      snapshot.habitProgressByActivityId,
    )) {
      habitProgressByActivityId.set(id, clampProgress(score));
    }
  }

  return {
    goalsById,
    roadmapsById,
    milestonesById,
    projectsById,
    activitiesById,
    roadmapsByGoalId,
    milestonesByRoadmapId,
    projectGoalsByGoalId,
    projectMilestonesByMilestoneId,
    activityGoalsByGoalId,
    activityProjectsByProjectId,
    activityMilestonesByMilestoneId,
    subProjectsByParentId,
    habitProgressByActivityId,
  };
}

function getActivityScore(
  graph: IndexedProgressGraph,
  activity: ProgressActivityNode,
): number {
  if (activity.type === "habit") {
    const custom = graph.habitProgressByActivityId.get(activity.id);
    if (custom !== undefined) {
      return custom;
    }
  }
  return activity.completionState === "completed" ? 100 : 0;
}

function summarizeActivityIds(
  graph: IndexedProgressGraph,
  activityIds: ReadonlySet<string>,
): InternalEvalResult {
  let totalCount = 0;
  let completedCount = 0;
  let scoreSum = 0;

  for (const activityId of activityIds) {
    const activity = graph.activitiesById.get(activityId);
    if (!activity || !isActivityIncludedInProgress(activity)) {
      continue;
    }
    totalCount += 1;
    const score = getActivityScore(graph, activity);
    scoreSum += score;
    if (score >= 100) {
      completedCount += 1;
    }
  }

  return {
    rawProgress: totalCount === 0 ? 0 : scoreSum / totalCount,
    completedCount,
    totalCount,
  };
}

function enterNode(visiting: Set<string>, key: string): void {
  if (visiting.has(key)) {
    throw new InvariantViolationError(
      `Cycle detected in progress dependency graph at ${key}`,
      {
        code: "CYCLE_DETECTED",
        details: { nodeKey: key, path: [...visiting, key] },
      },
    );
  }
  visiting.add(key);
}

function collectProjectActivityIds(
  graph: IndexedProgressGraph,
  projectId: string,
  outActivityIds: Set<string>,
  visiting: Set<string>,
): void {
  const project = graph.projectsById.get(projectId);
  if (!project || !isContainerIncludedInProgress(project)) {
    return;
  }

  const key = `project:${projectId}`;
  enterNode(visiting, key);

  try {
    for (const link of graph.activityProjectsByProjectId.get(projectId) ?? []) {
      const activity = graph.activitiesById.get(link.activityId);
      if (activity && isActivityIncludedInProgress(activity)) {
        outActivityIds.add(activity.id);
      }
    }

    for (const subLink of graph.subProjectsByParentId.get(projectId) ?? []) {
      collectProjectActivityIds(
        graph,
        subLink.childProjectId,
        outActivityIds,
        visiting,
      );
    }
  } finally {
    visiting.delete(key);
  }
}

function collectMilestoneActivityIds(
  graph: IndexedProgressGraph,
  milestoneId: string,
  outActivityIds: Set<string>,
  visiting: Set<string>,
): void {
  const milestone = graph.milestonesById.get(milestoneId);
  if (!milestone || !isContainerIncludedInProgress(milestone)) {
    return;
  }

  const key = `milestone:${milestoneId}`;
  enterNode(visiting, key);

  try {
    for (const link of graph.activityMilestonesByMilestoneId.get(milestoneId) ??
      []) {
      const activity = graph.activitiesById.get(link.activityId);
      if (activity && isActivityIncludedInProgress(activity)) {
        outActivityIds.add(activity.id);
      }
    }

    for (const link of graph.projectMilestonesByMilestoneId.get(milestoneId) ??
      []) {
      collectProjectActivityIds(
        graph,
        link.projectId,
        outActivityIds,
        visiting,
      );
    }
  } finally {
    visiting.delete(key);
  }
}

function collectRoadmapActivityIds(
  graph: IndexedProgressGraph,
  roadmapId: string,
  outActivityIds: Set<string>,
  visiting: Set<string>,
): void {
  const roadmap = graph.roadmapsById.get(roadmapId);
  if (!roadmap || !isContainerIncludedInProgress(roadmap)) {
    return;
  }

  const key = `roadmap:${roadmapId}`;
  enterNode(visiting, key);

  try {
    for (const milestone of graph.milestonesByRoadmapId.get(roadmapId) ?? []) {
      collectMilestoneActivityIds(
        graph,
        milestone.id,
        outActivityIds,
        visiting,
      );
    }
  } finally {
    visiting.delete(key);
  }
}

interface WeightedChildItem {
  readonly weight: number | null | undefined;
  readonly rawProgress: number;
}

function evaluateWeightedChildren(
  items: readonly WeightedChildItem[],
  scopeType: ProgressEntityType,
  scopeId: string,
): InternalEvalResult {
  if (items.length === 0) {
    return { rawProgress: 0, completedCount: 0, totalCount: 0 };
  }

  const hasAnyExplicitWeight = items.some(
    (item) => item.weight !== null && item.weight !== undefined,
  );

  let weights: number[];
  if (!hasAnyExplicitWeight) {
    const equalWeight = 100 / items.length;
    weights = items.map(() => equalWeight);
  } else {
    let weightSum = 0;
    weights = items.map((item) => {
      if (
        item.weight === null ||
        item.weight === undefined ||
        !Number.isFinite(item.weight) ||
        item.weight <= 0
      ) {
        throw new InvariantViolationError(
          `All children in weighted_automatic ${scopeType} (${scopeId}) must have positive weights when any explicit weight is set`,
          {
            code: "INVALID_WEIGHT_SUM",
            details: { scopeType, scopeId },
          },
        );
      }
      weightSum += item.weight;
      return item.weight;
    });

    if (Math.abs(weightSum - 100) > WEIGHT_SUM_TOLERANCE) {
      throw new InvariantViolationError(
        `Weights for weighted_automatic ${scopeType} (${scopeId}) must sum to 100 (got ${weightSum})`,
        {
          code: "INVALID_WEIGHT_SUM",
          details: { scopeType, scopeId, sum: weightSum },
        },
      );
    }
  }

  let weightedProgress = 0;
  let completedCount = 0;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]!;
    const weight = weights[i]!;
    weightedProgress += (weight / 100) * item.rawProgress;
    if (item.rawProgress >= 100) {
      completedCount += 1;
    }
  }

  return {
    rawProgress: clampProgress(weightedProgress),
    completedCount,
    totalCount: items.length,
  };
}

function evaluateProjectInternal(
  graph: IndexedProgressGraph,
  projectId: string,
  visiting: Set<string>,
): InternalEvalResult {
  const project = graph.projectsById.get(projectId);
  if (!project) {
    throw NotFoundError.forEntity("project", projectId);
  }

  if (project.progressMode === "manual") {
    return {
      rawProgress: clampProgress(project.manualProgress ?? 0),
      completedCount: 0,
      totalCount: 0,
    };
  }

  const key = `project:${projectId}`;
  enterNode(visiting, key);

  try {
    if (project.progressMode === "automatic") {
      const activityIds = new Set<string>();
      for (const link of graph.activityProjectsByProjectId.get(projectId) ?? []) {
        const activity = graph.activitiesById.get(link.activityId);
        if (activity && isActivityIncludedInProgress(activity)) {
          activityIds.add(activity.id);
        }
      }
      for (const subLink of graph.subProjectsByParentId.get(projectId) ?? []) {
        collectProjectActivityIds(
          graph,
          subLink.childProjectId,
          activityIds,
          visiting,
        );
      }
      return summarizeActivityIds(graph, activityIds);
    }

    // weighted_automatic
    const children: WeightedChildItem[] = [];
    for (const link of graph.activityProjectsByProjectId.get(projectId) ?? []) {
      const activity = graph.activitiesById.get(link.activityId);
      if (!activity || !isActivityIncludedInProgress(activity)) {
        continue;
      }
      children.push({
        weight: link.weight,
        rawProgress: getActivityScore(graph, activity),
      });
    }
    for (const subLink of graph.subProjectsByParentId.get(projectId) ?? []) {
      const childProject = graph.projectsById.get(subLink.childProjectId);
      if (!childProject || !isContainerIncludedInProgress(childProject)) {
        continue;
      }
      const childResult = evaluateProjectInternal(
        graph,
        childProject.id,
        visiting,
      );
      children.push({
        weight: subLink.weight,
        rawProgress: childResult.rawProgress,
      });
    }
    return evaluateWeightedChildren(children, "project", projectId);
  } finally {
    visiting.delete(key);
  }
}

function evaluateMilestoneInternal(
  graph: IndexedProgressGraph,
  milestoneId: string,
  visiting: Set<string>,
): InternalEvalResult {
  const milestone = graph.milestonesById.get(milestoneId);
  if (!milestone) {
    throw NotFoundError.forEntity("milestone", milestoneId);
  }

  if (milestone.completionMode === "manual") {
    return {
      rawProgress: clampProgress(milestone.manualProgress ?? 0),
      completedCount: 0,
      totalCount: 0,
    };
  }

  const key = `milestone:${milestoneId}`;
  enterNode(visiting, key);

  try {
    const activityIds = new Set<string>();
    for (const link of graph.activityMilestonesByMilestoneId.get(milestoneId) ??
      []) {
      const activity = graph.activitiesById.get(link.activityId);
      if (activity && isActivityIncludedInProgress(activity)) {
        activityIds.add(activity.id);
      }
    }
    for (const link of graph.projectMilestonesByMilestoneId.get(milestoneId) ??
      []) {
      collectProjectActivityIds(graph, link.projectId, activityIds, visiting);
    }

    const autoResult = summarizeActivityIds(graph, activityIds);
    if (milestone.completionMode === "automatic") {
      return autoResult;
    }

    // hybrid
    const wm = clampProgress(milestone.manualWeight ?? 50);
    const pManual = clampProgress(milestone.manualProgress ?? 0);
    const hybridProgress =
      (wm / 100) * pManual + ((100 - wm) / 100) * autoResult.rawProgress;

    return {
      rawProgress: clampProgress(hybridProgress),
      completedCount: autoResult.completedCount,
      totalCount: autoResult.totalCount,
    };
  } finally {
    visiting.delete(key);
  }
}

function evaluateRoadmapInternal(
  graph: IndexedProgressGraph,
  roadmapId: string,
  visiting: Set<string>,
): InternalEvalResult {
  const roadmap = graph.roadmapsById.get(roadmapId);
  if (!roadmap) {
    throw NotFoundError.forEntity("roadmap", roadmapId);
  }

  if (roadmap.progressMode === "manual") {
    return {
      rawProgress: clampProgress(roadmap.manualProgress ?? 0),
      completedCount: 0,
      totalCount: 0,
    };
  }

  const key = `roadmap:${roadmapId}`;
  enterNode(visiting, key);

  try {
    const activeMilestones = (
      graph.milestonesByRoadmapId.get(roadmapId) ?? []
    ).filter((milestone) => isContainerIncludedInProgress(milestone));

    if (roadmap.progressMode === "automatic") {
      const activityIds = new Set<string>();
      for (const milestone of activeMilestones) {
        collectMilestoneActivityIds(graph, milestone.id, activityIds, visiting);
      }
      return summarizeActivityIds(graph, activityIds);
    }

    // weighted_automatic
    const children: WeightedChildItem[] = activeMilestones.map((milestone) => {
      const evalResult = evaluateMilestoneInternal(graph, milestone.id, visiting);
      return {
        weight: milestone.weight,
        rawProgress: evalResult.rawProgress,
      };
    });
    return evaluateWeightedChildren(children, "roadmap", roadmapId);
  } finally {
    visiting.delete(key);
  }
}

function evaluateGoalInternal(
  graph: IndexedProgressGraph,
  goalId: string,
  visiting: Set<string>,
): InternalEvalResult {
  const goal = graph.goalsById.get(goalId);
  if (!goal) {
    throw NotFoundError.forEntity("goal", goalId);
  }

  if (goal.progressMode === "manual") {
    return {
      rawProgress: clampProgress(goal.manualProgress ?? 0),
      completedCount: 0,
      totalCount: 0,
    };
  }

  const key = `goal:${goalId}`;
  enterNode(visiting, key);

  try {
    if (goal.progressMode === "automatic") {
      const activityIds = new Set<string>();
      for (const link of graph.activityGoalsByGoalId.get(goalId) ?? []) {
        const activity = graph.activitiesById.get(link.activityId);
        if (activity && isActivityIncludedInProgress(activity)) {
          activityIds.add(activity.id);
        }
      }
      for (const link of graph.projectGoalsByGoalId.get(goalId) ?? []) {
        collectProjectActivityIds(graph, link.projectId, activityIds, visiting);
      }
      for (const roadmap of graph.roadmapsByGoalId.get(goalId) ?? []) {
        collectRoadmapActivityIds(graph, roadmap.id, activityIds, visiting);
      }
      return summarizeActivityIds(graph, activityIds);
    }

    // weighted_automatic: hierarchical direct children (roadmaps, project_goals, activity_goals)
    const children: WeightedChildItem[] = [];

    for (const roadmap of graph.roadmapsByGoalId.get(goalId) ?? []) {
      if (!isContainerIncludedInProgress(roadmap)) {
        continue;
      }
      const roadmapEval = evaluateRoadmapInternal(graph, roadmap.id, visiting);
      children.push({
        weight: roadmap.weight,
        rawProgress: roadmapEval.rawProgress,
      });
    }

    for (const link of graph.projectGoalsByGoalId.get(goalId) ?? []) {
      const project = graph.projectsById.get(link.projectId);
      if (!project || !isContainerIncludedInProgress(project)) {
        continue;
      }
      const projectEval = evaluateProjectInternal(graph, project.id, visiting);
      children.push({
        weight: link.weight,
        rawProgress: projectEval.rawProgress,
      });
    }

    for (const link of graph.activityGoalsByGoalId.get(goalId) ?? []) {
      const activity = graph.activitiesById.get(link.activityId);
      if (!activity || !isActivityIncludedInProgress(activity)) {
        continue;
      }
      children.push({
        weight: link.weight,
        rawProgress: getActivityScore(graph, activity),
      });
    }

    return evaluateWeightedChildren(children, "goal", goalId);
  } finally {
    visiting.delete(key);
  }
}

export function calculateProjectProgress(
  snapshot: ProgressGraphSnapshot,
  projectId: string,
  now: Date = new Date(),
): ProgressResult {
  return evaluateIndexedProject(buildIndexedGraph(snapshot), projectId, now);
}

function evaluateIndexedProject(graph: ReturnType<typeof buildIndexedGraph>, projectId: string, now: Date): ProgressResult {
  const project = graph.projectsById.get(projectId);
  if (!project) {
    throw NotFoundError.forEntity("project", projectId);
  }
  const result = evaluateProjectInternal(graph, projectId, new Set());
  return {
    entityType: "project",
    entityId: projectId,
    progress: roundProgress(result.rawProgress),
    mode: project.progressMode,
    completedCount: result.completedCount,
    totalCount: result.totalCount,
    calculatedAt: now,
  };
}

export function calculateMilestoneProgress(
  snapshot: ProgressGraphSnapshot,
  milestoneId: string,
  now: Date = new Date(),
): ProgressResult {
  return evaluateIndexedMilestone(buildIndexedGraph(snapshot), milestoneId, now);
}

function evaluateIndexedMilestone(graph: ReturnType<typeof buildIndexedGraph>, milestoneId: string, now: Date): ProgressResult {
  const milestone = graph.milestonesById.get(milestoneId);
  if (!milestone) {
    throw NotFoundError.forEntity("milestone", milestoneId);
  }
  const result = evaluateMilestoneInternal(graph, milestoneId, new Set());
  return {
    entityType: "milestone",
    entityId: milestoneId,
    progress: roundProgress(result.rawProgress),
    mode: milestone.completionMode,
    completedCount: result.completedCount,
    totalCount: result.totalCount,
    calculatedAt: now,
  };
}

export function calculateRoadmapProgress(
  snapshot: ProgressGraphSnapshot,
  roadmapId: string,
  now: Date = new Date(),
): ProgressResult {
  return evaluateIndexedRoadmap(buildIndexedGraph(snapshot), roadmapId, now);
}

function evaluateIndexedRoadmap(graph: ReturnType<typeof buildIndexedGraph>, roadmapId: string, now: Date): ProgressResult {
  const roadmap = graph.roadmapsById.get(roadmapId);
  if (!roadmap) {
    throw NotFoundError.forEntity("roadmap", roadmapId);
  }
  const result = evaluateRoadmapInternal(graph, roadmapId, new Set());
  return {
    entityType: "roadmap",
    entityId: roadmapId,
    progress: roundProgress(result.rawProgress),
    mode: roadmap.progressMode,
    completedCount: result.completedCount,
    totalCount: result.totalCount,
    calculatedAt: now,
  };
}

export function calculateGoalProgress(
  snapshot: ProgressGraphSnapshot,
  goalId: string,
  now: Date = new Date(),
): ProgressResult {
  return evaluateIndexedGoal(buildIndexedGraph(snapshot), goalId, now);
}

function evaluateIndexedGoal(graph: ReturnType<typeof buildIndexedGraph>, goalId: string, now: Date): ProgressResult {
  const goal = graph.goalsById.get(goalId);
  if (!goal) {
    throw NotFoundError.forEntity("goal", goalId);
  }
  const result = evaluateGoalInternal(graph, goalId, new Set());
  return {
    entityType: "goal",
    entityId: goalId,
    progress: roundProgress(result.rawProgress),
    mode: goal.progressMode,
    completedCount: result.completedCount,
    totalCount: result.totalCount,
    calculatedAt: now,
  };
}

export function calculateEntityProgress(
  snapshot: ProgressGraphSnapshot,
  entityType: ProgressEntityType,
  entityId: string,
  now: Date = new Date(),
): ProgressResult {
  switch (entityType) {
    case "goal":
      return calculateGoalProgress(snapshot, entityId, now);
    case "roadmap":
      return calculateRoadmapProgress(snapshot, entityId, now);
    case "milestone":
      return calculateMilestoneProgress(snapshot, entityId, now);
    case "project":
      return calculateProjectProgress(snapshot, entityId, now);
  }
}

export const ProgressEngine = {
  forSnapshot(snapshot: ProgressGraphSnapshot, now: Date) {
    const graph = buildIndexedGraph(snapshot);
    return {
      goal: (id: string) => evaluateIndexedGoal(graph, id, now),
      roadmap: (id: string) => evaluateIndexedRoadmap(graph, id, now),
      milestone: (id: string) => evaluateIndexedMilestone(graph, id, now),
      project: (id: string) => evaluateIndexedProject(graph, id, now),
    };
  },
  calculateGoalProgress,
  calculateRoadmapProgress,
  calculateMilestoneProgress,
  calculateProjectProgress,
  calculateEntityProgress,
} as const;
