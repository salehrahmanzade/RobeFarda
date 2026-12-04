import { unarchiveRoadmap } from "@/application/use-cases";
import { createRevisionActionHandler } from "../../../_lib/crud";

export const dynamic = "force-dynamic";

export const POST = createRevisionActionHandler({
  idLabel: "roadmapId",
  action: unarchiveRoadmap,
});
