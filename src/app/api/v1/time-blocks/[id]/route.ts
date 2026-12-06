import { getTimeBlock, softDeleteTimeBlock, updateTimeBlock } from "@/application/use-cases";
import { updateTimeBlockSchema } from "@/shared/contracts";
import { createItemHandlers } from "../../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, PATCH, DELETE } = createItemHandlers({
  get: getTimeBlock,
  updateSchema: updateTimeBlockSchema,
  update: updateTimeBlock,
  softDelete: softDeleteTimeBlock,
});
