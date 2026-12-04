import { createGoal, listGoals } from "@/application/use-cases";
import { createGoalSchema, goalQuerySchema } from "@/shared/contracts";
import { createCollectionHandlers } from "../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, POST } = createCollectionHandlers({
  querySchema: goalQuerySchema,
  list: listGoals,
  createSchema: createGoalSchema,
  create: createGoal,
});
