import { describe, expect, it } from "vitest";
import {
  MAX_HABIT_WINDOW_DAYS,
  RELATION_KINDS,
  WEIGHTED_RELATION_KINDS,
  convertNoteToActivitySchema,
  createActivitySchema,
  createActivityStepSchema,
  createGoalSchema,
  createLifeAreaSchema,
  createMilestoneSchema,
  createNoteSchema,
  createProjectSchema,
  createRoadmapSchema,
  createTagSchema,
  createVisionSchema,
  habitDayStatusSchema,
  habitOverviewQuerySchema,
  linkRelationSchema,
  listHabitCheckinsQuerySchema,
  listQuerySchema,
  progressResponseSchema,
  recordHabitCheckinSchema,
  unlinkRelationSchema,
  updateActivitySchema,
  updateGoalSchema,
} from "../../shared/contracts";

const UUID_A = "550e8400-e29b-41d4-a716-446655440001";
const UUID_B = "550e8400-e29b-41d4-a716-446655440002";

describe("Shared Zod contracts", () => {
  it("supports zero-friction create for Goal and Activity with defaults", () => {
    const goal = createGoalSchema.parse({ title: "Learn Persian Calligraphy" });
    expect(goal.title).toBe("Learn Persian Calligraphy");
    expect(goal.progressMode).toBe("automatic");
    expect(goal.status).toBe("active");

    const activity = createActivitySchema.parse({ title: "Buy pen" });
    expect(activity.title).toBe("Buy pen");
    expect(activity.type).toBe("todo");
    expect(activity.isAllDay).toBe(false);
    expect(activity.isStarred).toBe(false);
    expect(activity.priority).toBe(0);
    expect(activity.completionState).toBe("open");
  });

  it("validates IANA timezones, YYYY-MM-DD dates, priorities, and ISO timestamps on Activity", () => {
    const valid = createActivitySchema.parse({
      title: "Daily meditation",
      type: "habit",
      plannedForDate: "2026-12-01",
      scheduledAt: "2026-12-01T07:00:00+03:30",
      habitTimezone: "Asia/Tehran",
      habitMeasurement: "duration",
      habitTargetValue: 15,
      habitTargetUnit: "minutes",
      habitAdviceTime: "07:00",
      priority: 3,
      estimatedDurationSeconds: 900,
    });
    expect(valid.scheduledAt).toBeInstanceOf(Date);
    expect(valid.habitTimezone).toBe("Asia/Tehran");

    expect(
      createActivitySchema.safeParse({
        title: "Bad TZ",
        habitTimezone: "+03:30",
      }).success,
    ).toBe(false);

    expect(
      createActivitySchema.safeParse({
        title: "Bad Date",
        plannedForDate: "2026-02-30",
      }).success,
    ).toBe(false);

    expect(
      createActivitySchema.safeParse({
        title: "Bad Priority",
        priority: 4,
      }).success,
    ).toBe(false);

    // Update accepts optional type so domain layer can reject immutable changes
    const updateParsed = updateActivitySchema.parse({
      type: "task",
      baseServerRevision: 2,
    });
    expect(updateParsed.type).toBe("task");
    expect(updateParsed.baseServerRevision).toBe(2);
  });

  it("validates Milestone hybrid manualWeight invariant and Goal/Roadmap/Project date ranges", () => {
    expect(
      createMilestoneSchema.safeParse({
        roadmapId: UUID_A,
        title: "Hybrid without weight",
        completionMode: "hybrid",
      }).success,
    ).toBe(false);

    expect(
      createMilestoneSchema.safeParse({
        roadmapId: UUID_A,
        title: "Hybrid with weight",
        completionMode: "hybrid",
        manualWeight: 40,
      }).success,
    ).toBe(true);

    expect(
      createGoalSchema.safeParse({
        title: "Bad date range",
        startAt: "2026-12-10T00:00:00Z",
        targetAt: "2026-12-01T00:00:00Z",
      }).success,
    ).toBe(false);

    expect(
      updateGoalSchema.safeParse({
        title: "Updated",
        baseServerRevision: 3,
      }).success,
    ).toBe(true);
  });

  it("validates all 14 relation kinds and restricts weights to the 5 weighted relations", () => {
    expect(RELATION_KINDS).toHaveLength(14);
    expect(WEIGHTED_RELATION_KINDS).toHaveLength(5);

    for (const kind of WEIGHTED_RELATION_KINDS) {
      expect(
        linkRelationSchema.safeParse({
          relationKind: kind,
          sourceId: UUID_A,
          targetId: UUID_B,
          weight: 50,
        }).success,
      ).toBe(true);
    }

    expect(
      linkRelationSchema.safeParse({
        relationKind: "activity_tags",
        sourceId: UUID_A,
        targetId: UUID_B,
        weight: 25,
      }).success,
    ).toBe(false);

    expect(
      linkRelationSchema.safeParse({
        relationKind: "activity_goals",
        sourceId: UUID_A,
        targetId: UUID_B,
        weight: 0,
      }).success,
    ).toBe(false);

    expect(
      unlinkRelationSchema.safeParse({
        relationKind: "note_goals",
        sourceId: UUID_A,
        targetId: UUID_B,
      }).success,
    ).toBe(true);
  });

  it("validates Core, Vision, Roadmap, Project, ActivityStep, Note, ListQuery, and ProgressResponse contracts", () => {
    expect(createLifeAreaSchema.parse({ name: "Health" }).name).toBe("Health");
    expect(createTagSchema.parse({ name: "DeepWork" }).name).toBe("DeepWork");
    expect(
      createVisionSchema.parse({
        title: "Healthy Life",
        externalUrl: "https://example.com/vision",
      }).title,
    ).toBe("Healthy Life");
    expect(
      createRoadmapSchema.parse({ goalId: UUID_A, title: "Q1" }).progressMode,
    ).toBe("automatic");
    expect(createProjectSchema.parse({ title: "Site" }).status).toBe("active");
    expect(
      createActivityStepSchema.parse({ title: "Draft outline" }).isCompleted,
    ).toBe(false);

    const note = createNoteSchema.parse({ content: "Quick thought" });
    expect(note.noteKind).toBe("note");
    expect(note.isPinned).toBe(false);

    const promo = convertNoteToActivitySchema.parse({
      plannedForDate: "2026-12-02",
      priority: 1,
    });
    expect(promo.type).toBe("todo");

    const query = listQuerySchema.parse({});
    expect(query.includeArchived).toBe(false);
    expect(query.includeDeleted).toBe(false);

    const progress = progressResponseSchema.parse({
      entityType: "goal",
      entityId: UUID_A,
      progress: 75,
      mode: "automatic",
      completedCount: 3,
      totalCount: 4,
      calculatedAt: new Date("2026-12-01T10:00:00Z"),
    });
    expect(progress.progress).toBe(75);

    const checkinInput = recordHabitCheckinSchema.parse({
      occurrenceDate: "2026-12-01",
      isCompleted: true,
      recordedValue: 20,
      note: "Great session",
      clientRecordedAt: "2026-12-01T10:00:00Z",
    });
    expect(checkinInput.clientRecordedAt).toBeInstanceOf(Date);
    expect(
      recordHabitCheckinSchema.safeParse({
        isCompleted: true,
        recordedValue: -5,
      }).success,
    ).toBe(false);

    expect(listHabitCheckinsQuerySchema.parse({}).includeDeleted).toBe(false);
    expect(habitOverviewQuerySchema.parse({ days: "21" }).days).toBe(21);

    // Habit day status includes unscheduled
    expect(habitDayStatusSchema.parse("unscheduled")).toBe("unscheduled");
    expect(MAX_HABIT_WINDOW_DAYS).toBe(90);

    // recordedValue aligned with PG numeric(12,3)
    expect(
      recordHabitCheckinSchema.parse({
        isCompleted: true,
        recordedValue: 999999999.999,
      }).recordedValue,
    ).toBe(999999999.999);
    expect(
      recordHabitCheckinSchema.parse({
        isCompleted: true,
        recordedValue: 12.345,
      }).recordedValue,
    ).toBe(12.345);
    expect(
      recordHabitCheckinSchema.safeParse({
        isCompleted: true,
        recordedValue: 1000000000,
      }).success,
    ).toBe(false);
    expect(
      recordHabitCheckinSchema.safeParse({
        isCompleted: true,
        recordedValue: 1.2345,
      }).success,
    ).toBe(false);

    // Date window <= 90 days inclusive and fromDate <= toDate
    expect(
      listHabitCheckinsQuerySchema.safeParse({
        fromDate: "2026-09-03",
        toDate: "2026-12-01",
      }).success,
    ).toBe(true); // exactly 90 inclusive days
    expect(
      listHabitCheckinsQuerySchema.safeParse({
        fromDate: "2026-09-02",
        toDate: "2026-12-01",
      }).success,
    ).toBe(false); // 91 days
    expect(
      listHabitCheckinsQuerySchema.safeParse({
        fromDate: "2026-12-05",
        toDate: "2026-12-01",
      }).success,
    ).toBe(false);

    expect(
      habitOverviewQuerySchema.safeParse({
        fromDate: "2026-09-03",
        toDate: "2026-12-01",
      }).success,
    ).toBe(true);
    expect(
      habitOverviewQuerySchema.safeParse({
        fromDate: "2026-09-02",
        toDate: "2026-12-01",
      }).success,
    ).toBe(false);
    expect(
      habitOverviewQuerySchema.safeParse({
        fromDate: "2026-12-05",
        toDate: "2026-12-01",
      }).success,
    ).toBe(false);
  });
});
