import { createVision, listVisions } from "@/application/use-cases";
import { createVisionSchema, visionQuerySchema } from "@/shared/contracts";
import { createCollectionHandlers } from "../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, POST } = createCollectionHandlers({
  querySchema: visionQuerySchema,
  list: listVisions,
  createSchema: createVisionSchema,
  create: createVision,
});
