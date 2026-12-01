import { describe, expect, it } from "vitest";
import {
  ConflictError,
  DomainError,
  ForbiddenError,
  InvariantViolationError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  isDomainError,
} from "../errors";

describe("DomainError hierarchy", () => {
  it("constructs base DomainError with code, httpStatus, details, cause, and JSON shape", () => {
    const rootCause = new Error("root cause");
    const err = new DomainError("Upstream failed", {
      code: "PROVIDER_UNAVAILABLE",
      httpStatus: 502,
      details: { provider: "gemini_api" },
      cause: rootCause,
    });

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(DomainError);
    expect(isDomainError(err)).toBe(true);
    expect(err.name).toBe("DomainError");
    expect(err.code).toBe("PROVIDER_UNAVAILABLE");
    expect(err.httpStatus).toBe(502);
    expect(err.details).toEqual({ provider: "gemini_api" });
    expect(err.cause).toBe(rootCause);
    expect(err.toJSON()).toEqual({
      name: "DomainError",
      code: "PROVIDER_UNAVAILABLE",
      message: "Upstream failed",
      httpStatus: 502,
      details: { provider: "gemini_api" },
    });
  });

  it("maps standard subclasses to their expected HTTP statuses and default codes", () => {
    const validation = new ValidationError("Bad title", {
      details: { field: "title" },
    });
    expect(validation).toBeInstanceOf(DomainError);
    expect(validation.httpStatus).toBe(400);
    expect(validation.code).toBe("VALIDATION_ERROR");
    expect(validation.name).toBe("ValidationError");

    const unauthorized = new UnauthorizedError();
    expect(unauthorized.httpStatus).toBe(401);
    expect(unauthorized.code).toBe("UNAUTHORIZED");

    const forbidden = new ForbiddenError("Cross-tenant access denied", {
      code: "TENANT_MISMATCH",
    });
    expect(forbidden.httpStatus).toBe(403);
    expect(forbidden.code).toBe("TENANT_MISMATCH");

    const notFound = NotFoundError.forEntity("goal", "goal-123");
    expect(notFound).toBeInstanceOf(NotFoundError);
    expect(notFound.httpStatus).toBe(404);
    expect(notFound.code).toBe("NOT_FOUND");
    expect(notFound.details).toEqual({ entityType: "goal", id: "goal-123" });
  });

  it("supports ConflictError codes (NAME_CONFLICT, REVISION_CONFLICT, DUPLICATE_KEY)", () => {
    const nameConflict = ConflictError.nameConflict("Tag name exists", {
      name: "Health",
    });
    expect(nameConflict).toBeInstanceOf(ConflictError);
    expect(nameConflict.httpStatus).toBe(409);
    expect(nameConflict.code).toBe("NAME_CONFLICT");

    const revisionConflict = ConflictError.revisionConflict(undefined, {
      expectedRevision: 3,
      actualRevision: 4,
    });
    expect(revisionConflict.httpStatus).toBe(409);
    expect(revisionConflict.code).toBe("REVISION_CONFLICT");

    const duplicateKey = ConflictError.duplicateKey("Occurrence already exists");
    expect(duplicateKey.httpStatus).toBe(409);
    expect(duplicateKey.code).toBe("DUPLICATE_KEY");

    const overlap = new ConflictError("Overlap", {
      code: "HABIT_TARGET_OVERLAP",
    });
    expect(overlap.httpStatus).toBe(409);
    expect(overlap.code).toBe("HABIT_TARGET_OVERLAP");
  });

  it("supports InvariantViolationError (422) with domain invariant codes", () => {
    const err = new InvariantViolationError("Activity.type is immutable", {
      code: "IMMUTABLE_TYPE_VIOLATION",
      details: { currentType: "habit", requestedType: "task" },
    });

    expect(err).toBeInstanceOf(DomainError);
    expect(err).toBeInstanceOf(InvariantViolationError);
    expect(err.httpStatus).toBe(422);
    expect(err.code).toBe("IMMUTABLE_TYPE_VIOLATION");
    expect(isDomainError(new Error("plain"))).toBe(false);
    expect(isDomainError(null)).toBe(false);
  });
});
