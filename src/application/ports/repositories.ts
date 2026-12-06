import type {
  Activity,
  ActivityStep,
  ActivityType,
  CalendarSystem,
  CompletionState,
  DomainRelationKind,
  Goal,
  GoalStatus,
  HabitCheckin,
  HabitMeasurement,
  LifeArea,
  Milestone,
  MilestoneCompletionMode,
  MilestoneStatus,
  MonthDayOverflowPolicy,
  NormalizedRelationLink,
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
import type { ProgressGraphSnapshot } from "../../domain/policies";
import type { ChangeLogRepository } from "./unit-of-work";

export interface FindByIdOptions {
  readonly includeDeleted?: boolean;
}

export interface ListOptions {
  readonly includeArchived?: boolean;
  readonly includeDeleted?: boolean;
  readonly limit?: number;
  readonly cursor?: string;
  readonly cursorId?: string;
}

export interface RevisionMutationParams {
  readonly updatedAt: Date;
  readonly serverRevision: number;
  readonly baseServerRevision?: number;
}

export interface ArchiveMutationParams extends RevisionMutationParams {
  readonly archivedAt: Date;
}

export interface SoftDeleteMutationParams extends RevisionMutationParams {
  readonly deletedAt: Date;
}

// LifeArea
export interface LifeAreaUpdatePatch extends RevisionMutationParams {
  readonly name?: string;
  readonly description?: string | null;
  readonly color?: string | null;
  readonly icon?: string | null;
  readonly sortKey?: string;
  readonly clientModifiedAt?: Date | null;
}

export interface LifeAreaRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<LifeArea | null>;
  findActiveByNameLower(
    userId: string,
    nameLower: string,
  ): Promise<LifeArea | null>;
  list(userId: string, query?: ListOptions): Promise<readonly LifeArea[]>;
  create(entity: LifeArea): Promise<LifeArea>;
  update(
    userId: string,
    id: string,
    patch: LifeAreaUpdatePatch,
  ): Promise<LifeArea>;
  archive(
    userId: string,
    id: string,
    params: ArchiveMutationParams,
  ): Promise<LifeArea>;
  unarchive(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<LifeArea>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<LifeArea>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<LifeArea>;
}

// Tag (note: tags table has no archived_at column)
export interface TagUpdatePatch extends RevisionMutationParams {
  readonly name?: string;
  readonly color?: string | null;
  readonly clientModifiedAt?: Date | null;
}

export interface TagRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<Tag | null>;
  findActiveByNameLower(userId: string, nameLower: string): Promise<Tag | null>;
  list(userId: string, query?: ListOptions): Promise<readonly Tag[]>;
  create(entity: Tag): Promise<Tag>;
  update(userId: string, id: string, patch: TagUpdatePatch): Promise<Tag>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<Tag>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Tag>;
}

// Vision
export interface VisionUpdatePatch extends RevisionMutationParams {
  readonly title?: string;
  readonly description?: string | null;
  readonly imageAttachmentId?: string | null;
  readonly externalUrl?: string | null;
  readonly sortKey?: string;
  readonly clientModifiedAt?: Date | null;
}

export interface VisionRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<Vision | null>;
  list(userId: string, query?: ListOptions): Promise<readonly Vision[]>;
  create(entity: Vision): Promise<Vision>;
  update(userId: string, id: string, patch: VisionUpdatePatch): Promise<Vision>;
  archive(
    userId: string,
    id: string,
    params: ArchiveMutationParams,
  ): Promise<Vision>;
  unarchive(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Vision>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<Vision>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Vision>;
}

// Goal
export interface GoalListQuery extends ListOptions {
  readonly status?: GoalStatus;
}

export interface GoalUpdatePatch extends RevisionMutationParams {
  readonly title?: string;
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
}

export interface GoalRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<Goal | null>;
  list(userId: string, query?: GoalListQuery): Promise<readonly Goal[]>;
  create(entity: Goal): Promise<Goal>;
  update(userId: string, id: string, patch: GoalUpdatePatch): Promise<Goal>;
  archive(
    userId: string,
    id: string,
    params: ArchiveMutationParams,
  ): Promise<Goal>;
  unarchive(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Goal>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<Goal>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Goal>;
}

// Roadmap
export interface RoadmapListQuery extends ListOptions {
  readonly goalId?: string;
  readonly status?: RoadmapStatus;
}

