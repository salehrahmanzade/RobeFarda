import { z } from "zod";
import {
  baseServerRevisionSchema,
  colorSchema,
  listQuerySchema,
  serverRevisionSchema,
  sortKeySchema,
  uuidSchema,
} from "./common";

export const createLifeAreaSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(10000).nullable().optional(),
  color: colorSchema.nullable().optional(),
  icon: z.string().trim().min(1).max(64).nullable().optional(),
  sortKey: sortKeySchema.optional(),
});

export const updateLifeAreaSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().max(10000).nullable().optional(),
  color: colorSchema.nullable().optional(),
  icon: z.string().trim().min(1).max(64).nullable().optional(),
  sortKey: sortKeySchema.optional(),
  baseServerRevision: baseServerRevisionSchema,
});

export const lifeAreaQuerySchema = listQuerySchema;

export const lifeAreaDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  name: z.string(),
  description: z.string().nullable(),
  isSystem: z.boolean(),
  sortKey: z.string(),
  color: z.string().nullable(),
  icon: z.string().nullable(),
  archivedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

export const createTagSchema = z.object({
  name: z.string().trim().min(1).max(80),
  color: colorSchema.nullable().optional(),
});

export const updateTagSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  color: colorSchema.nullable().optional(),
  baseServerRevision: baseServerRevisionSchema,
});

export const tagQuerySchema = listQuerySchema;

export const tagDtoSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  name: z.string(),
  color: z.string().nullable(),
  deletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  clientModifiedAt: z.date().nullable(),
  serverRevision: serverRevisionSchema,
});

export type CreateLifeAreaInput = z.input<typeof createLifeAreaSchema>;
export type CreateLifeAreaDto = z.infer<typeof createLifeAreaSchema>;
export type UpdateLifeAreaInput = z.input<typeof updateLifeAreaSchema>;
export type UpdateLifeAreaDto = z.infer<typeof updateLifeAreaSchema>;
export type LifeAreaQuery = z.infer<typeof lifeAreaQuerySchema>;
export type LifeAreaDto = z.infer<typeof lifeAreaDtoSchema>;

export type CreateTagInput = z.input<typeof createTagSchema>;
export type CreateTagDto = z.infer<typeof createTagSchema>;
export type UpdateTagInput = z.input<typeof updateTagSchema>;
export type UpdateTagDto = z.infer<typeof updateTagSchema>;
export type TagQuery = z.infer<typeof tagQuerySchema>;
export type TagDto = z.infer<typeof tagDtoSchema>;
