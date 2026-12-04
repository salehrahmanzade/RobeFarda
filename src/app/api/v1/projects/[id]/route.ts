import {
  getProject,
  softDeleteProject,
  updateProject,
} from "@/application/use-cases";
import { updateProjectSchema } from "@/shared/contracts";
import { createItemHandlers } from "../../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, PATCH, DELETE } = createItemHandlers({
  idLabel: "projectId",
  get: getProject,
  updateSchema: updateProjectSchema,
  update: updateProject,
  softDelete: softDeleteProject,
});
