import {
  getActivity,
  softDeleteActivity,
  updateActivity,
} from "@/application/use-cases";
import { updateActivitySchema } from "@/shared/contracts";
import { createItemHandlers } from "../../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, PATCH, DELETE } = createItemHandlers({
  idLabel: "activityId",
  get: getActivity,
  updateSchema: updateActivitySchema,
  update: updateActivity,
  softDelete: softDeleteActivity,
});
