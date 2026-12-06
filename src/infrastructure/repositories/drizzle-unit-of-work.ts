import type { RepositoryRegistry, UnitOfWork } from "../../application/ports";
import type { LifeOsDatabase } from "../db";
import { createDrizzleChangeLogRepository } from "./drizzle-change-log.repository";
import {
  createDrizzleLifeAreaRepository,
  createDrizzleTagRepository,
  createDrizzleVisionRepository,
} from "./drizzle-core.repositories";
import {
  createDrizzleActivityRepository,
  createDrizzleActivityStepRepository,
  createDrizzleNoteRepository,
} from "./drizzle-execution.repositories";
import { createDrizzleHabitCheckinRepository } from "./drizzle-habit-checkins.repository";
import { createDrizzleHabitTargetRepository } from "./drizzle-habit-targets.repository";
import { createDrizzlePlannerRepository } from "./drizzle-planner.repository";
import { createDrizzleTimeEntryRepository } from "./drizzle-time-entries.repository";
import {
  createDrizzleGoalRepository,
  createDrizzleMilestoneRepository,
  createDrizzleProjectRepository,
  createDrizzleRoadmapRepository,
} from "./drizzle-planning.repositories";
import { createDrizzleProgressReaderRepository } from "./drizzle-progress-reader.repository";
import {
  createDrizzleRecurrenceRuleVersionRepository,
  createDrizzleRecurringGroupRepository,
} from "./drizzle-recurrence.repository";
import { createDrizzleRelationRepository } from "./drizzle-relations.repository";
import type { DbExecutor } from "./repository-helpers";
import { createKnowledgeReader } from "./drizzle-knowledge-reader";

export function createDrizzleRepositoryRegistry(
  executor: DbExecutor,
): RepositoryRegistry {
  return {
    knowledge: createKnowledgeReader(executor),
    habitTargets: createDrizzleHabitTargetRepository(executor),
    timeEntries: createDrizzleTimeEntryRepository(executor),
    planner: createDrizzlePlannerRepository(executor),
    lifeAreas: createDrizzleLifeAreaRepository(executor),
    tags: createDrizzleTagRepository(executor),
    visions: createDrizzleVisionRepository(executor),
    goals: createDrizzleGoalRepository(executor),
    roadmaps: createDrizzleRoadmapRepository(executor),
    milestones: createDrizzleMilestoneRepository(executor),
    projects: createDrizzleProjectRepository(executor),
    activities: createDrizzleActivityRepository(executor),
    activitySteps: createDrizzleActivityStepRepository(executor),
    habitCheckins: createDrizzleHabitCheckinRepository(executor),
    recurringGroups: createDrizzleRecurringGroupRepository(executor),
    recurrenceRuleVersions: createDrizzleRecurrenceRuleVersionRepository(executor),
    notes: createDrizzleNoteRepository(executor),
    relations: createDrizzleRelationRepository(executor),
    progressReader: createDrizzleProgressReaderRepository(executor),
    changeLog: createDrizzleChangeLogRepository(executor),
  };
}

export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(private readonly db: LifeOsDatabase) {}

  async execute<T>(fn: (repos: RepositoryRegistry) => Promise<T>, options?: { consistentRead: boolean }): Promise<T> {
    return this.db.transaction(async (tx) => {
      // Every repository in this callback shares the same transaction, including change_log writes.
      const repos = createDrizzleRepositoryRegistry(tx);
      return fn(repos);
    }, options?.consistentRead ? { isolationLevel: "repeatable read", accessMode: "read only" } : undefined);
  }
}
