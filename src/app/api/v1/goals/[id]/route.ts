import { getGoal, softDeleteGoal, updateGoal } from "@/application/use-cases";
import { updateGoalSchema } from "@/shared/contracts";
import { createItemHandlers } from "../../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, PATCH, DELETE } = createItemHandlers({
  idLabel: "goalId",
  get: getGoal,
  updateSchema: updateGoalSchema,
  update: updateGoal,
  softDelete: softDeleteGoal,
});
