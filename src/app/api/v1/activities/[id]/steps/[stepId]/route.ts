import type { NextResponse } from "next/server";
import {
  softDeleteActivityStep,
  updateActivityStep,
} from "@/application/use-cases";
import {
  revisionActionSchema,
  updateActivityStepSchema,
} from "@/shared/contracts";
import {
  type ActivityStepRouteContext,
  handleApiRequest,
  parseJsonBody,
  parseOptionalJsonBody,
  parseUuidParam,
} from "../../../../_lib/http";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: ActivityStepRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const params = await context.params;
    parseUuidParam(params.id, "activityId");
    const stepId = parseUuidParam(params.stepId, "stepId");
    const body = await parseJsonBody(request, updateActivityStepSchema);
    const updated = await updateActivityStep(deps, auth.userId, stepId, body);
    return { data: updated };
  });
}

export async function DELETE(
  request: Request,
  context: ActivityStepRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const params = await context.params;
    parseUuidParam(params.id, "activityId");
    const stepId = parseUuidParam(params.stepId, "stepId");
    const body = await parseOptionalJsonBody(request, revisionActionSchema);
    const deleted = await softDeleteActivityStep(deps, auth.userId, stepId, body);
    return { data: deleted };
  });
}
