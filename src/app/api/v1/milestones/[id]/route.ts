import {
  getMilestone,
  softDeleteMilestone,
  updateMilestone,
} from "@/application/use-cases";
import { updateMilestoneSchema } from "@/shared/contracts";
import { createItemHandlers } from "../../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, PATCH, DELETE } = createItemHandlers({
  idLabel: "milestoneId",
  get: getMilestone,
  updateSchema: updateMilestoneSchema,
  update: updateMilestone,
  softDelete: softDeleteMilestone,
});
