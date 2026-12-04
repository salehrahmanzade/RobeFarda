import { getNote, softDeleteNote, updateNote } from "@/application/use-cases";
import { updateNoteSchema } from "@/shared/contracts";
import { createItemHandlers } from "../../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, PATCH, DELETE } = createItemHandlers({
  idLabel: "noteId",
  get: getNote,
  updateSchema: updateNoteSchema,
  update: updateNote,
  softDelete: softDeleteNote,
});
