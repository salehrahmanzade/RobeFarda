import type {
  Activity,
  ActivityStep,
  DomainRelationKind,
  Goal,
  HabitCheckin,
  LifeArea,
  Milestone,
  NormalizedRelationLink,
  Note,
  Project,
  RecurrenceRuleVersion,
  RecurringActivityGroup,
  Roadmap,
  Tag,
  Vision,
} from "../../domain/entities";
import { ConflictError, NotFoundError } from "../../domain/errors";
import type { ProgressGraphSnapshot } from "../../domain/policies";
import type {
  ActivityListQuery,
  ActivityRepository,
  ActivityStepRepository,
  ActivityStepUpdatePatch,
  ActivityUpdatePatch,
  ArchiveMutationParams,
  ChangeLogEntry,
  ChangeLogRecordInput,
  ChangeLogRepository,
  FindByIdOptions,
  GoalListQuery,
  GoalRepository,
  GoalUpdatePatch,
  HabitCheckinListQuery,
  HabitCheckinRepository,
  HabitCheckinUpdatePatch,
  LifeAreaRepository,
  LifeAreaUpdatePatch,
  LinkRelationParams,
  ListOptions,
  MilestoneListQuery,
  MilestoneRepository,
  MilestoneUpdatePatch,
  NoteListQuery,
  NoteRepository,
  NoteUpdatePatch,
  ProgressReaderRepository,
  ProjectListQuery,
  ProjectRepository,
  ProjectUpdatePatch,
  RecurrenceRuleVersionRepository,
  RecurringGroupListQuery,
  RecurringGroupRepository,
  RecurringGroupUpdatePatch,
  RelationRepository,
  RepositoryRegistry,
  RevisionMutationParams,
  RoadmapListQuery,
  RoadmapRepository,
  RoadmapUpdatePatch,
  SoftDeleteMutationParams,
  TagRepository,
  TagUpdatePatch,
  UnitOfWork,
  UnlinkRelationParams,
  VisionRepository,
  VisionUpdatePatch,
} from "../ports";

interface InMemoryStore {
  lifeAreas: Map<string, LifeArea>;
  tags: Map<string, Tag>;
  visions: Map<string, Vision>;
  goals: Map<string, Goal>;
  roadmaps: Map<string, Roadmap>;
  milestones: Map<string, Milestone>;
  projects: Map<string, Project>;
  activities: Map<string, Activity>;
  activitySteps: Map<string, ActivityStep>;
  habitCheckins: Map<string, HabitCheckin>;
  recurringGroups: Map<string, RecurringActivityGroup>;
  recurrenceRuleVersions: Map<string, RecurrenceRuleVersion>;
  notes: Map<string, Note>;
  relations: Map<string, NormalizedRelationLink>;
  changeLog: ChangeLogEntry[];
  nextSeq: number;
}

function cloneStore(store: InMemoryStore): InMemoryStore {
  return {
    lifeAreas: new Map(store.lifeAreas),
    tags: new Map(store.tags),
    visions: new Map(store.visions),
    goals: new Map(store.goals),
    roadmaps: new Map(store.roadmaps),
    milestones: new Map(store.milestones),
    projects: new Map(store.projects),
    activities: new Map(store.activities),
    activitySteps: new Map(store.activitySteps),
    habitCheckins: new Map(store.habitCheckins),
    recurringGroups: new Map(store.recurringGroups),
    recurrenceRuleVersions: new Map(store.recurrenceRuleVersions),
    notes: new Map(store.notes),
    relations: new Map(store.relations),
    changeLog: [...store.changeLog],
    nextSeq: store.nextSeq,
  };
}

function filterLifecycle<
  T extends {
    readonly userId: string;
    readonly deletedAt: Date | null;
    readonly archivedAt?: Date | null;
  },
>(items: Iterable<T>, userId: string, query?: ListOptions): T[] {
  const includeArchived = query?.includeArchived ?? false;
  const includeDeleted = query?.includeDeleted ?? false;
  const result: T[] = [];
  for (const item of items) {
    if (item.userId !== userId) continue;
    if (!includeDeleted && item.deletedAt !== null) continue;
    if (!includeArchived && (item.archivedAt ?? null) !== null) continue;
    result.push(item);
  }
  return result;
}

function checkRevision<T extends { readonly serverRevision: number }>(
  existing: T,
  baseServerRevision: number | undefined,
  entityType: string,
  id: string,
): void {
  if (
    baseServerRevision !== undefined &&
    existing.serverRevision !== baseServerRevision
  ) {
    throw ConflictError.revisionConflict("Entity revision conflict in store", {
      entityType,
      id,
      expectedRevision: baseServerRevision,
      actualRevision: existing.serverRevision,
    });
  }
}

function makeRelationKey(
  userId: string,
  relationKind: DomainRelationKind,
  sourceId: string,
  targetId: string,
): string {
  return `${userId}:${relationKind}:${sourceId}:${targetId}`;
}

export class InMemoryUnitOfWork implements UnitOfWork {
  private store: InMemoryStore = {
    lifeAreas: new Map(),
    tags: new Map(),
    visions: new Map(),
    goals: new Map(),
    roadmaps: new Map(),
    milestones: new Map(),
    projects: new Map(),
    activities: new Map(),
    activitySteps: new Map(),
    habitCheckins: new Map(),
    recurringGroups: new Map(),
    recurrenceRuleVersions: new Map(),
    notes: new Map(),
    relations: new Map(),
    changeLog: [],
    nextSeq: 1,
  };

