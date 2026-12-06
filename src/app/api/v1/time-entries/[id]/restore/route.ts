import { restoreTimeEntry } from "@/application/use-cases";
import { createRevisionActionHandler } from "../../../_lib/crud";

export const POST = createRevisionActionHandler({ action: restoreTimeEntry });
