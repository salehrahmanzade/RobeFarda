import { getHabitReport } from "@/application/use-cases";
import { habitReportQuerySchema } from "@/shared/contracts";
import { handleApiRequest, parseIdParam, parseSearchParams, type IdRouteContext } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export function GET(request: Request, context: IdRouteContext) {
  return handleApiRequest(request, async ({ auth, deps }) => ({
    data: await getHabitReport(deps, auth.userId, await parseIdParam(context),
      parseSearchParams(request, habitReportQuerySchema), auth.timezone),
  }));
}
