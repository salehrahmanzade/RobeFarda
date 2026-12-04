import { NextResponse } from "next/server";
import type { z } from "zod";
import type { UseCaseDeps } from "@/application/ports";
import { UnauthorizedError, ValidationError } from "@/domain/errors";
import { type AuthContext, requestSessionToken, resolveAuthContext } from "@/infrastructure/auth/session";
import { getUseCaseDeps } from "@/infrastructure/container";
import { uuidSchema } from "@/shared/contracts";
import {
  type ApiMeta,
  mapErrorToHttpResponse,
  okResponse,
} from "@/shared/utils/api-response";

export interface IdRouteContext {
  readonly params: Promise<{ readonly id: string }>;
}

export interface ActivityStepRouteContext {
  readonly params: Promise<{
    readonly id: string;
    readonly stepId: string;
  }>;
}

export interface ApiRequestContext {
  readonly auth: AuthContext;
  readonly deps: UseCaseDeps;
  readonly request: Request;
}

export interface ApiHandlerResult<
  TData,
  TMeta extends ApiMeta = ApiMeta,
> {
  readonly data: TData;
  readonly meta?: TMeta;
  readonly status?: number;
}

export interface ParseSearchParamsOptions {
  readonly booleanKeys?: ReadonlySet<string>;
  readonly numberKeys?: ReadonlySet<string>;
}

const DEFAULT_BOOLEAN_QUERY_KEYS: ReadonlySet<string> = new Set([
  "includeArchived",
  "includeDeleted",
  "inactiveOnly",
  "isStarred",
  "isPinned",
]);

const DEFAULT_NUMBER_QUERY_KEYS: ReadonlySet<string> = new Set(["limit"]);

/**
 * Validates a route parameter as a UUID, throwing a 400 ValidationError when malformed.
 */
export function parseUuidParam(id: string, label = "id"): string {
  const result = uuidSchema.safeParse(id);
  if (!result.success) {
    throw new ValidationError(`Invalid ${label} format`, {
      details: { field: label },
      cause: result.error,
    });
  }
  return result.data;
}

/**
 * Awaits Next.js 16 dynamic route params and validates `[id]`.
 */
export async function parseIdParam(
  context: IdRouteContext,
  label = "id",
): Promise<string> {
  const params = await context.params;
  return parseUuidParam(params.id, label);
}

/**
 * Reads and parses a required JSON request body against a Zod schema.
 */
export async function parseJsonBody<TSchema extends z.ZodType>(
  request: Request,
  schema: TSchema,
): Promise<z.output<TSchema>> {
  const rawText = await request.text();
  if (rawText.trim().length === 0) {
    throw new ValidationError("Request body is required and must be valid JSON", {
      details: { field: "body" },
    });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (err) {
    throw new ValidationError("Invalid JSON request body", {
      details: { field: "body" },
      cause: err,
    });
  }

  return schema.parse(parsedJson);
}

/**
 * Reads and parses an optional JSON request body (e.g., DELETE or lifecycle actions).
 * An empty body returns `undefined`; non-empty invalid JSON throws `ValidationError`.
 */
export async function parseOptionalJsonBody<TSchema extends z.ZodType>(
  request: Request,
  schema: TSchema,
): Promise<z.output<TSchema> | undefined> {
  const rawText = await request.text();
  if (rawText.trim().length === 0) {
    return undefined;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (err) {
    throw new ValidationError("Invalid JSON request body", {
      details: { field: "body" },
      cause: err,
    });
  }

  return schema.parse(parsedJson);
}

function coerceQueryParamValue(
  key: string,
  raw: string,
  booleanKeys: ReadonlySet<string>,
  numberKeys: ReadonlySet<string>,
): unknown {
  if (booleanKeys.has(key)) {
    if (raw === "true") return true;
    if (raw === "false") return false;
    return raw;
  }

  if (numberKeys.has(key)) {
    if (raw.trim().length === 0) return raw;
    const numeric = Number(raw);
    return Number.isFinite(numeric) ? numeric : raw;
  }

  return raw;
}

/**
 * Parses URL query parameters against a Zod schema, coercing known boolean and
 * numeric query keys while letting invalid values fail with `400 VALIDATION_ERROR`.
 */
export function parseSearchParams<TSchema extends z.ZodType>(
  request: Request,
  schema: TSchema,
  options?: ParseSearchParamsOptions,
): z.output<TSchema> {
  const url = new URL(request.url);
  const booleanKeys = options?.booleanKeys ?? DEFAULT_BOOLEAN_QUERY_KEYS;
  const numberKeys = options?.numberKeys ?? DEFAULT_NUMBER_QUERY_KEYS;

  const rawObject: Record<string, unknown> = {};
  for (const [key, value] of url.searchParams.entries()) {
    rawObject[key] = coerceQueryParamValue(key, value, booleanKeys, numberKeys);
  }

  return schema.parse(rawObject);
}

/**
 * Executes an API handler with resolved auth context, DI dependencies,
 * standardized success envelopes, and deterministic domain/Zod/PG error mapping.
 */
export async function handleApiRequest<
  TData,
  TMeta extends ApiMeta = ApiMeta,
>(
  request: Request,
  fn: (ctx: ApiRequestContext) => Promise<ApiHandlerResult<TData, TMeta>>,
): Promise<NextResponse> {
  try {
    if (requestSessionToken(request) && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      const expectedOrigin = process.env.APP_ORIGIN || new URL(request.url).origin;
      if (request.headers.get("origin") !== expectedOrigin) {
        throw new UnauthorizedError("Invalid request origin");
      }
    }
    const auth = await resolveAuthContext(request);
    const deps = getUseCaseDeps();
    const result = await fn({ auth, deps, request });
    const body =
      result.meta !== undefined
        ? okResponse(result.data, result.meta)
        : okResponse(result.data);
    return NextResponse.json(body, { status: result.status ?? 200, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const mapped = mapErrorToHttpResponse(err);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
