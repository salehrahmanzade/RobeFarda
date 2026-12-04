import { createTag, listTags } from "@/application/use-cases";
import { createTagSchema, tagQuerySchema } from "@/shared/contracts";
import { createCollectionHandlers } from "../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, POST } = createCollectionHandlers({
  querySchema: tagQuerySchema,
  list: listTags,
  createSchema: createTagSchema,
  create: createTag,
});
