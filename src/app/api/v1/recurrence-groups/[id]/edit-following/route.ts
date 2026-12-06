import type { NextResponse } from "next/server";
import { editRecurringFollowing } from "@/application/use-cases";
import { editRecurringFollowingSchema } from "@/shared/contracts";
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
    const id = await parseIdParam(context, "recurringGroupId");
    const body = await parseJsonBody(request, editRecurringFollowingSchema);
    const result = await editRecurringFollowing(deps, auth.userId, id, body);
    return { data: result };
  });
}
