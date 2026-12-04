import type { NextResponse } from "next/server";
import { convertActivityType } from "@/application/use-cases";
import { convertActivityTypeSchema } from "@/shared/contracts";
import {
  type IdRouteContext,
  handleApiRequest,
  parseIdParam,
  parseJsonBody,
} from "../../../_lib/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const activityId = await parseIdParam(context, "activityId");
    const body = await parseJsonBody(request, convertActivityTypeSchema);
    const result = await convertActivityType(deps, auth.userId, activityId, body);
    return { data: result };
  });
}
