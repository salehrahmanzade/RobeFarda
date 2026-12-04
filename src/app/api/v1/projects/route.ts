import { createProject, listProjects } from "@/application/use-cases";
import { createProjectSchema, projectQuerySchema } from "@/shared/contracts";
import { createCollectionHandlers } from "../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, POST } = createCollectionHandlers({
  querySchema: projectQuerySchema,
  list: listProjects,
  createSchema: createProjectSchema,
  create: createProject,
});
