import type {
  ChangeLogEntry,
  ChangeLogOperationKind,
} from "../../application/ports";
import type {
  Activity,
  ActivityStep,
  ActivityType,
  CalendarSystem,
  CompletionState,
  Goal,
  GoalStatus,
  HabitCheckin,
  HabitMeasurement,
  LifeArea,
  Milestone,
  MilestoneCompletionMode,
  MilestoneStatus,
  MonthDayOverflowPolicy,
  Note,
  NoteKind,
  ProgressMode,
  Project,
  ProjectStatus,
  RecurrenceRuleVersion,
  RecurringActivityGroup,
  RecurringGroupState,
  Roadmap,
  RoadmapStatus,
  Tag,
  Vision,
} from "../../domain/entities";
import {
  activities,
  activitySteps,
  changeLog,
  goals,
  habitCheckins,
  lifeAreas,
  milestones,
  notes,
  projects,
  recurrenceRuleVersions,
  recurringActivityGroups,
  roadmaps,
  tags,
  visions,
} from "../db/schema";

export type LifeAreaRow = typeof lifeAreas.$inferSelect;
export type TagRow = typeof tags.$inferSelect;
export type VisionRow = typeof visions.$inferSelect;
export type GoalRow = typeof goals.$inferSelect;
export type RoadmapRow = typeof roadmaps.$inferSelect;
export type MilestoneRow = typeof milestones.$inferSelect;
export type ProjectRow = typeof projects.$inferSelect;
export type ActivityRow = typeof activities.$inferSelect;
export type ActivityStepRow = typeof activitySteps.$inferSelect;
export type HabitCheckinRow = typeof habitCheckins.$inferSelect;
export type RecurringActivityGroupRow = typeof recurringActivityGroups.$inferSelect;
export type RecurrenceRuleVersionRow = typeof recurrenceRuleVersions.$inferSelect;
export type NoteRow = typeof notes.$inferSelect;
export type ChangeLogRow = typeof changeLog.$inferSelect;

export function toNullableNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

export function toNullableNumericString(value: number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return String(value);
}

