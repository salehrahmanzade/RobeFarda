import {
  type Project,
  assertManualProgressRange,
  assertValidDateRange,
  createProjectEntity,
} from "../../../domain/entities";
import { NotFoundError } from "../../../domain/errors";
import {
  type ProgressGraphSnapshot,
  type ProgressResult,
  ProgressEngine,
  assertNotDeleted,
  assertRevisionMatch,
  computeNextRevision,
} from "../../../domain/policies";
import {
  type CreateProjectInput,
  type ProjectQuery,
  type RevisionActionInput,
  type UpdateProjectInput,
  createProjectSchema,
  projectQuerySchema,
  updateProjectSchema,
} from "../../../shared/contracts";
import type { UseCaseDeps } from "../../ports";
import {
  executeArchiveEntity,
  executeRestoreEntity,
  executeSoftDeleteEntity,
  executeUnarchiveEntity,
  parseInput,
  requireEntityId,
  requireUserId,
  resolveDeps,
  resolveNextSortKey,
  serializeForChangeLog,
} from "../_shared/helpers";

export interface ProjectWithProgress extends Project {
  readonly progress: ProgressResult;
}

function mergeProjectsIntoSnapshot(
  snapshot: ProgressGraphSnapshot,
  projects: readonly Project[],
): ProgressGraphSnapshot {
  const existingIds = new Set((snapshot.projects ?? []).map((p) => p.id));
  const missing = projects.filter((p) => !existingIds.has(p.id));
  if (missing.length === 0) {
    return snapshot;
  }
  return {
    ...snapshot,
    projects: [...(snapshot.projects ?? []), ...missing],
  };
}

export async function createProject(
  deps: UseCaseDeps,
  userId: string,
  input: CreateProjectInput,
): Promise<Project> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(createProjectSchema, input);

  return uow.execute(async (repos) => {
    const existingList = await repos.projects.list(validUserId, {
      includeArchived: true,
      includeDeleted: false,
    });
    const sortKey = resolveNextSortKey(
      parsed.sortKey,
      existingList.map((item) => item.sortKey),
    );

    const entity = createProjectEntity({
      id: idGenerator(),
      userId: validUserId,
      title: parsed.title,
      description: parsed.description ?? null,
      startAt: parsed.startAt ?? null,
      targetAt: parsed.targetAt ?? null,
      progressMode: parsed.progressMode,
      manualProgress: parsed.manualProgress ?? null,
      status: parsed.status,
      sortKey,
      now: now(),
    });

    const created = await repos.projects.create(entity);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "project",
      entityId: created.id,
      operationKind: "create",
      entityRevision: created.serverRevision,
      payload: serializeForChangeLog({
        id: created.id,
        title: created.title,
        description: created.description,
        startAt: created.startAt,
        targetAt: created.targetAt,
        progressMode: created.progressMode,
        manualProgress: created.manualProgress,
        status: created.status,
        sortKey: created.sortKey,
      }),
    });

    return created;
  });
}

export async function listProjects(
  deps: UseCaseDeps,
  userId: string,
  query?: Partial<ProjectQuery>,
): Promise<readonly ProjectWithProgress[]> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(projectQuerySchema, query ?? {});

  return uow.execute(async (repos) => {
    const items = await repos.projects.list(validUserId, parsed);
    if (items.length === 0) {
      return [];
    }
    const baseSnapshot = await repos.progressReader.loadSnapshot(validUserId);
    const snapshot = mergeProjectsIntoSnapshot(baseSnapshot, items);
    const calculatedAt = now();

    const progress = ProgressEngine.forSnapshot(snapshot, calculatedAt);
    return items.map((project) => ({
      ...project,
      progress: progress.project(project.id),
    }));
  });
}

export async function getProject(
  deps: UseCaseDeps,
  userId: string,
  id: string,
): Promise<ProjectWithProgress> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);

  return uow.execute(async (repos) => {
    const found = await repos.projects.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!found) {
      throw NotFoundError.forEntity("project", validId);
    }
    const baseSnapshot = await repos.progressReader.loadSnapshot(validUserId);
    const snapshot = mergeProjectsIntoSnapshot(baseSnapshot, [found]);
    const progress = ProgressEngine.calculateProjectProgress(
      snapshot,
      found.id,
      now(),
    );

    return {
      ...found,
      progress,
    };
  });
}

export async function updateProject(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: UpdateProjectInput,
): Promise<Project> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(updateProjectSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.projects.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("project", validId);
    }
    assertNotDeleted(existing, "project", validId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "project",
      id: validId,
    });

    const nextStartAt =
      parsed.startAt !== undefined ? parsed.startAt : existing.startAt;
    const nextTargetAt =
      parsed.targetAt !== undefined ? parsed.targetAt : existing.targetAt;
    assertValidDateRange(nextStartAt, nextTargetAt);
    assertManualProgressRange(parsed.manualProgress);

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const updated = await repos.projects.update(validUserId, validId, {
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined
        ? { description: parsed.description }
        : {}),
      ...(parsed.startAt !== undefined ? { startAt: parsed.startAt } : {}),
      ...(parsed.targetAt !== undefined ? { targetAt: parsed.targetAt } : {}),
      ...(parsed.progressMode !== undefined
        ? { progressMode: parsed.progressMode }
        : {}),
      ...(parsed.manualProgress !== undefined
        ? { manualProgress: parsed.manualProgress }
        : {}),
      ...(parsed.status !== undefined ? { status: parsed.status } : {}),
      ...(parsed.sortKey !== undefined ? { sortKey: parsed.sortKey } : {}),
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "project",
      entityId: updated.id,
      operationKind: "update",
      entityRevision: updated.serverRevision,
      payload: serializeForChangeLog({
        title: parsed.title,
        description: parsed.description,
        startAt: parsed.startAt,
        targetAt: parsed.targetAt,
        progressMode: parsed.progressMode,
        manualProgress: parsed.manualProgress,
        status: parsed.status,
        sortKey: parsed.sortKey,
      }),
    });

    return updated;
  });
}

export async function archiveProject(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Project> {
  return executeArchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "project",
    getRepo: (repos) => repos.projects,
  });
}

export async function unarchiveProject(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Project> {
  return executeUnarchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "project",
    getRepo: (repos) => repos.projects,
  });
}

export async function softDeleteProject(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Project> {
  return executeSoftDeleteEntity({
    deps,
    userId,
    id,
    input,
    entityType: "project",
    getRepo: (repos) => repos.projects,
  });
}

export async function restoreProject(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Project> {
  return executeRestoreEntity({
    deps,
    userId,
    id,
    input,
    entityType: "project",
    getRepo: (repos) => repos.projects,
  });
}
