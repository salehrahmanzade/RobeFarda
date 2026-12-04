import { createLifeArea, listLifeAreas } from "@/application/use-cases";
import { createLifeAreaSchema, lifeAreaQuerySchema } from "@/shared/contracts";
import { createCollectionHandlers } from "../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, POST } = createCollectionHandlers({
  querySchema: lifeAreaQuerySchema,
  list: listLifeAreas,
  createSchema: createLifeAreaSchema,
  create: createLifeArea,
});