export interface RoadmapUpdatePatch extends RevisionMutationParams {
  readonly goalId?: string;
  readonly title?: string;
  readonly description?: string | null;
  readonly sortKey?: string;
  readonly weight?: number | null;
  readonly progressMode?: ProgressMode;
  readonly manualProgress?: number | null;
  readonly status?: RoadmapStatus;
  readonly startAt?: Date | null;
  readonly targetAt?: Date | null;
  readonly clientModifiedAt?: Date | null;
}

export interface RoadmapRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<Roadmap | null>;
  list(userId: string, query?: RoadmapListQuery): Promise<readonly Roadmap[]>;
  create(entity: Roadmap): Promise<Roadmap>;
  update(
    userId: string,
    id: string,
    patch: RoadmapUpdatePatch,
  ): Promise<Roadmap>;
  archive(
    userId: string,
    id: string,
    params: ArchiveMutationParams,
  ): Promise<Roadmap>;
  unarchive(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Roadmap>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<Roadmap>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Roadmap>;
}

// Milestone
export interface MilestoneListQuery extends ListOptions {
  readonly roadmapId?: string;
  readonly status?: MilestoneStatus;
}

export interface MilestoneUpdatePatch extends RevisionMutationParams {
  readonly roadmapId?: string;
  readonly title?: string;
  readonly description?: string | null;
  readonly sortKey?: string;
  readonly weight?: number | null;
  readonly completionMode?: MilestoneCompletionMode;
  readonly manualProgress?: number | null;
  readonly manualWeight?: number | null;
  readonly status?: MilestoneStatus;
  readonly targetAt?: Date | null;
  readonly clientModifiedAt?: Date | null;
}

export interface MilestoneRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<Milestone | null>;
  list(
    userId: string,
    query?: MilestoneListQuery,
  ): Promise<readonly Milestone[]>;
  create(entity: Milestone): Promise<Milestone>;
  update(
    userId: string,
    id: string,
    patch: MilestoneUpdatePatch,
  ): Promise<Milestone>;
  archive(
    userId: string,
    id: string,
    params: ArchiveMutationParams,
  ): Promise<Milestone>;
  unarchive(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Milestone>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<Milestone>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Milestone>;
}

// Project
export interface ProjectListQuery extends ListOptions {
  readonly status?: ProjectStatus;
}

export interface ProjectUpdatePatch extends RevisionMutationParams {
  readonly title?: string;
  readonly description?: string | null;
  readonly startAt?: Date | null;
  readonly targetAt?: Date | null;
  readonly progressMode?: ProgressMode;
  readonly manualProgress?: number | null;
  readonly status?: ProjectStatus;
  readonly sortKey?: string;
  readonly clientModifiedAt?: Date | null;
}

export interface ProjectRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<Project | null>;
  list(userId: string, query?: ProjectListQuery): Promise<readonly Project[]>;
  create(entity: Project): Promise<Project>;
  update(
    userId: string,
    id: string,
    patch: ProjectUpdatePatch,
  ): Promise<Project>;
  archive(
    userId: string,
    id: string,
    params: ArchiveMutationParams,
  ): Promise<Project>;
  unarchive(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Project>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<Project>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Project>;
}

// Activity
export interface ActivityListQuery extends ListOptions {
  readonly inactiveOnly?: boolean;
  readonly type?: ActivityType;
  readonly completionState?: CompletionState;
  readonly plannedForDate?: string;
  readonly isStarred?: boolean;
}

export interface ActivityUpdatePatch extends RevisionMutationParams {
  readonly title?: string;
  readonly description?: string | null;
  readonly scheduledAt?: Date | null;
  readonly dueAt?: Date | null;
  readonly plannedForDate?: string | null;
  readonly isAllDay?: boolean;
  readonly isStarred?: boolean;
  readonly priority?: number;
  readonly sortKey?: string;
  readonly estimatedDurationSeconds?: number | null;
  readonly completionState?: CompletionState;
  readonly completedAt?: Date | null;
  readonly isDetached?: boolean;
  readonly overriddenFields?: readonly string[];
  readonly generatedByRuleVersion?: number | null;
  readonly habitScheduleRule?: Record<string, unknown> | null;
  readonly habitTimezone?: string | null;
  readonly habitMeasurement?: HabitMeasurement | null;
  readonly habitTargetValue?: number | null;
  readonly habitTargetUnit?: string | null;
  readonly habitAdviceTime?: string | null;
  readonly clientModifiedAt?: Date | null;
}

export interface ActivitySoftDeleteParams extends SoftDeleteMutationParams {
  readonly isDetached?: boolean;
  readonly overriddenFields?: readonly string[];
}

