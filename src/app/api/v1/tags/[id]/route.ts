import { getTag, softDeleteTag, updateTag } from "@/application/use-cases";
import { updateTagSchema } from "@/shared/contracts";
import { createItemHandlers } from "../../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, PATCH, DELETE } = createItemHandlers({
  idLabel: "tagId",
  get: getTag,
  updateSchema: updateTagSchema,
  update: updateTag,
  softDelete: softDeleteTag,
});
