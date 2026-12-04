import { ConflictError, InvariantViolationError } from "../../domain/errors";

export interface PgErrorInfo {
  readonly code: string;
  readonly constraint?: string;
  readonly table?: string;
  readonly detail?: string;
}

export function extractPgErrorInfo(error: unknown): PgErrorInfo | null {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current !== null && typeof current === "object"; depth += 1) {
    const record = current as Record<string, unknown>;
    if (typeof record.code === "string") {
      return {
        code: record.code,
        constraint: typeof record.constraint === "string" ? record.constraint : undefined,
        table: typeof record.table === "string" ? record.table : undefined,
        detail: typeof record.detail === "string" ? record.detail : undefined,
      };
    }
    current = "cause" in record ? record.cause : undefined;
  }
  return null;
}

export function rethrowMappedPgError(
  error: unknown,
  context: {
    readonly entityType: string;
    readonly id?: string;
    readonly name?: string;
  },
): never {
  const pgError = extractPgErrorInfo(error);
  if (pgError?.code === "23505") {
    if (
      pgError.constraint === "uq_life_area_active_name" ||
      pgError.constraint === "uq_tag_active_name" ||
      pgError.constraint?.includes("active_name")
    ) {
      throw ConflictError.nameConflict(
        context.name
          ? `An active ${context.entityType} named '${context.name}' already exists`
          : `An active ${context.entityType} with this name already exists`,
        {
          entityType: context.entityType,
          ...(context.id !== undefined ? { id: context.id } : {}),
          ...(pgError.constraint !== undefined ? { constraint: pgError.constraint } : {}),
        },
        error,
      );
    }

    throw ConflictError.duplicateKey(
      `A ${context.entityType} record with this unique key already exists`,
      {
        entityType: context.entityType,
        ...(context.id !== undefined ? { id: context.id } : {}),
        ...(pgError.constraint !== undefined ? { constraint: pgError.constraint } : {}),
      },
      error,
    );
  }

  if (pgError?.code === "23514") {
    throw new InvariantViolationError(
      `Operation violates a ${context.entityType} database check constraint`,
      {
        code: "INVARIANT_VIOLATION",
        details: {
          entityType: context.entityType,
          ...(pgError.constraint !== undefined ? { constraint: pgError.constraint } : {}),
        },
        cause: error,
      },
    );
  }

  throw error;
}
