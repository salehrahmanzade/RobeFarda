import { createRecurringGroup, listRecurringGroups } from "@/application/use-cases";
import {
  createRecurringGroupSchema,
  listRecurringGroupsQuerySchema,
} from "@/shared/contracts";
import { createCollectionHandlers } from "../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, POST } = createCollectionHandlers({
  querySchema: listRecurringGroupsQuerySchema,
  list: listRecurringGroups,
  createSchema: createRecurringGroupSchema,
  create: createRecurringGroup,
});
