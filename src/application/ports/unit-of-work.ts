import type { DomainRelationKind } from "../../domain/entities";
import type { RepositoryRegistry } from "./repositories";

export type CoreEntityType =
  | "life_area"
  | "tag"
  | "vision"
  | "goal"
  | "roadmap"
  | "milestone"
  | "project"
  | "activity"
  | "activity_step"
  | "habit_checkin"
  | "habit_target_version"
  | "recurring_activity_group"
  | "recurrence_rule_version"
  | "time_block"
  | "time_entry"
  | "note";

export type ChangeLogEntityType =
  | CoreEntityType
  | DomainRelationKind
  | (string & {});

export type ChangeLogOperationKind =
  | "create"
  | "update"
  | "delete"
  | "restore"
  | "link"
  | "unlink";

export interface ChangeLogRecordInput {
  readonly userId: string;
  readonly entityType: ChangeLogEntityType;
  readonly entityId: string;
  readonly relatedEntityId?: string | null;
  readonly operationKind: ChangeLogOperationKind;
  readonly entityRevision: number;
  readonly payload?: Record<string, unknown> | null;
  readonly operationId?: string | null;
}

export interface ChangeLogEntry {
  readonly seq: number;
  readonly userId: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly relatedEntityId: string | null;
  readonly operationKind: ChangeLogOperationKind;
  readonly entityRevision: number;
  readonly payload: Record<string, unknown> | null;
  readonly operationId: string | null;
  readonly createdAt: Date;
}

export interface ChangeLogRepository {
  append(input: ChangeLogRecordInput): Promise<ChangeLogEntry>;
  listSince(
    userId: string,
    sinceSeq?: number,
    limit?: number,
  ): Promise<readonly ChangeLogEntry[]>;
}

/**
 * Atomic transaction boundary for all application mutations and consistent reads.
 */
export interface UnitOfWork {
  execute<T>(fn: (repos: RepositoryRegistry) => Promise<T>, options?: { consistentRead: boolean }): Promise<T>;
}

export interface UseCaseDeps {
  readonly uow: UnitOfWork;
  readonly idGenerator?: () => string;
  readonly now?: () => Date;
}