export interface ActivityRestoreParams extends RevisionMutationParams {
  readonly isDetached?: boolean;
  readonly overriddenFields?: readonly string[];
}

export interface ActivityRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<Activity | null>;
  list(userId: string, query?: ActivityListQuery): Promise<readonly Activity[]>;
  listByRecurringGroup?(
    userId: string,
    recurringGroupId: string,
    options?: {
      readonly includeDeleted?: boolean;
      readonly includeArchived?: boolean;
    },
  ): Promise<readonly Activity[]>;
  listByRecurringGroupAndKeys?(
    userId: string,
    recurringGroupId: string,
    occurrenceKeys: readonly string[],
  ): Promise<readonly Activity[]>;
  findLastSortKey?(userId: string): Promise<string | null>;
  create(entity: Activity): Promise<Activity>;
  update(
    userId: string,
    id: string,
    patch: ActivityUpdatePatch,
  ): Promise<Activity>;
  archive(
    userId: string,
    id: string,
    params: ArchiveMutationParams,
  ): Promise<Activity>;
  unarchive(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Activity>;
  softDelete(
    userId: string,
    id: string,
    params: ActivitySoftDeleteParams,
  ): Promise<Activity>;
  restore(
    userId: string,
    id: string,
    params: ActivityRestoreParams,
  ): Promise<Activity>;
}

// RecurringActivityGroup & RecurrenceRuleVersion
export interface RecurringGroupListQuery extends ListOptions {
  readonly activityType?: "task" | "todo";
  readonly state?: RecurringGroupState;
}

export interface RecurringGroupUpdatePatch extends RevisionMutationParams {
  readonly title?: string | null;
  readonly recurrenceRule?: Record<string, unknown>;
  readonly ruleVersion?: number;
  readonly calendarSystem?: CalendarSystem;
  readonly monthDayOverflowPolicy?: MonthDayOverflowPolicy;
  readonly timezone?: string;
  readonly endsAt?: Date | null;
  readonly generationUntil?: Date | null;
  readonly state?: RecurringGroupState;
  readonly stoppedAt?: Date | null;
  readonly clientModifiedAt?: Date | null;
}

export interface RecurringGroupRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<RecurringActivityGroup | null>;
  lockById?(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<RecurringActivityGroup | null>;
  list(
    userId: string,
    query?: RecurringGroupListQuery,
  ): Promise<readonly RecurringActivityGroup[]>;
  create(entity: RecurringActivityGroup): Promise<RecurringActivityGroup>;
  update(
    userId: string,
    id: string,
    patch: RecurringGroupUpdatePatch,
  ): Promise<RecurringActivityGroup>;
  archive(
    userId: string,
    id: string,
    params: ArchiveMutationParams,
  ): Promise<RecurringActivityGroup>;
  unarchive(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<RecurringActivityGroup>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<RecurringActivityGroup>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<RecurringActivityGroup>;
}

export interface RecurrenceRuleVersionRepository {
  listByGroup(
    userId: string,
    recurringGroupId: string,
  ): Promise<readonly RecurrenceRuleVersion[]>;
  create(entity: RecurrenceRuleVersion): Promise<RecurrenceRuleVersion>;
}

// ActivityStep (no archived_at column)
export interface ActivityStepUpdatePatch extends RevisionMutationParams {
  readonly title?: string;
  readonly isCompleted?: boolean;
  readonly sortKey?: string;
  readonly clientModifiedAt?: Date | null;
}

export interface ActivityStepRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<ActivityStep | null>;
  listByActivity(
    userId: string,
    activityId: string,
    options?: FindByIdOptions,
  ): Promise<readonly ActivityStep[]>;
  create(entity: ActivityStep): Promise<ActivityStep>;
  update(
    userId: string,
    id: string,
    patch: ActivityStepUpdatePatch,
  ): Promise<ActivityStep>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<ActivityStep>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<ActivityStep>;
}

// HabitCheckin (no archived_at column)
export interface HabitCheckinListQuery extends FindByIdOptions {
  readonly fromDate?: string;
  readonly toDate?: string;
}

export interface HabitCheckinUpdatePatch extends RevisionMutationParams {
  readonly isCompleted?: boolean;
  readonly recordedValue?: number | null;
  readonly note?: string | null;
  readonly recordedAt?: Date;
  readonly clientRecordedAt?: Date | null;
}