export function mapLifeAreaRow(row: LifeAreaRow): LifeArea {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    sortKey: row.sortKey,
    color: row.color,
    icon: row.icon,
    archivedAt: row.archivedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapTagRow(row: TagRow): Tag {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    color: row.color,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapVisionRow(row: VisionRow): Vision {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    description: row.description,
    imageAttachmentId: row.imageAttachmentId,
    externalUrl: row.externalUrl,
    sortKey: row.sortKey,
    archivedAt: row.archivedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapGoalRow(row: GoalRow): Goal {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    description: row.description,
    why: row.why,
    imageAttachmentId: row.imageAttachmentId,
    startAt: row.startAt,
    targetAt: row.targetAt,
    progressMode: row.progressMode as ProgressMode,
    manualProgress: toNullableNumber(row.manualProgress),
    status: row.status as GoalStatus,
    sortKey: row.sortKey,
    archivedAt: row.archivedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapRoadmapRow(row: RoadmapRow): Roadmap {
  return {
    id: row.id,
    userId: row.userId,
    goalId: row.goalId,
    title: row.title,
    description: row.description,
    sortKey: row.sortKey,
    weight: toNullableNumber(row.weight),
    progressMode: row.progressMode as ProgressMode,
    manualProgress: toNullableNumber(row.manualProgress),
    status: row.status as RoadmapStatus,
    startAt: row.startAt,
    targetAt: row.targetAt,
    archivedAt: row.archivedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapMilestoneRow(row: MilestoneRow): Milestone {
  return {
    id: row.id,
    userId: row.userId,
    roadmapId: row.roadmapId,
    title: row.title,
    description: row.description,
    sortKey: row.sortKey,
    weight: toNullableNumber(row.weight),
    completionMode: row.completionMode as MilestoneCompletionMode,
    manualProgress: toNullableNumber(row.manualProgress),
    manualWeight: toNullableNumber(row.manualWeight),
    status: row.status as MilestoneStatus,
    targetAt: row.targetAt,
    archivedAt: row.archivedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapProjectRow(row: ProjectRow): Project {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    description: row.description,
    startAt: row.startAt,
    targetAt: row.targetAt,
    progressMode: row.progressMode as ProgressMode,
    manualProgress: toNullableNumber(row.manualProgress),
    status: row.status as ProjectStatus,
    sortKey: row.sortKey,
    archivedAt: row.archivedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapActivityRow(row: ActivityRow): Activity {
  return {
    id: row.id,
    userId: row.userId,
    recurringGroupId: row.recurringGroupId,
    occurrenceKey: row.occurrenceKey,
    generatedByRuleVersion: row.generatedByRuleVersion,
    isDetached: row.isDetached,
    overriddenFields: row.overriddenFields,
    type: row.type as ActivityType,
    title: row.title,
    description: row.description,
    scheduledAt: row.scheduledAt,
    dueAt: row.dueAt,
    plannedForDate: row.plannedForDate,
    isAllDay: row.isAllDay,
    isStarred: row.isStarred,
    priority: row.priority,
    sortKey: row.sortKey,
    estimatedDurationSeconds: row.estimatedDurationSeconds,
    completionState: row.completionState as CompletionState,
    completedAt: row.completedAt,
    habitScheduleRule: row.habitScheduleRule,
    habitTimezone: row.habitTimezone,
    habitMeasurement: (row.habitMeasurement as HabitMeasurement | null) ?? null,
    habitTargetValue: toNullableNumber(row.habitTargetValue),
    habitTargetUnit: row.habitTargetUnit,
    habitAdviceTime: row.habitAdviceTime,
    archivedAt: row.archivedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapActivityStepRow(row: ActivityStepRow): ActivityStep {
  return {
    id: row.id,
    userId: row.userId,
    activityId: row.activityId,
    title: row.title,
    isCompleted: row.isCompleted,
    sortKey: row.sortKey,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapHabitCheckinRow(row: HabitCheckinRow): HabitCheckin {
  return {
    id: row.id,
    userId: row.userId,
    activityId: row.activityId,
    occurrenceDate: row.occurrenceDate,
    isCompleted: row.isCompleted,
    recordedValue: toNullableNumber(row.recordedValue),
    note: row.note,
    recordedAt: row.recordedAt,
    clientRecordedAt: row.clientRecordedAt,
    deletedAt: row.deletedAt,
    updatedAt: row.updatedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapRecurringActivityGroupRow(
  row: RecurringActivityGroupRow,
): RecurringActivityGroup {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    activityType: row.activityType as "task" | "todo",
    recurrenceRule: row.recurrenceRule,
    ruleVersion: Number(row.ruleVersion),
    calendarSystem: row.calendarSystem as CalendarSystem,
    monthDayOverflowPolicy: row.monthDayOverflowPolicy as MonthDayOverflowPolicy,
    timezone: row.timezone,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    generationUntil: row.generationUntil,
    state: row.state as RecurringGroupState,
    stoppedAt: row.stoppedAt,
    archivedAt: row.archivedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapRecurrenceRuleVersionRow(
  row: RecurrenceRuleVersionRow,
): RecurrenceRuleVersion {
  return {
    id: row.id,
    userId: row.userId,
    recurringGroupId: row.recurringGroupId,
    ruleVersion: Number(row.ruleVersion),
    effectiveFrom: row.effectiveFrom,
    ruleJson: row.ruleJson,
    createdAt: row.createdAt,
  };
}

export function mapNoteRow(row: NoteRow): Note {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    content: row.content,
    noteKind: row.noteKind as NoteKind,
    isPinned: row.isPinned,
    color: row.color,
    sortKey: row.sortKey,
    convertedActivityId: row.convertedActivityId,
    archivedAt: row.archivedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    clientModifiedAt: row.clientModifiedAt,
    serverRevision: Number(row.serverRevision),
  };
}

export function mapChangeLogRow(row: ChangeLogRow): ChangeLogEntry {
  return {
    seq: Number(row.seq),
    userId: row.userId,
    entityType: row.entityType,
    entityId: row.entityId,
    relatedEntityId: row.relatedEntityId,
    operationKind: row.operationKind as ChangeLogOperationKind,
    entityRevision: Number(row.entityRevision),
    payload: row.payload,
    operationId: row.operationId,
    createdAt: row.createdAt,
  };
}
