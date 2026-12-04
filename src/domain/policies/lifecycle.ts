import type { Activity } from "../entities";
import { ConflictError, InvariantViolationError } from "../errors";

export interface DeletableEntity {
  readonly deletedAt: Date | null;
}

export interface ArchivableEntity extends DeletableEntity {
  readonly archivedAt: Date | null;
}

export interface ProgressContainerLifecycle extends ArchivableEntity {
  readonly status: string;
}

export function isDeleted(entity: DeletableEntity): boolean {
  return entity.deletedAt !== null;
}

export function isArchived(entity: { readonly archivedAt: Date | null }): boolean {
  return entity.archivedAt !== null;
}

export function isActiveLifecycle(
  entity: DeletableEntity & { readonly archivedAt?: Date | null },
): boolean {
  return entity.deletedAt === null && (entity.archivedAt ?? null) === null;
}

export function assertNotDeleted(
  entity: DeletableEntity,
  entityType = "entity",
  id?: string,
): void {
  if (entity.deletedAt !== null) {
    throw new InvariantViolationError(
      `Cannot perform operation on soft-deleted ${entityType}`,
      {
        code: "INVALID_LIFECYCLE_TRANSITION",
        details: {
          entityType,
          ...(id !== undefined ? { id } : {}),
          deletedAt: entity.deletedAt.toISOString(),
        },
      },
    );
  }
}

export function assertCanArchive(
  entity: ArchivableEntity,
  entityType = "entity",
  id?: string,
): void {
  assertNotDeleted(entity, entityType, id);
}

export function assertCanUnarchive(
  entity: ArchivableEntity,
  entityType = "entity",
  id?: string,
): void {
  assertNotDeleted(entity, entityType, id);
}

export function assertCanRestore(
  entity: DeletableEntity,
  entityType = "entity",
  id?: string,
): void {
  if (entity.deletedAt === null) {
    throw new InvariantViolationError(
      `Cannot restore ${entityType} that is not soft-deleted`,
      {
        code: "INVALID_LIFECYCLE_TRANSITION",
        details: {
          entityType,
          ...(id !== undefined ? { id } : {}),
        },
      },
    );
  }
}

/**
 * Determines whether an Activity contributes to active Progress calculations:
 * - Soft-deleted (`deletedAt !== null`) -> excluded
 * - Cancelled (`completionState === 'cancelled'`) -> excluded
 * - Open + Archived (`completionState === 'open' && archivedAt !== null`) -> excluded
 * - Completed + Archived -> KEPT in progress calculations
 */
export function isActivityIncludedInProgress(
  activity: Pick<Activity, "completionState" | "archivedAt" | "deletedAt">,
): boolean {
  if (activity.deletedAt !== null) {
    return false;
  }
  if (activity.completionState === "cancelled") {
    return false;
  }
  if (activity.completionState === "open" && activity.archivedAt !== null) {
    return false;
  }
  return true;
}

/**
 * Lifecycle eligibility for parent containers (`Goal`, `Roadmap`, `Milestone`, `Project`)
 * when rolled up into a parent scope:
 * - Soft-deleted -> excluded
 * - Cancelled -> excluded
 * - Archived without completion (`status !== 'completed'`) -> excluded
 * - Archived + Completed -> kept
 */
export function isContainerIncludedInProgress(
  container: ProgressContainerLifecycle,
): boolean {
  if (container.deletedAt !== null) {
    return false;
  }
  if (container.status === "cancelled") {
    return false;
  }
  if (container.archivedAt !== null && container.status !== "completed") {
    return false;
  }
  return true;
}

export function computeNextRevision(currentRevision: number): number {
  if (!Number.isInteger(currentRevision) || currentRevision < 1) {
    throw new InvariantViolationError(
      `Invalid serverRevision: ${String(currentRevision)}`,
      {
        code: "INVARIANT_VIOLATION",
        details: { currentRevision },
      },
    );
  }
  return currentRevision + 1;
}

export function assertRevisionMatch(
  expectedRevision: number | undefined,
  actualRevision: number,
  details?: Record<string, unknown>,
): void {
  if (expectedRevision !== undefined && expectedRevision !== actualRevision) {
    throw ConflictError.revisionConflict(
      "Entity has been modified by a newer revision",
      {
        expectedRevision,
        actualRevision,
        ...details,
      },
    );
  }
}
