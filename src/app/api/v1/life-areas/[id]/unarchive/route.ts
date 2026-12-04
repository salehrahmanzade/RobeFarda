import { unarchiveLifeArea } from "@/application/use-cases";
import { createRevisionActionHandler } from "../../../_lib/crud";

export const dynamic = "force-dynamic";

export const POST = createRevisionActionHandler({
  idLabel: "lifeAreaId",
  action: unarchiveLifeArea,
});
