import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ConflictError,
  ForbiddenError,
  InvariantViolationError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../../domain/errors";
import {
  cn,
  errorResponse,
  mapErrorToHttpResponse,
  okResponse,
} from "../utils";

describe("shared utils: cn & api-response", () => {
  it("merges Tailwind classes cleanly via cn", () => {
    expect(cn("px-2 py-1", false && "hidden", "px-4")).toBe("py-1 px-4");
  });

  it("builds typed success and error API envelopes", () => {
    expect(okResponse({ id: "1" })).toEqual({ ok: true, data: { id: "1" } });
    expect(okResponse([{ id: "1" }], { total: 1 })).toEqual({
      ok: true,
      data: [{ id: "1" }],
      meta: { total: 1 },
    });
    expect(errorResponse("NOT_FOUND", "Missing", { id: "1" })).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", message: "Missing", details: { id: "1" } },
    });
  });

  it("maps DomainError subclasses deterministically to HTTP responses", () => {
    expect(mapErrorToHttpResponse(new ValidationError("Invalid input"))).toEqual({
      status: 400,
      body: {
        ok: false,
        error: { code: "VALIDATION_ERROR", message: "Invalid input" },
      },
    });
    expect(mapErrorToHttpResponse(new UnauthorizedError())).toMatchObject({
      status: 401,
      body: { ok: false, error: { code: "UNAUTHORIZED" } },
    });
    expect(
      mapErrorToHttpResponse(
        new ForbiddenError("Tenant mismatch", { code: "TENANT_MISMATCH" }),
      ),
    ).toMatchObject({
      status: 403,
      body: { ok: false, error: { code: "TENANT_MISMATCH" } },
    });
    expect(
      mapErrorToHttpResponse(NotFoundError.forEntity("activity", "act-1")),
    ).toEqual({
      status: 404,
      body: {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message: "activity not found",
          details: { entityType: "activity", id: "act-1" },
        },
      },
    });
    expect(
      mapErrorToHttpResponse(ConflictError.revisionConflict()),
    ).toMatchObject({
      status: 409,
      body: { ok: false, error: { code: "REVISION_CONFLICT" } },
    });
    expect(
      mapErrorToHttpResponse(
        new InvariantViolationError("Weight sum must equal 100", {
          code: "INVALID_WEIGHT_SUM",
        }),
      ),
    ).toMatchObject({
      status: 422,
      body: { ok: false, error: { code: "INVALID_WEIGHT_SUM" } },
    });
  });

  it("maps ZodError to 400 VALIDATION_ERROR with structured issues", () => {
    const schema = z.object({
      title: z.string().min(1),
      priority: z.number().int().min(0).max(3),
    });
    const parsed = schema.safeParse({ title: "", priority: 9 });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const mapped = mapErrorToHttpResponse(parsed.error);
      expect(mapped.status).toBe(400);
      expect(mapped.body.ok).toBe(false);
      expect(mapped.body.error.code).toBe("VALIDATION_ERROR");
      expect(Array.isArray(mapped.body.error.details?.issues)).toBe(true);
    }
  });

  it("maps PostgreSQL error codes (23505, 23503, 23514, 23P01) including wrapped causes", () => {
    const activeNameViolation = Object.assign(new Error("duplicate key"), {
      code: "23505",
      constraint: "uq_tag_active_name",
      table: "tags",
    });
    expect(mapErrorToHttpResponse(activeNameViolation)).toEqual({
      status: 409,
      body: {
        ok: false,
        error: {
          code: "NAME_CONFLICT",
          message: "An active item with this name already exists",
          details: { constraint: "uq_tag_active_name", table: "tags" },
        },
      },
    });

    const genericUnique = new Error("DrizzleQueryError", {
      cause: { code: "23505", constraint: "some_unique_idx" },
    });
    expect(mapErrorToHttpResponse(genericUnique)).toMatchObject({
      status: 409,
      body: { ok: false, error: { code: "DUPLICATE_KEY" } },
    });

    expect(
      mapErrorToHttpResponse({
        code: "23503",
        constraint: "activities_user_id_fkey",
      }),
    ).toMatchObject({
      status: 409,
      body: { ok: false, error: { code: "FOREIGN_KEY_VIOLATION" } },
    });

    expect(
      mapErrorToHttpResponse({
        code: "23514",
        constraint: "chk_time_blocks_range",
      }),
    ).toMatchObject({
      status: 422,
      body: { ok: false, error: { code: "INVARIANT_VIOLATION" } },
    });

    expect(
      mapErrorToHttpResponse({
        code: "23P01",
        table: "habit_target_versions",
      }),
    ).toMatchObject({
      status: 409,
      body: { ok: false, error: { code: "HABIT_TARGET_OVERLAP" } },
    });
  });

  it("masks unknown internal errors into 500 INTERNAL_ERROR without leaking secrets", () => {
    const mapped = mapErrorToHttpResponse(
      new Error("postgres://user:supersecret@localhost/db failed"),
    );
    expect(mapped).toEqual({
      status: 500,
      body: {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected internal error occurred",
        },
      },
    });
  });
});
