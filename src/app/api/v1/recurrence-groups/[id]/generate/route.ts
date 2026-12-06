import type { NextResponse } from "next/server";
import { generateRecurringOccurrences } from "@/application/use-cases";
import { generateRecurringOccurrencesSchema } from "@/shared/contracts";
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
    const id = await parseIdParam(context, "recurringGroupId");
    const body = await parseOptionalJsonBody(
      request,
      generateRecurringOccurrencesSchema,
    );
    const result = await generateRecurringOccurrences(
      deps,
      auth.userId,
      id,
      body ?? {},
    );
    return { data: result };
  });
}
