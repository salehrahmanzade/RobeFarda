import { createTimeBlock } from "@/application/use-cases";
import { createTimeBlockSchema } from "@/shared/contracts";
import { handleApiRequest, parseJsonBody } from "../_lib/http";

export function POST(request: Request) {
  return handleApiRequest(request, async ({ auth, deps }) => ({
    data: await createTimeBlock(deps, auth.userId, await parseJsonBody(request, createTimeBlockSchema)),
    status: 201,
  }));
}
