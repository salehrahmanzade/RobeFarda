import { getPlanner } from "@/application/use-cases";
import { plannerQuerySchema } from "@/shared/contracts";
import { handleApiRequest, parseSearchParams } from "../_lib/http";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handleApiRequest(request, async ({ auth, deps }) => ({
    data: await getPlanner(deps, auth.userId, auth.timezone, parseSearchParams(request, plannerQuerySchema)),
  }));
}