  async execute<T>(fn: (repos: RepositoryRegistry) => Promise<T>): Promise<T> {
    const working = cloneStore(this.store);
    const repos = this.createRegistry(working);
    const result = await fn(repos);
    this.store = working;
    return result;
  }

  getAllChangeLog(): readonly ChangeLogEntry[] {
    return [...this.store.changeLog];
  }

  private createRegistry(store: InMemoryStore): RepositoryRegistry {
    const lifeAreas: LifeAreaRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.lifeAreas.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async findActiveByNameLower(userId, nameLower) {
        for (const item of store.lifeAreas.values()) {
          if (
            item.userId === userId &&
            item.deletedAt === null &&
            item.name.toLowerCase() === nameLower
          ) {
            return item;
          }
        }
        return null;
      },
      async list(userId, query?: ListOptions) {
        return filterLifecycle(store.lifeAreas.values(), userId, query).sort(
          (a, b) => a.sortKey.localeCompare(b.sortKey),
        );
      },
      async create(entity) {
        store.lifeAreas.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: LifeAreaUpdatePatch) {
        const existing = store.lifeAreas.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("life_area", id);
        }
        checkRevision(existing, patch.baseServerRevision, "life_area", id);
        const updated: LifeArea = {
          ...existing,
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
          ...(patch.color !== undefined ? { color: patch.color } : {}),
          ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
          ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.lifeAreas.set(id, updated);
        return updated;
      },
      async archive(userId, id, params: ArchiveMutationParams) {
        const existing = store.lifeAreas.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("life_area", id);
        }
        checkRevision(existing, params.baseServerRevision, "life_area", id);
        const updated: LifeArea = {
          ...existing,
          archivedAt: params.archivedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.lifeAreas.set(id, updated);
        return updated;
      },
      async unarchive(userId, id, params: RevisionMutationParams) {
        const existing = store.lifeAreas.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("life_area", id);
        }
        checkRevision(existing, params.baseServerRevision, "life_area", id);
        const updated: LifeArea = {
          ...existing,
          archivedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.lifeAreas.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params: SoftDeleteMutationParams) {
        const existing = store.lifeAreas.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("life_area", id);
        }
        checkRevision(existing, params.baseServerRevision, "life_area", id);
        const updated: LifeArea = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.lifeAreas.set(id, updated);
        return updated;
      },
      async restore(userId, id, params: RevisionMutationParams) {
        const existing = store.lifeAreas.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("life_area", id);
        }
        checkRevision(existing, params.baseServerRevision, "life_area", id);
        const updated: LifeArea = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.lifeAreas.set(id, updated);
        return updated;
      },
    };

    const tags: TagRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.tags.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async findActiveByNameLower(userId, nameLower) {
        for (const item of store.tags.values()) {
          if (
            item.userId === userId &&
            item.deletedAt === null &&
            item.name.toLowerCase() === nameLower
          ) {
            return item;
          }
        }
        return null;
      },
      async list(userId, query?: ListOptions) {
        return filterLifecycle(store.tags.values(), userId, query).sort((a, b) =>
          a.name.localeCompare(b.name),
        );
      },
      async create(entity) {
        store.tags.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: TagUpdatePatch) {
        const existing = store.tags.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("tag", id);
        }
        checkRevision(existing, patch.baseServerRevision, "tag", id);
        const updated: Tag = {
          ...existing,
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.color !== undefined ? { color: patch.color } : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.tags.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params: SoftDeleteMutationParams) {
        const existing = store.tags.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("tag", id);
        }
        checkRevision(existing, params.baseServerRevision, "tag", id);
        const updated: Tag = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.tags.set(id, updated);
        return updated;
      },
      async restore(userId, id, params: RevisionMutationParams) {
        const existing = store.tags.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("tag", id);
        }
        checkRevision(existing, params.baseServerRevision, "tag", id);
        const updated: Tag = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.tags.set(id, updated);
        return updated;
      },
    };

    const visions: VisionRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.visions.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async list(userId, query?: ListOptions) {
        return filterLifecycle(store.visions.values(), userId, query).sort(
          (a, b) => a.sortKey.localeCompare(b.sortKey),
        );
      },
      async create(entity) {
        store.visions.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: VisionUpdatePatch) {
        const existing = store.visions.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("vision", id);
        }
        checkRevision(existing, patch.baseServerRevision, "vision", id);
        const updated: Vision = {
          ...existing,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
          ...(patch.imageAttachmentId !== undefined
            ? { imageAttachmentId: patch.imageAttachmentId }
            : {}),
          ...(patch.externalUrl !== undefined
            ? { externalUrl: patch.externalUrl }
            : {}),
          ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.visions.set(id, updated);
        return updated;
      },
      async archive(userId, id, params) {
        const existing = store.visions.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("vision", id);
        }
        checkRevision(existing, params.baseServerRevision, "vision", id);
        const updated: Vision = {
          ...existing,
          archivedAt: params.archivedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.visions.set(id, updated);
        return updated;
      },
      async unarchive(userId, id, params) {
        const existing = store.visions.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("vision", id);
        }
        checkRevision(existing, params.baseServerRevision, "vision", id);
        const updated: Vision = {
          ...existing,
          archivedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.visions.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params) {
        const existing = store.visions.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("vision", id);
        }
        checkRevision(existing, params.baseServerRevision, "vision", id);
        const updated: Vision = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.visions.set(id, updated);
        return updated;
      },
      async restore(userId, id, params) {
        const existing = store.visions.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("vision", id);
        }
        checkRevision(existing, params.baseServerRevision, "vision", id);
        const updated: Vision = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.visions.set(id, updated);
        return updated;
      },
    };

    const goals: GoalRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.goals.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async list(userId, query?: GoalListQuery) {
        return filterLifecycle(store.goals.values(), userId, query)
          .filter((g) => (query?.status ? g.status === query.status : true))
          .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      },
      async create(entity) {
        store.goals.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: GoalUpdatePatch) {
        const existing = store.goals.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("goal", id);
        }
        checkRevision(existing, patch.baseServerRevision, "goal", id);
        const updated: Goal = {
          ...existing,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
          ...(patch.why !== undefined ? { why: patch.why } : {}),
          ...(patch.imageAttachmentId !== undefined
            ? { imageAttachmentId: patch.imageAttachmentId }
            : {}),
          ...(patch.startAt !== undefined ? { startAt: patch.startAt } : {}),
          ...(patch.targetAt !== undefined
            ? { targetAt: patch.targetAt }
            : {}),
          ...(patch.progressMode !== undefined
            ? { progressMode: patch.progressMode }
            : {}),
          ...(patch.manualProgress !== undefined
            ? { manualProgress: patch.manualProgress }
            : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.goals.set(id, updated);
        return updated;
      },
      async archive(userId, id, params) {
        const existing = store.goals.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("goal", id);
        }
        checkRevision(existing, params.baseServerRevision, "goal", id);
        const updated: Goal = {
          ...existing,
          archivedAt: params.archivedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.goals.set(id, updated);
        return updated;
      },
      async unarchive(userId, id, params) {
        const existing = store.goals.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("goal", id);
        }
        checkRevision(existing, params.baseServerRevision, "goal", id);
        const updated: Goal = {
          ...existing,
          archivedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.goals.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params) {
        const existing = store.goals.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("goal", id);
        }
        checkRevision(existing, params.baseServerRevision, "goal", id);
        const updated: Goal = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.goals.set(id, updated);
        return updated;
      },
      async restore(userId, id, params) {
        const existing = store.goals.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("goal", id);
        }
        checkRevision(existing, params.baseServerRevision, "goal", id);
        const updated: Goal = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.goals.set(id, updated);
        return updated;
      },
    };

    const roadmaps: RoadmapRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.roadmaps.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async list(userId, query?: RoadmapListQuery) {
        return filterLifecycle(store.roadmaps.values(), userId, query)
          .filter((r) => (query?.goalId ? r.goalId === query.goalId : true))
          .filter((r) => (query?.status ? r.status === query.status : true))
          .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      },
      async create(entity) {
        store.roadmaps.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: RoadmapUpdatePatch) {
        const existing = store.roadmaps.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("roadmap", id);
        }
        checkRevision(existing, patch.baseServerRevision, "roadmap", id);
        const updated: Roadmap = {
          ...existing,
          ...(patch.goalId !== undefined ? { goalId: patch.goalId } : {}),
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
          ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
          ...(patch.weight !== undefined ? { weight: patch.weight } : {}),
          ...(patch.progressMode !== undefined
            ? { progressMode: patch.progressMode }
            : {}),
          ...(patch.manualProgress !== undefined
            ? { manualProgress: patch.manualProgress }
            : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.startAt !== undefined ? { startAt: patch.startAt } : {}),
          ...(patch.targetAt !== undefined
            ? { targetAt: patch.targetAt }
            : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.roadmaps.set(id, updated);
        return updated;
      },
      async archive(userId, id, params) {
        const existing = store.roadmaps.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("roadmap", id);
        }
        checkRevision(existing, params.baseServerRevision, "roadmap", id);
        const updated: Roadmap = {
          ...existing,
          archivedAt: params.archivedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.roadmaps.set(id, updated);
        return updated;
      },
      async unarchive(userId, id, params) {
        const existing = store.roadmaps.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("roadmap", id);
        }
        checkRevision(existing, params.baseServerRevision, "roadmap", id);
        const updated: Roadmap = {
          ...existing,
          archivedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.roadmaps.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params) {
        const existing = store.roadmaps.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("roadmap", id);
        }
        checkRevision(existing, params.baseServerRevision, "roadmap", id);
        const updated: Roadmap = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.roadmaps.set(id, updated);
        return updated;
      },
      async restore(userId, id, params) {
        const existing = store.roadmaps.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("roadmap", id);
        }
        checkRevision(existing, params.baseServerRevision, "roadmap", id);
        const updated: Roadmap = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.roadmaps.set(id, updated);
        return updated;
      },
    };

    const milestones: MilestoneRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.milestones.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async list(userId, query?: MilestoneListQuery) {
        return filterLifecycle(store.milestones.values(), userId, query)
          .filter((m) =>
            query?.roadmapId ? m.roadmapId === query.roadmapId : true,
          )
          .filter((m) => (query?.status ? m.status === query.status : true))
          .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      },
      async create(entity) {
        store.milestones.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: MilestoneUpdatePatch) {
        const existing = store.milestones.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("milestone", id);
        }
        checkRevision(existing, patch.baseServerRevision, "milestone", id);
        const updated: Milestone = {
          ...existing,
          ...(patch.roadmapId !== undefined
            ? { roadmapId: patch.roadmapId }
            : {}),
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
          ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
          ...(patch.weight !== undefined ? { weight: patch.weight } : {}),
          ...(patch.completionMode !== undefined
            ? { completionMode: patch.completionMode }
            : {}),
          ...(patch.manualProgress !== undefined
            ? { manualProgress: patch.manualProgress }
            : {}),
          ...(patch.manualWeight !== undefined
            ? { manualWeight: patch.manualWeight }
            : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.targetAt !== undefined
            ? { targetAt: patch.targetAt }
            : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.milestones.set(id, updated);
        return updated;
      },
      async archive(userId, id, params) {
        const existing = store.milestones.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("milestone", id);
        }
        checkRevision(existing, params.baseServerRevision, "milestone", id);
        const updated: Milestone = {
          ...existing,
          archivedAt: params.archivedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.milestones.set(id, updated);
        return updated;
      },
      async unarchive(userId, id, params) {
        const existing = store.milestones.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("milestone", id);
        }
        checkRevision(existing, params.baseServerRevision, "milestone", id);
        const updated: Milestone = {
          ...existing,
          archivedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.milestones.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params) {
        const existing = store.milestones.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("milestone", id);
        }
        checkRevision(existing, params.baseServerRevision, "milestone", id);
        const updated: Milestone = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.milestones.set(id, updated);
        return updated;
      },
      async restore(userId, id, params) {
        const existing = store.milestones.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("milestone", id);
        }
        checkRevision(existing, params.baseServerRevision, "milestone", id);
        const updated: Milestone = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.milestones.set(id, updated);
        return updated;
      },
    };

    const projects: ProjectRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.projects.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async list(userId, query?: ProjectListQuery) {
        return filterLifecycle(store.projects.values(), userId, query)
          .filter((p) => (query?.status ? p.status === query.status : true))
          .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      },
      async create(entity) {
        store.projects.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: ProjectUpdatePatch) {
        const existing = store.projects.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("project", id);
        }
        checkRevision(existing, patch.baseServerRevision, "project", id);
        const updated: Project = {
          ...existing,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
          ...(patch.startAt !== undefined ? { startAt: patch.startAt } : {}),
          ...(patch.targetAt !== undefined
            ? { targetAt: patch.targetAt }
            : {}),
          ...(patch.progressMode !== undefined
            ? { progressMode: patch.progressMode }
            : {}),
          ...(patch.manualProgress !== undefined
            ? { manualProgress: patch.manualProgress }
            : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.projects.set(id, updated);
        return updated;
      },
      async archive(userId, id, params) {
        const existing = store.projects.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("project", id);
        }
        checkRevision(existing, params.baseServerRevision, "project", id);
        const updated: Project = {
          ...existing,
          archivedAt: params.archivedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.projects.set(id, updated);
        return updated;
      },
      async unarchive(userId, id, params) {
        const existing = store.projects.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("project", id);
        }
        checkRevision(existing, params.baseServerRevision, "project", id);
        const updated: Project = {
          ...existing,
          archivedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.projects.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params) {
        const existing = store.projects.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("project", id);
        }
        checkRevision(existing, params.baseServerRevision, "project", id);
        const updated: Project = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.projects.set(id, updated);
        return updated;
      },
      async restore(userId, id, params) {
        const existing = store.projects.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("project", id);
        }
        checkRevision(existing, params.baseServerRevision, "project", id);
        const updated: Project = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.projects.set(id, updated);
        return updated;
      },
    };

    const activities: ActivityRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.activities.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async list(userId, query?: ActivityListQuery) {
        return filterLifecycle(store.activities.values(), userId, query)
          .filter((a) => (query?.type ? a.type === query.type : true))
          .filter((a) =>
            query?.completionState
              ? a.completionState === query.completionState
              : true,
          )
          .filter((a) =>
            query?.plannedForDate !== undefined
              ? a.plannedForDate === query.plannedForDate
              : true,
          )
          .filter((a) =>
            query?.isStarred !== undefined
              ? a.isStarred === query.isStarred
              : true,
          )
          .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      },
      async listByRecurringGroup(userId, recurringGroupId, options) {
        return filterLifecycle(store.activities.values(), userId, {
          includeDeleted: options?.includeDeleted ?? false,
          includeArchived: options?.includeArchived ?? false,
        })
          .filter((a) => a.recurringGroupId === recurringGroupId)
          .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      },
      async listByRecurringGroupAndKeys(userId, recurringGroupId, occurrenceKeys) {
        if (occurrenceKeys.length === 0) return [];
        const keySet = new Set(occurrenceKeys);
        return filterLifecycle(store.activities.values(), userId, {
          includeDeleted: true,
          includeArchived: true,
        })
          .filter(
            (a) =>
              a.recurringGroupId === recurringGroupId &&
              a.occurrenceKey !== null &&
              keySet.has(a.occurrenceKey),
          )
          .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      },
      async findLastSortKey(userId) {
        let maxSortKey: string | null = null;
        for (const item of store.activities.values()) {
          if (item.userId !== userId || item.deletedAt !== null) continue;
          if (maxSortKey === null || item.sortKey > maxSortKey) {
            maxSortKey = item.sortKey;
          }
        }
        return maxSortKey;
      },
      async create(entity) {
        if (entity.recurringGroupId !== null && entity.occurrenceKey !== null) {
          for (const existing of store.activities.values()) {
            if (
              existing.recurringGroupId === entity.recurringGroupId &&
              existing.occurrenceKey === entity.occurrenceKey
            ) {
              throw new ConflictError(
                "An activity occurrence with this occurrenceKey already exists for the group",
                {
                  code: "DUPLICATE_OCCURRENCE",
                  details: {
                    recurringGroupId: entity.recurringGroupId,
                    occurrenceKey: entity.occurrenceKey,
                  },
                },
              );
            }
          }
        }
        store.activities.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: ActivityUpdatePatch) {
        const existing = store.activities.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("activity", id);
        }
        checkRevision(existing, patch.baseServerRevision, "activity", id);
        const updated: Activity = {
          ...existing,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
          ...(patch.scheduledAt !== undefined
            ? { scheduledAt: patch.scheduledAt }
            : {}),
          ...(patch.dueAt !== undefined ? { dueAt: patch.dueAt } : {}),
          ...(patch.plannedForDate !== undefined
            ? { plannedForDate: patch.plannedForDate }
            : {}),
          ...(patch.isAllDay !== undefined ? { isAllDay: patch.isAllDay } : {}),
          ...(patch.isStarred !== undefined
            ? { isStarred: patch.isStarred }
            : {}),
          ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
          ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
          ...(patch.estimatedDurationSeconds !== undefined
            ? { estimatedDurationSeconds: patch.estimatedDurationSeconds }
            : {}),
          ...(patch.completionState !== undefined
            ? { completionState: patch.completionState }
            : {}),
          ...(patch.completedAt !== undefined
            ? { completedAt: patch.completedAt }
            : {}),
          ...(patch.isDetached !== undefined
            ? { isDetached: patch.isDetached }
            : {}),
          ...(patch.overriddenFields !== undefined
            ? { overriddenFields: [...patch.overriddenFields] }
            : {}),
          ...(patch.generatedByRuleVersion !== undefined
            ? { generatedByRuleVersion: patch.generatedByRuleVersion }
            : {}),
          ...(patch.habitScheduleRule !== undefined
            ? { habitScheduleRule: patch.habitScheduleRule }
            : {}),
          ...(patch.habitTimezone !== undefined
            ? { habitTimezone: patch.habitTimezone }
            : {}),
          ...(patch.habitMeasurement !== undefined
            ? { habitMeasurement: patch.habitMeasurement }
            : {}),
          ...(patch.habitTargetValue !== undefined
            ? { habitTargetValue: patch.habitTargetValue }
            : {}),
          ...(patch.habitTargetUnit !== undefined
            ? { habitTargetUnit: patch.habitTargetUnit }
            : {}),
          ...(patch.habitAdviceTime !== undefined
            ? { habitAdviceTime: patch.habitAdviceTime }
            : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.activities.set(id, updated);
        return updated;
      },
      async archive(userId, id, params) {
        const existing = store.activities.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("activity", id);
        }
        checkRevision(existing, params.baseServerRevision, "activity", id);
        const updated: Activity = {
          ...existing,
          archivedAt: params.archivedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.activities.set(id, updated);
        return updated;
      },
      async unarchive(userId, id, params) {
        const existing = store.activities.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("activity", id);
        }
        checkRevision(existing, params.baseServerRevision, "activity", id);
        const updated: Activity = {
          ...existing,
          archivedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.activities.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params) {
        const existing = store.activities.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("activity", id);
        }
        checkRevision(existing, params.baseServerRevision, "activity", id);
        const updated: Activity = {
          ...existing,
          ...(params.isDetached !== undefined
            ? { isDetached: params.isDetached }
            : {}),
          ...(params.overriddenFields !== undefined
            ? { overriddenFields: [...params.overriddenFields] }
            : {}),
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.activities.set(id, updated);
        return updated;
      },
      async restore(userId, id, params) {
        const existing = store.activities.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("activity", id);
        }
        checkRevision(existing, params.baseServerRevision, "activity", id);
        const updated: Activity = {
          ...existing,
          ...(params.isDetached !== undefined
            ? { isDetached: params.isDetached }
            : {}),
          ...(params.overriddenFields !== undefined
            ? { overriddenFields: [...params.overriddenFields] }
            : {}),
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.activities.set(id, updated);
        return updated;
      },
    };

    const activitySteps: ActivityStepRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.activitySteps.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async listByActivity(userId, activityId, options?: FindByIdOptions) {
        return filterLifecycle(store.activitySteps.values(), userId, {
          includeDeleted: options?.includeDeleted ?? false,
        })
          .filter((s) => s.activityId === activityId)
          .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      },
      async create(entity) {
        store.activitySteps.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: ActivityStepUpdatePatch) {
        const existing = store.activitySteps.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("activity_step", id);
        }
        checkRevision(existing, patch.baseServerRevision, "activity_step", id);
        const updated: ActivityStep = {
          ...existing,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.isCompleted !== undefined
            ? { isCompleted: patch.isCompleted }
            : {}),
          ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.activitySteps.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params) {
        const existing = store.activitySteps.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("activity_step", id);
        }
        checkRevision(existing, params.baseServerRevision, "activity_step", id);
        const updated: ActivityStep = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.activitySteps.set(id, updated);
        return updated;
      },
      async restore(userId, id, params) {
        const existing = store.activitySteps.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("activity_step", id);
        }
        checkRevision(existing, params.baseServerRevision, "activity_step", id);
        const updated: ActivityStep = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.activitySteps.set(id, updated);
        return updated;
      },
    };

    const habitCheckins: HabitCheckinRepository = {
      async findActiveByActivityAndDate(userId, activityId, occurrenceDate) {
        for (const item of store.habitCheckins.values()) {
          if (
            item.userId === userId &&
            item.activityId === activityId &&
            item.occurrenceDate === occurrenceDate &&
            item.deletedAt === null
          ) {
            return item;
          }
        }
        return null;
      },
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.habitCheckins.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async listByActivity(
        userId,
        activityId,
        query?: HabitCheckinListQuery,
      ) {
        const includeDeleted = query?.includeDeleted ?? false;
        const result: HabitCheckin[] = [];
        for (const item of store.habitCheckins.values()) {
          if (item.userId !== userId || item.activityId !== activityId) {
            continue;
          }
          if (!includeDeleted && item.deletedAt !== null) continue;
          if (
            query?.fromDate !== undefined &&
            item.occurrenceDate < query.fromDate
          ) {
            continue;
          }
          if (
            query?.toDate !== undefined &&
            item.occurrenceDate > query.toDate
          ) {
            continue;
          }
          result.push(item);
        }
        return result.sort((a, b) =>
          a.occurrenceDate.localeCompare(b.occurrenceDate),
        );
      },
      async listActiveForActivities(userId, activityIds, query) {
        if (activityIds.length === 0) return [];
        const idSet = new Set(activityIds);
        const result: HabitCheckin[] = [];
        for (const item of store.habitCheckins.values()) {
          if (
            item.userId !== userId ||
            item.deletedAt !== null ||
            !idSet.has(item.activityId)
          ) {
            continue;
          }
          if (
            query?.fromDate !== undefined &&
            item.occurrenceDate < query.fromDate
          ) {
            continue;
          }
          if (
            query?.toDate !== undefined &&
            item.occurrenceDate > query.toDate
          ) {
            continue;
          }
          result.push(item);
        }
        return result.sort((a, b) =>
          a.occurrenceDate.localeCompare(b.occurrenceDate),
        );
      },
      async create(entity) {
        if (entity.deletedAt === null) {
          for (const existing of store.habitCheckins.values()) {
            if (
              existing.userId === entity.userId &&
              existing.activityId === entity.activityId &&
              existing.occurrenceDate === entity.occurrenceDate &&
              existing.deletedAt === null
            ) {
              throw new ConflictError(
                "An active check-in already exists for this habit and occurrence date",
                {
                  code: "DUPLICATE_CHECKIN",
                  details: {
                    activityId: entity.activityId,
                    occurrenceDate: entity.occurrenceDate,
                    existingCheckinId: existing.id,
                  },
                },
              );
            }
          }
        }
        store.habitCheckins.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: HabitCheckinUpdatePatch) {
        const existing = store.habitCheckins.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("habit_checkin", id);
        }
        checkRevision(existing, patch.baseServerRevision, "habit_checkin", id);
        const updated: HabitCheckin = {
          ...existing,
          ...(patch.isCompleted !== undefined
            ? { isCompleted: patch.isCompleted }
            : {}),
          ...(patch.recordedValue !== undefined
            ? { recordedValue: patch.recordedValue }
            : {}),
          ...(patch.note !== undefined ? { note: patch.note } : {}),
          ...(patch.recordedAt !== undefined
            ? { recordedAt: patch.recordedAt }
            : {}),
          ...(patch.clientRecordedAt !== undefined
            ? { clientRecordedAt: patch.clientRecordedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.habitCheckins.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params) {
        const existing = store.habitCheckins.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("habit_checkin", id);
        }
        checkRevision(existing, params.baseServerRevision, "habit_checkin", id);
        const updated: HabitCheckin = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.habitCheckins.set(id, updated);
        return updated;
      },
      async restore(userId, id, params) {
        const existing = store.habitCheckins.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("habit_checkin", id);
        }
        checkRevision(existing, params.baseServerRevision, "habit_checkin", id);
        for (const other of store.habitCheckins.values()) {
          if (
            other.id !== existing.id &&
            other.userId === userId &&
            other.activityId === existing.activityId &&
            other.occurrenceDate === existing.occurrenceDate &&
            other.deletedAt === null
          ) {
            throw new ConflictError(
              "An active check-in already exists for this habit and occurrence date",
              {
                code: "DUPLICATE_CHECKIN",
                details: {
                  activityId: existing.activityId,
                  occurrenceDate: existing.occurrenceDate,
                  existingCheckinId: other.id,
                },
              },
            );
          }
        }
        const updated: HabitCheckin = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.habitCheckins.set(id, updated);
        return updated;
      },
    };

    const recurringGroups: RecurringGroupRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.recurringGroups.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async lockById(userId, id, options?: FindByIdOptions) {
        return recurringGroups.findById(userId, id, options);
      },
      async list(userId, query?: RecurringGroupListQuery) {
        return filterLifecycle(store.recurringGroups.values(), userId, query)
          .filter((g) =>
            query?.activityType ? g.activityType === query.activityType : true,
          )
          .filter((g) => (query?.state ? g.state === query.state : true))
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      },
      async create(entity) {
        store.recurringGroups.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: RecurringGroupUpdatePatch) {
        const existing = store.recurringGroups.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("recurring_activity_group", id);
        }
        checkRevision(
          existing,
          patch.baseServerRevision,
          "recurring_activity_group",
          id,
        );
        const updated: RecurringActivityGroup = {
          ...existing,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.recurrenceRule !== undefined
            ? { recurrenceRule: { ...patch.recurrenceRule } }
            : {}),
          ...(patch.ruleVersion !== undefined
            ? { ruleVersion: patch.ruleVersion }
            : {}),
          ...(patch.calendarSystem !== undefined
            ? { calendarSystem: patch.calendarSystem }
            : {}),
          ...(patch.monthDayOverflowPolicy !== undefined
            ? { monthDayOverflowPolicy: patch.monthDayOverflowPolicy }
            : {}),
          ...(patch.timezone !== undefined ? { timezone: patch.timezone } : {}),
          ...(patch.endsAt !== undefined ? { endsAt: patch.endsAt } : {}),
          ...(patch.generationUntil !== undefined
            ? { generationUntil: patch.generationUntil }
            : {}),
          ...(patch.state !== undefined ? { state: patch.state } : {}),
          ...(patch.stoppedAt !== undefined
            ? { stoppedAt: patch.stoppedAt }
            : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.recurringGroups.set(id, updated);
        return updated;
      },
      async archive(userId, id, params) {
        const existing = store.recurringGroups.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("recurring_activity_group", id);
        }
        checkRevision(
          existing,
          params.baseServerRevision,
          "recurring_activity_group",
          id,
        );
        const updated: RecurringActivityGroup = {
          ...existing,
          archivedAt: params.archivedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.recurringGroups.set(id, updated);
        return updated;
      },
      async unarchive(userId, id, params) {
        const existing = store.recurringGroups.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("recurring_activity_group", id);
        }
        checkRevision(
          existing,
          params.baseServerRevision,
          "recurring_activity_group",
          id,
        );
        const updated: RecurringActivityGroup = {
          ...existing,
          archivedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.recurringGroups.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params) {
        const existing = store.recurringGroups.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("recurring_activity_group", id);
        }
        checkRevision(
          existing,
          params.baseServerRevision,
          "recurring_activity_group",
          id,
        );
        const updated: RecurringActivityGroup = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.recurringGroups.set(id, updated);
        return updated;
      },
      async restore(userId, id, params) {
        const existing = store.recurringGroups.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("recurring_activity_group", id);
        }
        checkRevision(
          existing,
          params.baseServerRevision,
          "recurring_activity_group",
          id,
        );
        const updated: RecurringActivityGroup = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.recurringGroups.set(id, updated);
        return updated;
      },
    };

    const recurrenceRuleVersions: RecurrenceRuleVersionRepository = {
      async listByGroup(userId, recurringGroupId) {
        return [...store.recurrenceRuleVersions.values()]
          .filter(
            (v) =>
              v.userId === userId && v.recurringGroupId === recurringGroupId,
          )
          .sort((a, b) => a.ruleVersion - b.ruleVersion);
      },
      async create(entity) {
        for (const existing of store.recurrenceRuleVersions.values()) {
          if (
            existing.recurringGroupId === entity.recurringGroupId &&
            existing.ruleVersion === entity.ruleVersion
          ) {
            throw ConflictError.duplicateKey(
              "A recurrence rule version with this version number already exists for the group",
              {
                recurringGroupId: entity.recurringGroupId,
                ruleVersion: entity.ruleVersion,
              },
            );
          }
        }
        store.recurrenceRuleVersions.set(entity.id, entity);
        return entity;
      },
    };

    const notes: NoteRepository = {
      async findById(userId, id, options?: FindByIdOptions) {
        const item = store.notes.get(id);
        if (!item || item.userId !== userId) return null;
        if (!options?.includeDeleted && item.deletedAt !== null) return null;
        return item;
      },
      async list(userId, query?: NoteListQuery) {
        return filterLifecycle(store.notes.values(), userId, query)
          .filter((n) =>
            query?.noteKind ? n.noteKind === query.noteKind : true,
          )
          .filter((n) =>
            query?.isPinned !== undefined
              ? n.isPinned === query.isPinned
              : true,
          )
          .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      },
      async create(entity) {
        store.notes.set(entity.id, entity);
        return entity;
      },
      async update(userId, id, patch: NoteUpdatePatch) {
        const existing = store.notes.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("note", id);
        }
        checkRevision(existing, patch.baseServerRevision, "note", id);
        const updated: Note = {
          ...existing,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.content !== undefined ? { content: patch.content } : {}),
          ...(patch.noteKind !== undefined ? { noteKind: patch.noteKind } : {}),
          ...(patch.isPinned !== undefined ? { isPinned: patch.isPinned } : {}),
          ...(patch.color !== undefined ? { color: patch.color } : {}),
          ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
          ...(patch.convertedActivityId !== undefined
            ? { convertedActivityId: patch.convertedActivityId }
            : {}),
          ...(patch.clientModifiedAt !== undefined
            ? { clientModifiedAt: patch.clientModifiedAt }
            : {}),
          updatedAt: patch.updatedAt,
          serverRevision: patch.serverRevision,
        };
        store.notes.set(id, updated);
        return updated;
      },
      async archive(userId, id, params) {
        const existing = store.notes.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("note", id);
        }
        checkRevision(existing, params.baseServerRevision, "note", id);
        const updated: Note = {
          ...existing,
          archivedAt: params.archivedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.notes.set(id, updated);
        return updated;
      },
      async unarchive(userId, id, params) {
        const existing = store.notes.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("note", id);
        }
        checkRevision(existing, params.baseServerRevision, "note", id);
        const updated: Note = {
          ...existing,
          archivedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.notes.set(id, updated);
        return updated;
      },
      async softDelete(userId, id, params) {
        const existing = store.notes.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("note", id);
        }
        checkRevision(existing, params.baseServerRevision, "note", id);
        const updated: Note = {
          ...existing,
          deletedAt: params.deletedAt,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.notes.set(id, updated);
        return updated;
      },
      async restore(userId, id, params) {
        const existing = store.notes.get(id);
        if (!existing || existing.userId !== userId) {
          throw NotFoundError.forEntity("note", id);
        }
        checkRevision(existing, params.baseServerRevision, "note", id);
        const updated: Note = {
          ...existing,
          deletedAt: null,
          updatedAt: params.updatedAt,
          serverRevision: params.serverRevision,
        };
        store.notes.set(id, updated);
        return updated;
      },
    };

    const relations: RelationRepository = {
      async findLink(
        userId,
        relationKind,
        sourceId,
        targetId,
        options?: FindByIdOptions,
      ) {
        const key = makeRelationKey(userId, relationKind, sourceId, targetId);
        const link = store.relations.get(key);
        if (!link) return null;
        if (!options?.includeDeleted && link.deletedAt !== null) return null;
        return link;
      },
      async listForSource(
        userId,
        relationKind,
        sourceId,
        options?: FindByIdOptions,
      ) {
        const includeDeleted = options?.includeDeleted ?? false;
        const result: NormalizedRelationLink[] = [];
        for (const link of store.relations.values()) {
          if (
            link.userId === userId &&
            link.relationKind === relationKind &&
            (typeof sourceId === "string" ? link.sourceId === sourceId : sourceId.includes(link.sourceId)) &&
            (includeDeleted || link.deletedAt === null)
          ) {
            result.push(link);
          }
        }
        return result;
      },
      async listForTarget(
        userId,
        relationKind,
        targetId,
        options?: FindByIdOptions,
      ) {
        const includeDeleted = options?.includeDeleted ?? false;
        const result: NormalizedRelationLink[] = [];
        for (const link of store.relations.values()) {
          if (
            link.userId === userId &&
            link.relationKind === relationKind &&
            (typeof targetId === "string" ? link.targetId === targetId : targetId.includes(link.targetId)) &&
            (includeDeleted || link.deletedAt === null)
          ) {
            result.push(link);
          }
        }
        return result;
      },
      async link(params: LinkRelationParams) {
        const key = makeRelationKey(
          params.userId,
          params.relationKind,
          params.sourceId,
          params.targetId,
        );
        const existing = store.relations.get(key);
        if (existing) {
          const updated: NormalizedRelationLink = {
            ...existing,
            weight: params.weight,
            deletedAt: null,
            updatedAt: params.now,
            serverRevision: existing.serverRevision + 1,
          };
          store.relations.set(key, updated);
          return updated;
        }
        const created: NormalizedRelationLink = {
          relationKind: params.relationKind,
          userId: params.userId,
          sourceId: params.sourceId,
          targetId: params.targetId,
          weight: params.weight,
          createdAt: params.now,
          updatedAt: params.now,
          deletedAt: null,
          serverRevision: 1,
        };
        store.relations.set(key, created);
        return created;
      },
      async unlink(params: UnlinkRelationParams) {
        const key = makeRelationKey(
          params.userId,
          params.relationKind,
          params.sourceId,
          params.targetId,
        );
        const existing = store.relations.get(key);
        if (!existing) {
          throw NotFoundError.forEntity(
            params.relationKind,
            `${params.sourceId}:${params.targetId}`,
          );
        }
        const updated: NormalizedRelationLink = {
          ...existing,
          deletedAt: params.now,
          updatedAt: params.now,
          serverRevision: existing.serverRevision + 1,
        };
        store.relations.set(key, updated);
        return updated;
      },
    };

    const progressReader: ProgressReaderRepository = {
      async loadSnapshot(userId): Promise<ProgressGraphSnapshot> {
        const userLinks = [...store.relations.values()].filter(
          (link) => link.userId === userId,
        );
        return {
          goals: [...store.goals.values()].filter((g) => g.userId === userId),
          roadmaps: [...store.roadmaps.values()].filter(
            (r) => r.userId === userId,
          ),
          milestones: [...store.milestones.values()].filter(
            (m) => m.userId === userId,
          ),
          projects: [...store.projects.values()].filter(
            (p) => p.userId === userId,
          ),
          activities: [...store.activities.values()].filter(
            (a) => a.userId === userId,
          ),
          projectGoals: userLinks
            .filter((l) => l.relationKind === "project_goals")
            .map((l) => ({
              projectId: l.sourceId,
              goalId: l.targetId,
              weight: l.weight,
              deletedAt: l.deletedAt,
            })),
          projectMilestones: userLinks
            .filter((l) => l.relationKind === "project_milestones")
            .map((l) => ({
              projectId: l.sourceId,
              milestoneId: l.targetId,
              weight: l.weight,
              deletedAt: l.deletedAt,
            })),
          activityGoals: userLinks
            .filter((l) => l.relationKind === "activity_goals")
            .map((l) => ({
              activityId: l.sourceId,
              goalId: l.targetId,
              weight: l.weight,
              deletedAt: l.deletedAt,
            })),
          activityProjects: userLinks
            .filter((l) => l.relationKind === "activity_projects")
            .map((l) => ({
              activityId: l.sourceId,
              projectId: l.targetId,
              weight: l.weight,
              deletedAt: l.deletedAt,
            })),
          activityMilestones: userLinks
            .filter((l) => l.relationKind === "activity_milestones")
            .map((l) => ({
              activityId: l.sourceId,
              milestoneId: l.targetId,
              weight: l.weight,
              deletedAt: l.deletedAt,
            })),
        };
      },
    };

    const changeLog: ChangeLogRepository = {
      async append(input: ChangeLogRecordInput): Promise<ChangeLogEntry> {
        const entry: ChangeLogEntry = {
          seq: store.nextSeq,
          userId: input.userId,
          entityType: input.entityType,
          entityId: input.entityId,
          relatedEntityId: input.relatedEntityId ?? null,
          operationKind: input.operationKind,
          entityRevision: input.entityRevision,
          payload: input.payload ?? null,
          operationId: input.operationId ?? null,
          createdAt: new Date(),
        };
        store.nextSeq += 1;
        store.changeLog.push(entry);
        return entry;
      },
      async listSince(
        userId: string,
        sinceSeq = 0,
        limit?: number,
      ): Promise<readonly ChangeLogEntry[]> {
        const filtered = store.changeLog.filter(
          (entry) => entry.userId === userId && entry.seq > sinceSeq,
        );
        return limit !== undefined ? filtered.slice(0, limit) : filtered;
      },
    };

    return {
      lifeAreas,
      tags,
      visions,
      goals,
      roadmaps,
      milestones,
      projects,
      activities,
      activitySteps,
      habitCheckins,
      recurringGroups,
      recurrenceRuleVersions,
      notes,
      relations,
      progressReader,
      changeLog,
    };
  }
}
