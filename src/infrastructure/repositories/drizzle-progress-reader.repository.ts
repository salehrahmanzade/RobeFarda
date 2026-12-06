import { and, asc, between, eq, isNull } from "drizzle-orm";
import { addDaysToIsoDate, formatLocalIsoDate } from "../../shared/date-time";
import type { ProgressReaderRepository } from "../../application/ports";
import type {
  ActivityType,
  CompletionState,
  GoalStatus,
  HabitCheckin,
  MilestoneCompletionMode,
  MilestoneStatus,
  ProgressMode,
  ProjectStatus,
  RoadmapStatus,
} from "../../domain/entities";
import {
  type ProgressGraphSnapshot,
  evaluateHabitSummary,
  HABIT_PROGRESS_LOOKBACK_DAYS,
} from "../../domain/policies";
import {
  activities,
  activityGoals,
  activityMilestones,
  activityProjects,
  appUsers,
  goals,
  habitCheckins,
  milestones,
  projectGoals,
  projectMilestones,
  projects,
  roadmaps,
} from "../db/schema";
import { mapHabitCheckinRow, toNullableNumber } from "./mappers";
import type { DbExecutor } from "./repository-helpers";

export function createDrizzleProgressReaderRepository(
  executor: DbExecutor,
): ProgressReaderRepository {
  return {
    async loadSnapshot(userId, now = new Date()): Promise<ProgressGraphSnapshot> {
      const goalRows = await executor
        .select({
          id: goals.id,
          progressMode: goals.progressMode,
          manualProgress: goals.manualProgress,
          status: goals.status,
          archivedAt: goals.archivedAt,
          deletedAt: goals.deletedAt,
        })
        .from(goals)
        .where(and(eq(goals.userId, userId), isNull(goals.deletedAt)));

      const roadmapRows = await executor
        .select({
          id: roadmaps.id,
          goalId: roadmaps.goalId,
          weight: roadmaps.weight,
          progressMode: roadmaps.progressMode,
          manualProgress: roadmaps.manualProgress,
          status: roadmaps.status,
          archivedAt: roadmaps.archivedAt,
          deletedAt: roadmaps.deletedAt,
        })
        .from(roadmaps)
        .where(and(eq(roadmaps.userId, userId), isNull(roadmaps.deletedAt)));

      const milestoneRows = await executor
        .select({
          id: milestones.id,
          roadmapId: milestones.roadmapId,
          weight: milestones.weight,
          completionMode: milestones.completionMode,
          manualProgress: milestones.manualProgress,
          manualWeight: milestones.manualWeight,
          status: milestones.status,
          archivedAt: milestones.archivedAt,
          deletedAt: milestones.deletedAt,
        })
        .from(milestones)
        .where(and(eq(milestones.userId, userId), isNull(milestones.deletedAt)));

      const projectRows = await executor
        .select({
          id: projects.id,
          progressMode: projects.progressMode,
          manualProgress: projects.manualProgress,
          status: projects.status,
          archivedAt: projects.archivedAt,
          deletedAt: projects.deletedAt,
        })
        .from(projects)
        .where(and(eq(projects.userId, userId), isNull(projects.deletedAt)));

      const [userRow] = await executor
        .select({ timezone: appUsers.timezone })
        .from(appUsers)
        .where(eq(appUsers.id, userId))
        .limit(1);
      const userTimezone = userRow?.timezone ?? null;

      const activityRows = await executor
        .select({
          id: activities.id,
          type: activities.type,
          completionState: activities.completionState,
          habitScheduleRule: activities.habitScheduleRule,
          habitTimezone: activities.habitTimezone,
          createdAt: activities.createdAt,
          archivedAt: activities.archivedAt,
          deletedAt: activities.deletedAt,
        })
        .from(activities)
        .where(and(eq(activities.userId, userId), isNull(activities.deletedAt)));

      const habitRows = activityRows.filter((row) => row.type === "habit");
      // The union of all local 30-day windows fits within this UTC envelope.
      // The policy still evaluates each habit against its own exact local dates.
      const utcToday = formatLocalIsoDate(now, "UTC");
      const checkinRows =
        habitRows.length === 0
          ? []
          : await executor
              .select()
              .from(habitCheckins)
              .where(
                and(
                  eq(habitCheckins.userId, userId),
                  between(habitCheckins.occurrenceDate, addDaysToIsoDate(utcToday, -HABIT_PROGRESS_LOOKBACK_DAYS), addDaysToIsoDate(utcToday, 1)),
                  isNull(habitCheckins.deletedAt),
                ),
              )
              .orderBy(asc(habitCheckins.occurrenceDate), asc(habitCheckins.id));

      const checkinsByActivityId = new Map<string, HabitCheckin[]>();
      for (const row of checkinRows) {
        const mapped = mapHabitCheckinRow(row);
        const existing = checkinsByActivityId.get(mapped.activityId);
        if (existing) {
          existing.push(mapped);
        } else {
          checkinsByActivityId.set(mapped.activityId, [mapped]);
        }
      }

      const habitProgressByActivityId: Record<string, number> = {};
      for (const habitRow of habitRows) {
        const summary = evaluateHabitSummary({
          habit: {
            id: habitRow.id,
            type: "habit",
            habitScheduleRule: habitRow.habitScheduleRule,
            habitTimezone: habitRow.habitTimezone,
            createdAt: habitRow.createdAt,
            deletedAt: habitRow.deletedAt,
            archivedAt: habitRow.archivedAt,
            completionState: habitRow.completionState as CompletionState,
          },
          checkins: checkinsByActivityId.get(habitRow.id) ?? [],
          fallbackTimezone: userTimezone,
          now,
        });
        habitProgressByActivityId[habitRow.id] = summary.periodProgress;
      }

      const projectGoalRows = await executor
        .select({
          projectId: projectGoals.projectId,
          goalId: projectGoals.goalId,
          weight: projectGoals.weight,
          deletedAt: projectGoals.deletedAt,
        })
        .from(projectGoals)
        .where(and(eq(projectGoals.userId, userId), isNull(projectGoals.deletedAt)));

      const projectMilestoneRows = await executor
        .select({
          projectId: projectMilestones.projectId,
          milestoneId: projectMilestones.milestoneId,
          weight: projectMilestones.weight,
          deletedAt: projectMilestones.deletedAt,
        })
        .from(projectMilestones)
        .where(
          and(
            eq(projectMilestones.userId, userId),
            isNull(projectMilestones.deletedAt),
          ),
        );

      const activityGoalRows = await executor
        .select({
          activityId: activityGoals.activityId,
          goalId: activityGoals.goalId,
          weight: activityGoals.weight,
          deletedAt: activityGoals.deletedAt,
        })
        .from(activityGoals)
        .where(
          and(eq(activityGoals.userId, userId), isNull(activityGoals.deletedAt)),
        );

      const activityProjectRows = await executor
        .select({
          activityId: activityProjects.activityId,
          projectId: activityProjects.projectId,
          weight: activityProjects.weight,
          deletedAt: activityProjects.deletedAt,
        })
        .from(activityProjects)
        .where(
          and(
            eq(activityProjects.userId, userId),
            isNull(activityProjects.deletedAt),
          ),
        );

      const activityMilestoneRows = await executor
        .select({
          activityId: activityMilestones.activityId,
          milestoneId: activityMilestones.milestoneId,
          weight: activityMilestones.weight,
          deletedAt: activityMilestones.deletedAt,
        })
        .from(activityMilestones)
        .where(
          and(
            eq(activityMilestones.userId, userId),
            isNull(activityMilestones.deletedAt),
          ),
        );

      return {
        goals: goalRows.map((row) => ({
          id: row.id,
          progressMode: row.progressMode as ProgressMode,
          manualProgress: toNullableNumber(row.manualProgress),
          status: row.status as GoalStatus,
          archivedAt: row.archivedAt,
          deletedAt: row.deletedAt,
        })),
        roadmaps: roadmapRows.map((row) => ({
          id: row.id,
          goalId: row.goalId,
          weight: toNullableNumber(row.weight),
          progressMode: row.progressMode as ProgressMode,
          manualProgress: toNullableNumber(row.manualProgress),
          status: row.status as RoadmapStatus,
          archivedAt: row.archivedAt,
          deletedAt: row.deletedAt,
        })),
        milestones: milestoneRows.map((row) => ({
          id: row.id,
          roadmapId: row.roadmapId,
          weight: toNullableNumber(row.weight),
          completionMode: row.completionMode as MilestoneCompletionMode,
          manualProgress: toNullableNumber(row.manualProgress),
          manualWeight: toNullableNumber(row.manualWeight),
          status: row.status as MilestoneStatus,
          archivedAt: row.archivedAt,
          deletedAt: row.deletedAt,
        })),
        projects: projectRows.map((row) => ({
          id: row.id,
          progressMode: row.progressMode as ProgressMode,
          manualProgress: toNullableNumber(row.manualProgress),
          status: row.status as ProjectStatus,
          archivedAt: row.archivedAt,
          deletedAt: row.deletedAt,
        })),
        activities: activityRows.map((row) => ({
          id: row.id,
          type: row.type as ActivityType,
          completionState: row.completionState as CompletionState,
          archivedAt: row.archivedAt,
          deletedAt: row.deletedAt,
        })),
        projectGoals: projectGoalRows.map((row) => ({
          projectId: row.projectId,
          goalId: row.goalId,
          weight: toNullableNumber(row.weight),
          deletedAt: row.deletedAt,
        })),
        projectMilestones: projectMilestoneRows.map((row) => ({
          projectId: row.projectId,
          milestoneId: row.milestoneId,
          weight: toNullableNumber(row.weight),
          deletedAt: row.deletedAt,
        })),
        activityGoals: activityGoalRows.map((row) => ({
          activityId: row.activityId,
          goalId: row.goalId,
          weight: toNullableNumber(row.weight),
          deletedAt: row.deletedAt,
        })),
        activityProjects: activityProjectRows.map((row) => ({
          activityId: row.activityId,
          projectId: row.projectId,
          weight: toNullableNumber(row.weight),
          deletedAt: row.deletedAt,
        })),
        activityMilestones: activityMilestoneRows.map((row) => ({
          activityId: row.activityId,
          milestoneId: row.milestoneId,
          weight: toNullableNumber(row.weight),
          deletedAt: row.deletedAt,
        })),
        habitProgressByActivityId,
      };
    },
  };
}
