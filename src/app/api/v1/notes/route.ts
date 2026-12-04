import { createNote, listNotes } from "@/application/use-cases";
import { createNoteSchema, noteQuerySchema } from "@/shared/contracts";
import { createCollectionHandlers } from "../_lib/crud";

export const dynamic = "force-dynamic";

export const { GET, POST } = createCollectionHandlers({
  querySchema: noteQuerySchema,
  list: listNotes,
  createSchema: createNoteSchema,
  create: createNote,
});
