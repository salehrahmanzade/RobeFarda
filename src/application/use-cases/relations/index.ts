import {
  type DomainRelationKind,
  type NormalizedRelationLink,
  assertWeightAllowedForRelation,
} from "../../../domain/entities";
import { NotFoundError, ValidationError } from "../../../domain/errors";
import {
  type LinkRelationInput,
  type UnlinkRelationInput,
  linkRelationSchema,
  relationKindSchema,
  unlinkRelationSchema,
  uuidSchema,
} from "../../../shared/contracts";
import type { RepositoryRegistry, UseCaseDeps } from "../../ports";
import {
  parseInput,
  requireUserId,
  resolveDeps,
  serializeForChangeLog,
} from "../_shared/helpers";

type EndpointEntityType =
  | "goal"
  | "vision"
  | "life_area"
  | "project"
  | "milestone"
  | "activity"
  | "tag"
  | "note";

interface RelationEndpointSpec {
  readonly sourceType: EndpointEntityType;
  readonly targetType: EndpointEntityType;
}

// Keep endpoint ownership rules centralized for all fourteen relation tables.
const RELATION_ENDPOINT_MAP: Readonly<
  Record<DomainRelationKind, RelationEndpointSpec>
> = {
  goal_visions: { sourceType: "goal", targetType: "vision" },
  goal_life_areas: { sourceType: "goal", targetType: "life_area" },
  project_goals: { sourceType: "project", targetType: "goal" },
  project_milestones: { sourceType: "project", targetType: "milestone" },
  activity_goals: { sourceType: "activity", targetType: "goal" },
  activity_projects: { sourceType: "activity", targetType: "project" },
  activity_milestones: { sourceType: "activity", targetType: "milestone" },
  activity_visions: { sourceType: "activity", targetType: "vision" },
  activity_life_areas: { sourceType: "activity", targetType: "life_area" },
  activity_tags: { sourceType: "activity", targetType: "tag" },
  note_tags: { sourceType: "note", targetType: "tag" },
  note_projects: { sourceType: "note", targetType: "project" },
  note_goals: { sourceType: "note", targetType: "goal" },
  note_life_areas: { sourceType: "note", targetType: "life_area" },
};

async function findActiveEndpoint(
  repos: RepositoryRegistry,
  entityType: EndpointEntityType,
  userId: string,
  id: string,
): Promise<boolean> {
  switch (entityType) {
    case "goal":
      return (
        (await repos.goals.findById(userId, id, { includeDeleted: false })) !==
        null
      );
    case "vision":
      return (
        (await repos.visions.findById(userId, id, { includeDeleted: false })) !==
        null
      );
    case "life_area":
      return (
        (await repos.lifeAreas.findById(userId, id, {
          includeDeleted: false,
        })) !== null
      );
    case "project":
      return (
        (await repos.projects.findById(userId, id, {
          includeDeleted: false,
        })) !== null
      );
    case "milestone":
      return (
        (await repos.milestones.findById(userId, id, {
          includeDeleted: false,
        })) !== null
      );
    case "activity":
      return (
        (await repos.activities.findById(userId, id, {
          includeDeleted: false,
        })) !== null
      );
    case "tag":
      return (
        (await repos.tags.findById(userId, id, { includeDeleted: false })) !==
        null
      );
    case "note":
      return (
        (await repos.notes.findById(userId, id, { includeDeleted: false })) !==
        null
      );
  }
}

