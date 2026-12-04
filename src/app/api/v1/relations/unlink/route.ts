import type { NextResponse } from "next/server";
import { unlinkRelation } from "@/application/use-cases";
import { unlinkRelationSchema } from "@/shared/contracts";
import { handleApiRequest, parseJsonBody } from "../../_lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const body = await parseJsonBody(request, unlinkRelationSchema);
    const unlinked = await unlinkRelation(deps, auth.userId, body);
    return { data: unlinked };
  });
}
