import {
  getVision,
  softDeleteVision,
  updateVision,
} from "@/application/use-cases";
import { updateVisionSchema } from "@/shared/contracts";
import { createItemHandlers } from "../../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, PATCH, DELETE } = createItemHandlers({
  idLabel: "visionId",
  get: getVision,
  updateSchema: updateVisionSchema,
  update: updateVision,
  softDelete: softDeleteVision,
});
