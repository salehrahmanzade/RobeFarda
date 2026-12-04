import type { NextResponse } from "next/server";
import type { z } from "zod";
import type { UseCaseDeps } from "@/application/ports";
import { type RevisionActionInput, revisionActionSchema } from "@/shared/contracts";
import {
  type IdRouteContext,
  handleApiRequest,
  parseIdParam,
  parseJsonBody,
  parseOptionalJsonBody,
  parseSearchParams,
} from "./http";

export function createCollectionHandlers<
  TQuerySchema extends z.ZodType,
  TCreateSchema extends z.ZodType,
  TListItem,
  TCreated,
>(config: {
  readonly querySchema: TQuerySchema;
  readonly list: (
    deps: UseCaseDeps,
    userId: string,
    query: z.output<TQuerySchema>,
  ) => Promise<readonly TListItem[]>;
  readonly createSchema: TCreateSchema;
  readonly create: (
    deps: UseCaseDeps,
    userId: string,
    input: z.output<TCreateSchema>,
  ) => Promise<TCreated>;
}) {
  async function GET(request: Request): Promise<NextResponse> {
    return handleApiRequest(request, async ({ auth, deps }) => {
      const query = parseSearchParams(request, config.querySchema);
      const items = await config.list(deps, auth.userId, query);
      return {
        data: items,
        meta: { count: items.length },
      };
    });
  }

  async function POST(request: Request): Promise<NextResponse> {
    return handleApiRequest(request, async ({ auth, deps }) => {
      const body = await parseJsonBody(request, config.createSchema);
      const created = await config.create(deps, auth.userId, body);
      return {
        data: created,
        status: 201,
      };
    });
  }

  return { GET, POST };
}

export function createItemHandlers<
  TUpdateSchema extends z.ZodType,
  TGetItem,
  TUpdated,
  TDeleted,
>(config: {
  readonly idLabel?: string;
  readonly get: (
    deps: UseCaseDeps,
    userId: string,
    id: string,
  ) => Promise<TGetItem>;
  readonly updateSchema: TUpdateSchema;
  readonly update: (
    deps: UseCaseDeps,
    userId: string,
    id: string,
    input: z.output<TUpdateSchema>,
  ) => Promise<TUpdated>;
  readonly softDelete: (
    deps: UseCaseDeps,
    userId: string,
    id: string,
    input?: RevisionActionInput,
  ) => Promise<TDeleted>;
}) {
  const idLabel = config.idLabel ?? "id";

  async function GET(
    request: Request,
    context: IdRouteContext,
  ): Promise<NextResponse> {
    return handleApiRequest(request, async ({ auth, deps }) => {
      const id = await parseIdParam(context, idLabel);
      const item = await config.get(deps, auth.userId, id);
      return { data: item };
    });
  }

  async function PATCH(
    request: Request,
    context: IdRouteContext,
  ): Promise<NextResponse> {
    return handleApiRequest(request, async ({ auth, deps }) => {
      const id = await parseIdParam(context, idLabel);
      const body = await parseJsonBody(request, config.updateSchema);
      const updated = await config.update(deps, auth.userId, id, body);
      return { data: updated };
    });
  }

  async function DELETE(
    request: Request,
    context: IdRouteContext,
  ): Promise<NextResponse> {
    return handleApiRequest(request, async ({ auth, deps }) => {
      const id = await parseIdParam(context, idLabel);
      const body = await parseOptionalJsonBody(request, revisionActionSchema);
      const deleted = await config.softDelete(deps, auth.userId, id, body);
      return { data: deleted };
    });
  }

  return { GET, PATCH, DELETE };
}

export function createRevisionActionHandler<TResult>(config: {
  readonly idLabel?: string;
  readonly action: (
    deps: UseCaseDeps,
    userId: string,
    id: string,
    input?: RevisionActionInput,
  ) => Promise<TResult>;
}) {
  const idLabel = config.idLabel ?? "id";

  return async function POST(
    request: Request,
    context: IdRouteContext,
  ): Promise<NextResponse> {
    return handleApiRequest(request, async ({ auth, deps }) => {
      const id = await parseIdParam(context, idLabel);
      const body = await parseOptionalJsonBody(request, revisionActionSchema);
      const result = await config.action(deps, auth.userId, id, body);
      return { data: result };
    });
  };
}
