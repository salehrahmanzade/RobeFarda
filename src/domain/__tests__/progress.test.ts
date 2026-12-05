import { describe, expect, it } from "vitest";
import {
  createActivityEntity,
  createGoalEntity,
  createMilestoneEntity,
  createProjectEntity,
  createRoadmapEntity,
} from "../entities";
import { InvariantViolationError, NotFoundError } from "../errors";
import {
  ProgressEngine,
  type ProgressGraphSnapshot,
  calculateGoalProgress,
  calculateMilestoneProgress,
  calculateProjectProgress,
  calculateRoadmapProgress,
} from "../policies";

const now = new Date("2026-12-01T10:00:00Z");
const USER_ID = "00000000-0000-4000-8000-000000000001";

describe("ProgressEngine v1", () => {
  it("deduplicates activities reached across multiple DAG paths in automatic mode (zero double counting)", () => {
    const goal = createGoalEntity({
      id: "goal-1",
      userId: USER_ID,
      title: "Launch MVP",
      progressMode: "automatic",
      now,
    });
    const roadmap = createRoadmapEntity({
      id: "rm-1",
      userId: USER_ID,
      goalId: goal.id,
      title: "Phase 1",
      now,
    });
    const milestone = createMilestoneEntity({
      id: "ms-1",
      userId: USER_ID,
      roadmapId: roadmap.id,
      title: "Core API",
      now,
    });
    const project = createProjectEntity({
      id: "proj-1",
      userId: USER_ID,
      title: "Domain Layer",
      now,
    });

    // Activity A is completed AND linked through 3 distinct paths to goal-1
    const actA = createActivityEntity({
      id: "act-a",
      userId: USER_ID,
      title: "Shared Completed Activity",
      completionState: "completed",
      now,
    });
    // Activity B is open and linked via project-1
    const actB = createActivityEntity({
      id: "act-b",
      userId: USER_ID,
      title: "Open Activity",
      completionState: "open",
      now,
    });

    const snapshot: ProgressGraphSnapshot = {
      goals: [goal],
      roadmaps: [roadmap],
      milestones: [milestone],
      projects: [project],
      activities: [actA, actB],
      projectGoals: [{ projectId: project.id, goalId: goal.id }],
      projectMilestones: [{ projectId: project.id, milestoneId: milestone.id }],
      activityGoals: [{ activityId: actA.id, goalId: goal.id }],
      activityMilestones: [{ activityId: actA.id, milestoneId: milestone.id }],
      activityProjects: [
        { activityId: actA.id, projectId: project.id },
        { activityId: actB.id, projectId: project.id },
      ],
    };

    const result = calculateGoalProgress(snapshot, goal.id, now);
    // Without deduplication actA would be counted 3x (75%); with deduplication it is 1/2 = 50%
    expect(result.progress).toBe(50);
    expect(result.completedCount).toBe(1);
    expect(result.totalCount).toBe(2);
    expect(result.mode).toBe("automatic");
    expect(result.calculatedAt).toBe(now);
  });

  it("handles lifecycle rules: Completed+Archived kept, Open+Archived/Cancelled/Soft-Deleted excluded", () => {
    const project = createProjectEntity({
      id: "proj-life",
      userId: USER_ID,
      title: "Lifecycle Check",
      progressMode: "automatic",
      now,
    });

    const completedArchived = {
      ...createActivityEntity({
        id: "a1",
        userId: USER_ID,
        title: "Done and Archived",
        completionState: "completed",
        now,
      }),
      archivedAt: now,
    };

    const openActive = createActivityEntity({
      id: "a2",
      userId: USER_ID,
      title: "Open Active",
      completionState: "open",
      now,
    });

    const openArchived = {
      ...createActivityEntity({
        id: "a3",
        userId: USER_ID,
        title: "Open Archived",
        completionState: "open",
        now,
      }),
      archivedAt: now,
    };

    const cancelled = createActivityEntity({
      id: "a4",
      userId: USER_ID,
      title: "Cancelled",
      completionState: "cancelled",
      now,
    });

    const softDeleted = {
      ...createActivityEntity({
        id: "a5",
        userId: USER_ID,
        title: "Soft Deleted Completed",
        completionState: "completed",
        now,
      }),
      deletedAt: now,
    };

    const snapshot: ProgressGraphSnapshot = {
      projects: [project],
      activities: [
        completedArchived,
        openActive,
        openArchived,
        cancelled,
        softDeleted,
      ],
      activityProjects: [
        { activityId: "a1", projectId: project.id },
        { activityId: "a2", projectId: project.id },
        { activityId: "a3", projectId: project.id },
        { activityId: "a4", projectId: project.id },
        { activityId: "a5", projectId: project.id },
      ],
    };

    const result = calculateProjectProgress(snapshot, project.id, now);
    // Only a1 (completed+archived) and a2 (open+active) count -> 1/2 = 50%
    expect(result.totalCount).toBe(2);
    expect(result.completedCount).toBe(1);
    expect(result.progress).toBe(50);
  });

  it("supports weighted_automatic with explicit weights, equal default weights, and throws INVALID_WEIGHT_SUM", () => {
    const goal = createGoalEntity({
      id: "g-weighted",
      userId: USER_ID,
      title: "Weighted Goal",
      progressMode: "weighted_automatic",
      now,
    });

    const rm1 = createRoadmapEntity({
      id: "rm-1",
      userId: USER_ID,
      goalId: goal.id,
      title: "Roadmap 1",
      weight: 30,
      progressMode: "manual",
      manualProgress: 100,
      now,
    });

    const rm2 = createRoadmapEntity({
      id: "rm-2",
      userId: USER_ID,
      goalId: goal.id,
      title: "Roadmap 2",
      weight: 70,
      progressMode: "manual",
      manualProgress: 50,
      now,
    });

    const validRes = calculateGoalProgress(
      { goals: [goal], roadmaps: [rm1, rm2] },
      goal.id,
      now,
    );
    // 0.30 * 100 + 0.70 * 50 = 65
    expect(validRes.progress).toBe(65);
    expect(validRes.completedCount).toBe(1);
    expect(validRes.totalCount).toBe(2);

    // Equal weights when all weights in scope are null
    const equalRes = calculateGoalProgress(
      {
        goals: [goal],
        roadmaps: [
          { ...rm1, weight: null },
          { ...rm2, weight: null },
        ],
      },
      goal.id,
      now,
    );
    expect(equalRes.progress).toBe(75);

    // Invalid sum (30 + 60 = 90)
    expect(() =>
      calculateGoalProgress(
        {
          goals: [goal],
          roadmaps: [rm1, { ...rm2, weight: 60 }],
        },
        goal.id,
        now,
      ),
    ).toThrow(InvariantViolationError);

    try {
      calculateGoalProgress(
        {
          goals: [goal],
          roadmaps: [rm1, { ...rm2, weight: null }],
        },
        goal.id,
        now,
      );
      expect.unreachable("Should reject mixed explicit/null weights");
    } catch (err) {
      expect(err).toBeInstanceOf(InvariantViolationError);
      expect((err as InvariantViolationError).code).toBe("INVALID_WEIGHT_SUM");
    }
  });

  it("computes hybrid milestone formula: (w_m/100)*P_manual + ((100-w_m)/100)*P_auto", () => {
    const milestone = createMilestoneEntity({
      id: "ms-hybrid",
      userId: USER_ID,
      roadmapId: "rm-1",
      title: "Hybrid Milestone",
      completionMode: "hybrid",
      manualProgress: 80,
      manualWeight: 40,
      now,
    });

    const a1 = createActivityEntity({
      id: "a1",
      userId: USER_ID,
      title: "Done",
      completionState: "completed",
      now,
    });
    const a2 = createActivityEntity({
      id: "a2",
      userId: USER_ID,
      title: "Open",
      completionState: "open",
      now,
    });

    const result = calculateMilestoneProgress(
      {
        milestones: [milestone],
        activities: [a1, a2],
        activityMilestones: [
          { activityId: "a1", milestoneId: milestone.id },
          { activityId: "a2", milestoneId: milestone.id },
        ],
      },
      milestone.id,
      now,
    );

    // P_auto = 50, P_manual = 80, w_m = 40 -> 0.4 * 80 + 0.6 * 50 = 32 + 30 = 62
    expect(result.progress).toBe(62);
    expect(result.mode).toBe("hybrid");
    expect(result.completedCount).toBe(1);
    expect(result.totalCount).toBe(2);
  });

  it("detects cycles in progress dependency graph with CYCLE_DETECTED", () => {
    const p1 = createProjectEntity({
      id: "p1",
      userId: USER_ID,
      title: "Project 1",
      progressMode: "automatic",
      now,
    });
    const p2 = createProjectEntity({
      id: "p2",
      userId: USER_ID,
      title: "Project 2",
      progressMode: "automatic",
      now,
    });

    const snapshot: ProgressGraphSnapshot = {
      projects: [p1, p2],
      subProjects: [
        { parentProjectId: "p1", childProjectId: "p2" },
        { parentProjectId: "p2", childProjectId: "p1" },
      ],
    };

    try {
      calculateProjectProgress(snapshot, "p1", now);
      expect.unreachable("Should throw CYCLE_DETECTED");
    } catch (err) {
      expect(err).toBeInstanceOf(InvariantViolationError);
      expect((err as InvariantViolationError).code).toBe("CYCLE_DETECTED");
    }
  });

  it("never mutates container status when progress reaches 100 and computes Roadmap weighted rollup", () => {
    const roadmap = createRoadmapEntity({
      id: "rm-100",
      userId: USER_ID,
      goalId: "g1",
      title: "Active Roadmap at 100%",
      progressMode: "weighted_automatic",
      status: "active",
      now,
    });
    const ms1 = createMilestoneEntity({
      id: "ms-1",
      userId: USER_ID,
      roadmapId: roadmap.id,
      title: "Done MS",
      completionMode: "manual",
      manualProgress: 100,
      weight: 100,
      status: "active",
      now,
    });

    const res = calculateRoadmapProgress(
      { roadmaps: [roadmap], milestones: [ms1] },
      roadmap.id,
      now,
    );

    expect(res.progress).toBe(100);
    expect(roadmap.status).toBe("active");
    expect(ms1.status).toBe("active");

    expect(() =>
      ProgressEngine.calculateEntityProgress({}, "goal", "missing-id", now),
    ).toThrow(NotFoundError);
  });

  it("scores habits strictly from habitProgressByActivityId and never falls back to legacy completionState='completed'", () => {
    const project = createProjectEntity({
      id: "proj-habit",
      userId: USER_ID,
      title: "Habit Progress Project",
      progressMode: "automatic",
      now,
    });

    const baseHabit = createActivityEntity({
      id: "habit-legacy",
      userId: USER_ID,
      type: "habit",
      title: "Legacy Completed Habit",
      now,
    });

    const legacyCompletedHabit = {
      ...baseHabit,
      completionState: "completed" as const,
    };

    const secondHabit = createActivityEntity({
      id: "habit-active",
      userId: USER_ID,
      type: "habit",
      title: "Active Habit",
      now,
    });

    // Without habitProgressByActivityId, legacy habit with completionState='completed' MUST score 0
    const zeroResult = calculateProjectProgress(
      {
        projects: [project],
        activities: [legacyCompletedHabit],
        activityProjects: [
          { activityId: legacyCompletedHabit.id, projectId: project.id },
        ],
      },
      project.id,
      now,
    );
    expect(zeroResult.progress).toBe(0);
    expect(zeroResult.completedCount).toBe(0);
    expect(zeroResult.totalCount).toBe(1);

    // With habitProgressByActivityId populated, uses those exact scores (100 and 50 -> avg 75)
    const populatedResult = calculateProjectProgress(
      {
        projects: [project],
        activities: [legacyCompletedHabit, secondHabit],
        activityProjects: [
          { activityId: legacyCompletedHabit.id, projectId: project.id },
          { activityId: secondHabit.id, projectId: project.id },
        ],
        habitProgressByActivityId: new Map([
          [legacyCompletedHabit.id, 50],
          [secondHabit.id, 100],
        ]),
      },
      project.id,
      now,
    );
    expect(populatedResult.progress).toBe(75);
    expect(populatedResult.completedCount).toBe(1);
    expect(populatedResult.totalCount).toBe(2);
  });
});
