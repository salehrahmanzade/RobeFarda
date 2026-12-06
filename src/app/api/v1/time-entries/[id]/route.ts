import { applyTimeEntryAction, softDeleteTimeEntry } from "@/application/use-cases";
import { revisionActionSchema, timeEntryActionSchema } from "@/shared/contracts";
import { handleApiRequest, parseIdParam, parseJsonBody, parseOptionalJsonBody, type IdRouteContext } from "../../_lib/http";

export function DELETE(request: Request, context: IdRouteContext) {
  return handleApiRequest(request, async ({ auth, deps }) => ({
    data: await softDeleteTimeEntry(deps, auth.userId, await parseIdParam(context), await parseOptionalJsonBody(request, revisionActionSchema)),
  }));
}

export function PATCH(request: Request, context: IdRouteContext) {
  return handleApiRequest(request, async ({ auth, deps }) => ({
    data: await applyTimeEntryAction(deps, auth.userId, await parseIdParam(context), await parseJsonBody(request, timeEntryActionSchema)),
  }));
}
