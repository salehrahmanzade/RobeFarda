import { createRoadmap, listRoadmaps } from "@/application/use-cases";
import { createRoadmapSchema, roadmapQuerySchema } from "@/shared/contracts";
import { createCollectionHandlers } from "../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, POST } = createCollectionHandlers({
  querySchema: roadmapQuerySchema,
  list: listRoadmaps,
  createSchema: createRoadmapSchema,
  create: createRoadmap,
});
