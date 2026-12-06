import { createTimeEntry, listTimeEntries } from "@/application/use-cases";
import { createTimeEntrySchema, timeEntryQuerySchema } from "@/shared/contracts";
import { handleApiRequest, parseJsonBody, parseSearchParams } from "../_lib/http";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handleApiRequest(request, async ({ auth, deps }) => ({
    data: await listTimeEntries(deps, auth.userId, parseSearchParams(request, timeEntryQuerySchema)),
  }));
}

export function POST(request: Request) {
  return handleApiRequest(request, async ({ auth, deps }) => ({
    data: await createTimeEntry(deps, auth.userId, await parseJsonBody(request, createTimeEntrySchema)),
    status: 201,
  }));
}
