import type { NextResponse } from "next/server";
import { convertNoteToActivity } from "@/application/use-cases";
import { convertNoteToActivitySchema } from "@/shared/contracts";
import {
  type IdRouteContext,
  handleApiRequest,
  parseIdParam,
  parseOptionalJsonBody,
} from "../../../_lib/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const noteId = await parseIdParam(context, "noteId");
    const body = await parseOptionalJsonBody(request, convertNoteToActivitySchema);
    const result = await convertNoteToActivity(deps, auth.userId, noteId, body);
    return { data: result };
  });
}
