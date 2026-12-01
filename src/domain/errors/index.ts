/**
 * Domain error hierarchy for LifeOS.
 * Pure TypeScript — zero dependencies on Next.js, React, Drizzle, or PostgreSQL.
 */

export interface DomainErrorProps {
  readonly code: string;
  readonly httpStatus: number;
  readonly details?: Record<string, unknown>;
  readonly cause?: unknown;
}

export interface DomainErrorOptions<TCode extends string = string> {
  readonly code?: TCode;
  readonly details?: Record<string, unknown>;
  readonly cause?: unknown;
}

export type ForbiddenErrorCode = "FORBIDDEN" | "TENANT_MISMATCH" | (string & {});

export type ConflictErrorCode =
  | "CONFLICT"
  | "NAME_CONFLICT"
  | "REVISION_CONFLICT"
  | "DUPLICATE_KEY"
  | "HABIT_TARGET_OVERLAP"
  | "DUPLICATE_OCCURRENCE"
  | "DUPLICATE_CHECKIN"
  | "AI_RUN_IN_PROGRESS"
  | (string & {});

export type InvariantViolationCode =
  | "INVARIANT_VIOLATION"
  | "IMMUTABLE_TYPE_VIOLATION"
  | "INVALID_WEIGHT_SUM"
  | "INVALID_TIME_RANGE"
  | "CYCLE_DETECTED"
  | "INVALID_LIFECYCLE_TRANSITION"
  | (string & {});

export class DomainError extends Error {
  readonly isDomainError = true as const;
  readonly code: string;
  readonly httpStatus: number;
  readonly details?: Record<string, unknown>;

  constructor(message: string, props: DomainErrorProps) {
    super(message, props.cause !== undefined ? { cause: props.cause } : undefined);
    this.name = new.target.name;
    this.code = props.code;
    this.httpStatus = props.httpStatus;
    if (props.details !== undefined) {
      this.details = props.details;
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }

  toJSON(): {
    name: string;
    code: string;
    message: string;
    httpStatus: number;
    details?: Record<string, unknown>;
  } {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      httpStatus: this.httpStatus,
      ...(this.details !== undefined ? { details: this.details } : {}),
    };
  }
}

export class ValidationError extends DomainError {
  constructor(
    message = "Validation failed",
    options: DomainErrorOptions = {},
  ) {
    super(message, {
      code: options.code ?? "VALIDATION_ERROR",
      httpStatus: 400,
      details: options.details,
      cause: options.cause,
    });
  }
}

export class UnauthorizedError extends DomainError {
  constructor(
    message = "Authentication required",
    options: DomainErrorOptions = {},
  ) {
    super(message, {
      code: options.code ?? "UNAUTHORIZED",
      httpStatus: 401,
      details: options.details,
      cause: options.cause,
    });
  }
}

export class ForbiddenError extends DomainError {
  constructor(
    message = "Access forbidden",
    options: DomainErrorOptions<ForbiddenErrorCode> = {},
  ) {
    super(message, {
      code: options.code ?? "FORBIDDEN",
      httpStatus: 403,
      details: options.details,
      cause: options.cause,
    });
  }
}

export class NotFoundError extends DomainError {
  constructor(
    message = "Resource not found",
    options: DomainErrorOptions = {},
  ) {
    super(message, {
      code: options.code ?? "NOT_FOUND",
      httpStatus: 404,
      details: options.details,
      cause: options.cause,
    });
  }

  static forEntity(
    entityType: string,
    id: string,
    cause?: unknown,
  ): NotFoundError {
    return new NotFoundError(`${entityType} not found`, {
      details: { entityType, id },
      cause,
    });
  }
}

export class ConflictError extends DomainError {
  constructor(
    message = "Resource conflict",
    options: DomainErrorOptions<ConflictErrorCode> = {},
  ) {
    super(message, {
      code: options.code ?? "CONFLICT",
      httpStatus: 409,
      details: options.details,
      cause: options.cause,
    });
  }

  static nameConflict(
    message = "An active item with this name already exists",
    details?: Record<string, unknown>,
    cause?: unknown,
  ): ConflictError {
    return new ConflictError(message, {
      code: "NAME_CONFLICT",
      details,
      cause,
    });
  }

  static revisionConflict(
    message = "Entity has been modified by a newer revision",
    details?: Record<string, unknown>,
    cause?: unknown,
  ): ConflictError {
    return new ConflictError(message, {
      code: "REVISION_CONFLICT",
      details,
      cause,
    });
  }

  static duplicateKey(
    message = "A record with this unique key already exists",
    details?: Record<string, unknown>,
    cause?: unknown,
  ): ConflictError {
    return new ConflictError(message, {
      code: "DUPLICATE_KEY",
      details,
      cause,
    });
  }
}

export class InvariantViolationError extends DomainError {
  constructor(
    message = "Domain invariant violated",
    options: DomainErrorOptions<InvariantViolationCode> = {},
  ) {
    super(message, {
      code: options.code ?? "INVARIANT_VIOLATION",
      httpStatus: 422,
      details: options.details,
      cause: options.cause,
    });
  }
}

export function isDomainError(err: unknown): err is DomainError {
  return err instanceof DomainError;
}
