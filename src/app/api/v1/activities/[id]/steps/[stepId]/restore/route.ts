import type { NextResponse } from "next/server";
import { restoreActivityStep } from "@/application/use-cases";
import { revisionActionSchema } from "@/shared/contracts";
import {
  type ActivityStepRouteContext,
  handleApiRequest,
  parseOptionalJsonBody,
  parseUuidParam,
} from "../../../../../_lib/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: ActivityStepRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const params = await context.params;
    parseUuidParam(params.id, "activityId");
    const stepId = parseUuidParam(params.stepId, "stepId");
    const body = await parseOptionalJsonBody(request, revisionActionSchema);
    const restored = await restoreActivityStep(deps, auth.userId, stepId, body);
    return { data: restored };
  });
}
