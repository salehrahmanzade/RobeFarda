import { listRelationBatch } from "@/application/use-cases/relations";
import { relationBatchSchema } from "@/shared/contracts/relations";
import { handleApiRequest, parseJsonBody } from "../../_lib/http";

export function POST(request: Request) {
  return handleApiRequest(request, async ({ auth, deps }) => ({
    data: await listRelationBatch(deps, auth.userId, await parseJsonBody(request, relationBatchSchema)),
  }));
}
