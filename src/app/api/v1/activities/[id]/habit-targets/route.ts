import { listHabitTargets } from "@/application/use-cases";
import { handleApiRequest, parseIdParam, type IdRouteContext } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export function GET(request: Request, context: IdRouteContext) {
  return handleApiRequest(request, async ({ auth, deps }) => ({
    data: await listHabitTargets(deps, auth.userId, await parseIdParam(context)),
  }));
}
