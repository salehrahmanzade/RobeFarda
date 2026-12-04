import type { NextResponse } from "next/server";
import { linkRelation } from "@/application/use-cases";
import { linkRelationSchema } from "@/shared/contracts";
import { handleApiRequest, parseJsonBody } from "../../_lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const body = await parseJsonBody(request, linkRelationSchema);
    const linked = await linkRelation(deps, auth.userId, body);
    return { data: linked };
  });
}
