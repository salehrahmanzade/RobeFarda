import {
  getLifeArea,
  softDeleteLifeArea,
  updateLifeArea,
} from "@/application/use-cases";
import { updateLifeAreaSchema } from "@/shared/contracts";
import { createItemHandlers } from "../../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, PATCH, DELETE } = createItemHandlers({
  idLabel: "lifeAreaId",
  get: getLifeArea,
  updateSchema: updateLifeAreaSchema,
  update: updateLifeArea,
  softDelete: softDeleteLifeArea,
});
