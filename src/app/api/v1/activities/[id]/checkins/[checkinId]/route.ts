import type { NextResponse } from "next/server";
import { deleteHabitCheckin } from "@/application/use-cases";
import { deleteHabitCheckinSchema } from "@/shared/contracts";
import {
  handleApiRequest,
  parseOptionalJsonBody,
  parseUuidParam,
} from "../../../../_lib/http";

export const dynamic = "force-dynamic";

interface HabitCheckinRouteContext {
  readonly params: Promise<{
    readonly id: string;
    readonly checkinId: string;
  }>;
}

export async function DELETE(
  request: Request,
  context: HabitCheckinRouteContext,
): Promise<NextResponse> {
  return handleApiRequest(request, async ({ auth, deps }) => {
    const params = await context.params;
    const activityId = parseUuidParam(params.id, "activityId");
    const checkinId = parseUuidParam(params.checkinId, "checkinId");
    const body = await parseOptionalJsonBody(request, deleteHabitCheckinSchema);
    const deleted = await deleteHabitCheckin(
      deps,
      auth.userId,
      activityId,
      checkinId,
      body,
      auth.timezone,
    );
    return { data: deleted };
  });
}
