import { archiveMilestone } from "@/application/use-cases";
import { createRevisionActionHandler } from "../../../_lib/crud";

export const dynamic = "force-dynamic";

export const POST = createRevisionActionHandler({
  idLabel: "milestoneId",
  action: archiveMilestone,
});