export async function linkRelation(
  deps: UseCaseDeps,
  userId: string,
  input: LinkRelationInput,
): Promise<NormalizedRelationLink> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(linkRelationSchema, input);

  assertWeightAllowedForRelation(parsed.relationKind, parsed.weight);
  const spec = RELATION_ENDPOINT_MAP[parsed.relationKind];

  return uow.execute(async (repos) => {
    const sourceExists = await findActiveEndpoint(
      repos,
      spec.sourceType,
      validUserId,
      parsed.sourceId,
    );
    if (!sourceExists) {
      throw NotFoundError.forEntity(spec.sourceType, parsed.sourceId);
    }

    const targetExists = await findActiveEndpoint(
      repos,
      spec.targetType,
      validUserId,
      parsed.targetId,
    );
    if (!targetExists) {
      throw NotFoundError.forEntity(spec.targetType, parsed.targetId);
    }

    const timestamp = now();
    const linked = await repos.relations.link({
      userId: validUserId,
      relationKind: parsed.relationKind,
      sourceId: parsed.sourceId,
      targetId: parsed.targetId,
      weight: parsed.weight ?? null,
      now: timestamp,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: parsed.relationKind,
      entityId: parsed.sourceId,
      relatedEntityId: parsed.targetId,
      operationKind: "link",
      entityRevision: linked.serverRevision,
      payload: serializeForChangeLog({
        relationKind: parsed.relationKind,
        sourceId: parsed.sourceId,
        targetId: parsed.targetId,
        weight: linked.weight,
      }),
    });

    return linked;
  });
}

export async function unlinkRelation(
  deps: UseCaseDeps,
  userId: string,
  input: UnlinkRelationInput,
): Promise<NormalizedRelationLink> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(unlinkRelationSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.relations.findLink(
      validUserId,
      parsed.relationKind,
      parsed.sourceId,
      parsed.targetId,
      { includeDeleted: false },
    );
    if (!existing) {
      throw NotFoundError.forEntity(
        parsed.relationKind,
        `${parsed.sourceId}:${parsed.targetId}`,
      );
    }

    const timestamp = now();
    const unlinked = await repos.relations.unlink({
      userId: validUserId,
      relationKind: parsed.relationKind,
      sourceId: parsed.sourceId,
      targetId: parsed.targetId,
      now: timestamp,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: parsed.relationKind,
      entityId: parsed.sourceId,
      relatedEntityId: parsed.targetId,
      operationKind: "unlink",
      entityRevision: unlinked.serverRevision,
      payload: serializeForChangeLog({
        relationKind: parsed.relationKind,
        sourceId: parsed.sourceId,
        targetId: parsed.targetId,
        deletedAt: unlinked.deletedAt ?? timestamp,
      }),
    });

    return unlinked;
  });
}

export interface ListRelationsQuery {
  readonly relationKind: DomainRelationKind;
  readonly sourceId?: string;
  readonly targetId?: string;
  readonly includeDeleted?: boolean;
}

export function listRelationBatch(deps: UseCaseDeps, userId: string, input: unknown) {
  const { uow } = resolveDeps(deps);
  const owner = requireUserId(userId);
  const { relationKind, side, ids } = parseInput(relationBatchSchema, input);
  return uow.execute(({ relations }) => side === "source"
    ? relations.listForSource(owner, relationKind, ids)
    : relations.listForTarget(owner, relationKind, ids));
}

export async function listRelations(
  deps: UseCaseDeps,
  userId: string,
  query: ListRelationsQuery,
): Promise<readonly NormalizedRelationLink[]> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const relationKind = parseInput(relationKindSchema, query.relationKind);

  if (query.sourceId === undefined && query.targetId === undefined) {
    throw new ValidationError(
      "Either sourceId or targetId must be provided to list relations",
      { details: { relationKind } },
    );
  }

  const validSourceId =
    query.sourceId !== undefined
      ? parseInput(uuidSchema, query.sourceId)
      : undefined;
  const validTargetId =
    query.targetId !== undefined
      ? parseInput(uuidSchema, query.targetId)
      : undefined;

  return uow.execute(async (repos) => {
    if (validSourceId !== undefined) {
      const links = await repos.relations.listForSource(
        validUserId,
        relationKind,
        validSourceId,
        { includeDeleted: query.includeDeleted ?? false },
      );
      return validTargetId !== undefined
        ? links.filter((link) => link.targetId === validTargetId)
        : links;
    }

    return repos.relations.listForTarget(
      validUserId,
      relationKind,
      validTargetId!,
      { includeDeleted: query.includeDeleted ?? false },
    );
  });
}
import { relationBatchSchema } from "../../../shared/contracts/relations";
