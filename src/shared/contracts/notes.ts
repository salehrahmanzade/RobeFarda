import { z } from "zod";
import { activityTypeSchema } from "./activities";
import {
  baseServerRevisionSchema,
  colorSchema,
  isoDateSchema,
  listQuerySchema,
  serverRevisionSchema,
  sortKeySchema,
  uuidSchema,
} from "./common";

export const noteKindSchema = z.enum(["note", "idea", "journal", "inbox"]);

export const createNoteSchema = z.object({
  title: z.string().trim().max(240).nullable().optional(),
  content: z.string().max(100000).optional().default(""),
  noteKind: noteKindSchema.optional().default("note"),
  isPinned: z.boolean().optional().default(false),
  color: colorSchema.nullable().optional(),
  sortKey: sortKeySchema.optional(),
});

export const updateNoteSchema = z.object({
  title: z.string().trim().max(240).nullable().optional(),
  content: z.string().max(100000).optional(),
  noteKind: noteKindSchema.optional(),
  isPinned: z.boolean().optional(),
  color: colorSchema.nullable().optional(),
  sortKey: sortKeySchema.optional(),
  baseServerRevision: baseServerRevisionSchema,
});

export const noteQuerySchema = listQuerySchema.extend({
  noteKind: noteKindSchema.optional(),
  isPinned: z.boolean().optional(),
});

export const convertNoteToActivitySchema = z.object({
  type: activityTypeSchema.optional().default("todo"),
  title: z.string().trim().min(1).max(240).optional(),
  plannedForDate: isoDateSchema.nullable().optional(),
  isStarred: z.boolean().optional(),
  priority: z.number().int().min(0).max(3).optional(),
  baseServerRevision: baseServerRevisionSchema,
});

export const noteDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  title: z.string().nullable(),
  content: z.string(),
  noteKind: noteKindSchema,
  isPinned: z.boolean(),
  color: z.string().nullable(),
  sortKey: z.string(),
  convertedActivityId: uuidSchema.nullable(),
  archivedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

export type NoteKindDto = z.infer<typeof noteKindSchema>;
export type CreateNoteInput = z.input<typeof createNoteSchema>;
export type CreateNoteDto = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.input<typeof updateNoteSchema>;
export type UpdateNoteDto = z.infer<typeof updateNoteSchema>;
export type NoteQuery = z.infer<typeof noteQuerySchema>;
export type ConvertNoteToActivityInput = z.input<
  typeof convertNoteToActivitySchema
>;
export type ConvertNoteToActivityDto = z.infer<
  typeof convertNoteToActivitySchema
>;
export type NoteDto = z.infer<typeof noteDtoSchema>;
