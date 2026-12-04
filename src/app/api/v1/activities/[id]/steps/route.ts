import type { NextResponse } from "next/server";
import { z } from "zod";
import { createActivityStep, listActivitySteps } from "@/application/use-cases";
import { createActivityStepSchema } from "@/shared/contracts";
import {
  type IdRouteContext,
  handleApiRequest,
  parseIdParam,
  parseJsonBody,
  parseSearchParams,
} from "../../../_lib/http";

export const dynamic = "force-dynamic";

const listActivityStepsQuerySchema = z.object({
  includeDeleted: z.boolean().optional().default(false),
});

export async function GET(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const activityId = await parseIdParam(context, "activityId");
    const query = parseSearchParams(request, listActivityStepsQuerySchema);
    const steps = await listActivitySteps(deps, auth.userId, activityId, query);
    return {
      data: steps,
      meta: { count: steps.length },
    };
  });
}

export async function POST(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const activityId = await parseIdParam(context, "activityId");
    const body = await parseJsonBody(request, createActivityStepSchema);
    const created = await createActivityStep(deps, auth.userId, activityId, body);
    return {
      data: created,
      status: 201,
    };
  });
}
