import {
  getRoadmap,
  softDeleteRoadmap,
  updateRoadmap,
} from "@/application/use-cases";
import { updateRoadmapSchema } from "@/shared/contracts";
import { createItemHandlers } from "../../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, PATCH, DELETE } = createItemHandlers({
  idLabel: "roadmapId",
  get: getRoadmap,
  updateSchema: updateRoadmapSchema,
  update: updateRoadmap,
  softDelete: softDeleteRoadmap,
});