export interface HabitCheckinRepository {
  findActiveByActivityAndDate(
    userId: string,
    activityId: string,
    occurrenceDate: string,
  ): Promise<HabitCheckin | null>;
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<HabitCheckin | null>;
  listByActivity(
    userId: string,
    activityId: string,
    query?: HabitCheckinListQuery,
  ): Promise<readonly HabitCheckin[]>;
  listActiveForActivities(
    userId: string,
    activityIds: readonly string[],
    query?: Pick<HabitCheckinListQuery, "fromDate" | "toDate">,
  ): Promise<readonly HabitCheckin[]>;
  create(entity: HabitCheckin): Promise<HabitCheckin>;
  update(
    userId: string,
    id: string,
    patch: HabitCheckinUpdatePatch,
  ): Promise<HabitCheckin>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<HabitCheckin>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<HabitCheckin>;
}

// Note
export interface NoteListQuery extends ListOptions {
  readonly noteKind?: NoteKind;
  readonly isPinned?: boolean;
}

export interface NoteUpdatePatch extends RevisionMutationParams {
  readonly title?: string | null;
  readonly content?: string;
  readonly noteKind?: NoteKind;
  readonly isPinned?: boolean;
  readonly color?: string | null;
  readonly sortKey?: string;
  readonly convertedActivityId?: string | null;
  readonly clientModifiedAt?: Date | null;
}

export interface NoteRepository {
  findById(
    userId: string,
    id: string,
    options?: FindByIdOptions,
  ): Promise<Note | null>;
  list(userId: string, query?: NoteListQuery): Promise<readonly Note[]>;
  create(entity: Note): Promise<Note>;
  update(userId: string, id: string, patch: NoteUpdatePatch): Promise<Note>;
  archive(
    userId: string,
    id: string,
    params: ArchiveMutationParams,
  ): Promise<Note>;
  unarchive(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Note>;
  softDelete(
    userId: string,
    id: string,
    params: SoftDeleteMutationParams,
  ): Promise<Note>;
  restore(
    userId: string,
    id: string,
    params: RevisionMutationParams,
  ): Promise<Note>;
}

// Relations (14 M:N junction tables)
export interface LinkRelationParams {
  readonly userId: string;
  readonly relationKind: DomainRelationKind;
  readonly sourceId: string;
  readonly targetId: string;
  readonly weight: number | null;
  readonly now: Date;
}

export interface UnlinkRelationParams {
  readonly userId: string;
  readonly relationKind: DomainRelationKind;
  readonly sourceId: string;
  readonly targetId: string;
  readonly now: Date;
}

export interface RelationRepository {
  findLink(
    userId: string,
    relationKind: DomainRelationKind,
    sourceId: string,
    targetId: string,
    options?: FindByIdOptions,
  ): Promise<NormalizedRelationLink | null>;
  listForSource(
    userId: string,
    relationKind: DomainRelationKind,
    sourceId: string | readonly string[],
    options?: FindByIdOptions,
  ): Promise<readonly NormalizedRelationLink[]>;
  listForTarget(
    userId: string,
    relationKind: DomainRelationKind,
    targetId: string | readonly string[],
    options?: FindByIdOptions,
  ): Promise<readonly NormalizedRelationLink[]>;
  link(params: LinkRelationParams): Promise<NormalizedRelationLink>;
  unlink(params: UnlinkRelationParams): Promise<NormalizedRelationLink>;
}

// Progress snapshot loader
export interface ProgressReaderRepository {
  loadSnapshot(userId: string, now?: Date): Promise<ProgressGraphSnapshot>;
}

export interface RepositoryRegistry {
  readonly knowledge?: import("./knowledge").KnowledgeReader;
  readonly habitTargets?: import("./habit-targets").HabitTargetRepository;
  readonly timeEntries?: import("./time-entries").TimeEntryRepository;
  readonly planner?: import("./planner").PlannerRepository;
  readonly lifeAreas: LifeAreaRepository;
  readonly tags: TagRepository;
  readonly visions: VisionRepository;
  readonly goals: GoalRepository;
  readonly roadmaps: RoadmapRepository;
  readonly milestones: MilestoneRepository;
  readonly projects: ProjectRepository;
  readonly activities: ActivityRepository;
  readonly activitySteps: ActivityStepRepository;
  // Optional during Wave 1 until Wave 2 DrizzleUnitOfWork wires these repositories.
  readonly habitCheckins?: HabitCheckinRepository;
  readonly recurringGroups?: RecurringGroupRepository;
  readonly recurrenceRuleVersions?: RecurrenceRuleVersionRepository;
  readonly notes: NoteRepository;
  readonly relations: RelationRepository;
  readonly progressReader: ProgressReaderRepository;
  readonly changeLog: ChangeLogRepository;
}
