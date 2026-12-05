import type { NextResponse } from "next/server";
import { listHabitCheckins, recordHabitCheckin } from "@/application/use-cases";
import {
  listHabitCheckinsQuerySchema,
  recordHabitCheckinSchema,
} from "@/shared/contracts";
import {
  type IdRouteContext,
  handleApiRequest,
  parseIdParam,
  parseJsonBody,
  parseSearchParams,
} from "../../../_lib/http";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const activityId = await parseIdParam(context, "activityId");
    const query = parseSearchParams(request, listHabitCheckinsQuerySchema);
    const result = await listHabitCheckins(
      deps,
      auth.userId,
      activityId,
      query,
      auth.timezone,
    );
    return {
      data: result,
      meta: { count: result.checkins.length },
    };
  });
}

export async function POST(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const activityId = await parseIdParam(context, "activityId");
    const body = await parseJsonBody(request, recordHabitCheckinSchema);
    const result = await recordHabitCheckin(
      deps,
      auth.userId,
      activityId,
      body,
      auth.timezone,
    );
    return {
      data: result,
      status: 200,
    };
  });
}
