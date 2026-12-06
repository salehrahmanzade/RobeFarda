import type { NextResponse } from "next/server";
import {
  getRecurringGroup,
  softDeleteRecurringGroup,
} from "@/application/use-cases";
import { revisionActionSchema } from "@/shared/contracts";
import {
  type IdRouteContext,
  handleApiRequest,
  parseIdParam,
  parseOptionalJsonBody,
} from "../../_lib/http";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const id = await parseIdParam(context, "recurringGroupId");
    const group = await getRecurringGroup(deps, auth.userId, id);
    return { data: group };
  });
}

export async function DELETE(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const id = await parseIdParam(context, "recurringGroupId");
    const body = await parseOptionalJsonBody(request, revisionActionSchema);
    const deleted = await softDeleteRecurringGroup(deps, auth.userId, id, body);
    return { data: deleted };
  });
}
