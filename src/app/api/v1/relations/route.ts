import type { NextResponse } from "next/server";
import { z } from "zod";
import { listRelations } from "@/application/use-cases";
import { relationKindSchema, uuidSchema } from "@/shared/contracts";
import { handleApiRequest, parseSearchParams } from "../_lib/http";

export const dynamic = "force-dynamic";

const listRelationsQuerySchema = z.object({
  relationKind: relationKindSchema,
  sourceId: uuidSchema.optional(),
  targetId: uuidSchema.optional(),
  includeDeleted: z.boolean().optional().default(false),
});

export async function GET(request: Request): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const query = parseSearchParams(request, listRelationsQuerySchema);
    const links = await listRelations(deps, auth.userId, query);
    return {
      data: links,
      meta: { count: links.length },
    };
  });
}
