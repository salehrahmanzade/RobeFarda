/**
 * Standard API response envelopes and deterministic error-to-HTTP mapping.
 * Zero imports from `next/*`, `react`, `drizzle-orm`, `pg`, or `src/domain/*`
 * so `src/shared/` remains strictly layer-pure.
 */

import { ZodError } from "zod";

export type ApiMeta = Record<string, unknown>;

export interface ApiSuccessResponse<
  TData,
  TMeta extends ApiMeta = ApiMeta,
> {
  readonly ok: true;
  readonly data: TData;
  readonly meta?: TMeta;
}

export interface ApiErrorBody {
  readonly code: string;
  readonly message: string;
  readonly details?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  readonly ok: false;
  readonly error: ApiErrorBody;
}

export type ApiResponse<TData, TMeta extends ApiMeta = ApiMeta> =
  | ApiSuccessResponse<TData, TMeta>
  | ApiErrorResponse;

export interface MappedHttpErrorResponse {
  readonly status: number;
  readonly body: ApiErrorResponse;
}

export function okResponse<TData>(data: TData): ApiSuccessResponse<TData>;
export function okResponse<TData, TMeta extends ApiMeta>(
  data: TData,
  meta: TMeta,
): ApiSuccessResponse<TData, TMeta>;
export function okResponse<TData, TMeta extends ApiMeta>(
  data: TData,
  meta?: TMeta,
): ApiSuccessResponse<TData, TMeta> {
  return meta !== undefined ? { ok: true, data, meta } : { ok: true, data };
}

export function errorResponse(
  code: string,
  message: string,
  details?: Record<string, unknown>,
): ApiErrorResponse {
  return {
    ok: false,
    error: details !== undefined ? { code, message, details } : { code, message },
  };
}

interface DomainErrorLike {
  readonly isDomainError?: boolean;
  readonly code: string;
  readonly httpStatus: number;
  readonly message: string;
  readonly details?: Record<string, unknown>;
}

interface PgErrorLike {
  readonly code: string;
  readonly constraint?: string;
  readonly table?: string;
  readonly column?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDomainErrorLike(err: unknown): err is DomainErrorLike {
  if (!isRecord(err)) return false;
  if (typeof err.code !== "string" || typeof err.httpStatus !== "number") {
    return false;
  }
  if (!Number.isInteger(err.httpStatus) || err.httpStatus < 400 || err.httpStatus > 599) {
    return false;
  }
  return err.isDomainError === true || err instanceof Error;
}

function isZodErrorLike(err: unknown): err is ZodError {
  if (err instanceof ZodError) return true;
  return (
    err instanceof Error &&
    err.name === "ZodError" &&
    "issues" in err &&
    Array.isArray((err as { issues: unknown }).issues)
  );
}

const PG_ERROR_CODES = new Set(["23505", "23503", "23514", "23P01"]);

function extractPgError(err: unknown): PgErrorLike | null {
  let current: unknown = err;
  for (let depth = 0; depth < 4 && isRecord(current); depth += 1) {
    if (typeof current.code === "string" && PG_ERROR_CODES.has(current.code)) {
      return {
        code: current.code,
        constraint:
          typeof current.constraint === "string" ? current.constraint : undefined,
        table: typeof current.table === "string" ? current.table : undefined,
        column: typeof current.column === "string" ? current.column : undefined,
      };
    }
    current = current.cause;
  }
  return null;
}

function mapPgUniqueViolationCode(constraint?: string): string {
  if (!constraint) return "DUPLICATE_KEY";
  if (
    constraint === "uq_life_area_active_name" ||
    constraint === "uq_tag_active_name" ||
    constraint.includes("active_name")
  ) {
    return "NAME_CONFLICT";
  }
  if (
    constraint === "uq_activity_occurrence" ||
    constraint.includes("occurrence")
  ) {
    return "DUPLICATE_OCCURRENCE";
  }
  if (
    constraint === "uq_habit_checkin_active" ||
    constraint.includes("checkin")
  ) {
    return "DUPLICATE_CHECKIN";
  }
  return "DUPLICATE_KEY";
}

function mapPgError(pgErr: PgErrorLike): MappedHttpErrorResponse {
  const details: Record<string, unknown> = {};
  if (pgErr.constraint) details.constraint = pgErr.constraint;
  if (pgErr.table) details.table = pgErr.table;
  const hasDetails = Object.keys(details).length > 0;

  switch (pgErr.code) {
    case "23505": {
      const code = mapPgUniqueViolationCode(pgErr.constraint);
      const message =
        code === "NAME_CONFLICT"
          ? "An active item with this name already exists"
          : "A conflicting record already exists";
      return {
        status: 409,
        body: errorResponse(code, message, hasDetails ? details : undefined),
      };
    }
    case "23503":
      return {
        status: 409,
        body: errorResponse(
          "FOREIGN_KEY_VIOLATION",
          "Operation violates a relational reference constraint",
          hasDetails ? details : undefined,
        ),
      };
    case "23514":
      return {
        status: 422,
        body: errorResponse(
          "INVARIANT_VIOLATION",
          "Operation violates a domain check constraint",
          hasDetails ? details : undefined,
        ),
      };
    case "23P01": {
      const isHabitOverlap =
        pgErr.table === "habit_target_versions" ||
        Boolean(pgErr.constraint?.includes("habit_target"));
      return {
        status: 409,
        body: errorResponse(
          isHabitOverlap ? "HABIT_TARGET_OVERLAP" : "EXCLUSION_CONFLICT",
          isHabitOverlap
            ? "Habit target version date range overlaps an existing active target"
            : "Operation conflicts with an existing exclusion range",
          hasDetails ? details : undefined,
        ),
      };
    }
    default:
      return {
        status: 500,
        body: errorResponse(
          "INTERNAL_ERROR",
          "An unexpected internal error occurred",
        ),
      };
  }
}

export function mapErrorToHttpResponse(err: unknown): MappedHttpErrorResponse {
  if (isZodErrorLike(err)) {
    const issues = err.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      code: issue.code,
      message: issue.message,
    }));
    return {
      status: 400,
      body: errorResponse("VALIDATION_ERROR", "Request validation failed", {
        issues,
      }),
    };
  }

  if (isDomainErrorLike(err)) {
    const details = isRecord(err.details) ? err.details : undefined;
    const message =
      typeof err.message === "string" && err.message.length > 0
        ? err.message
        : "Domain request failed";
    return {
      status: err.httpStatus,
      body: errorResponse(err.code, message, details),
    };
  }

  const pgErr = extractPgError(err);
  if (pgErr !== null) {
    return mapPgError(pgErr);
  }

  return {
    status: 500,
    body: errorResponse(
      "INTERNAL_ERROR",
      "An unexpected internal error occurred",
    ),
  };
}
