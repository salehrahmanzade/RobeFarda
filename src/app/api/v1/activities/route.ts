import { createActivity, listActivities } from "@/application/use-cases";
import { activityQuerySchema, createActivitySchema } from "@/shared/contracts";
import { createCollectionHandlers } from "../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, POST } = createCollectionHandlers({
  querySchema: activityQuerySchema,
  list: listActivities,
  createSchema: createActivitySchema,
  create: createActivity,
});
