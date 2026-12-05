import type { NextResponse } from "next/server";
import { listHabitsOverview } from "@/application/use-cases";
import { habitOverviewQuerySchema } from "@/shared/contracts";
import { handleApiRequest, parseSearchParams } from "../../_lib/http";

export const dynamic = "force-dynamic";

const OVERVIEW_NUMBER_KEYS = new Set(["days"]);

export async function GET(request: Request): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const query = parseSearchParams(request, habitOverviewQuerySchema, {
      numberKeys: OVERVIEW_NUMBER_KEYS,
    });
    const overviews = await listHabitsOverview(
      deps,
      auth.userId,
      query,
      auth.timezone,
    );
    return {
      data: overviews,
      meta: { count: overviews.length },
    };
  });
}
