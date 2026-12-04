import { createMilestone, listMilestones } from "@/application/use-cases";
import { createMilestoneSchema, milestoneQuerySchema } from "@/shared/contracts";
import { createCollectionHandlers } from "../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, POST } = createCollectionHandlers({
  querySchema: milestoneQuerySchema,
  list: listMilestones,
  createSchema: createMilestoneSchema,
  create: createMilestone,
});
