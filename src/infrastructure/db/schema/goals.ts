import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  foreignKey,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { appUsers } from "./core";

export const visions = pgTable(
  "visions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    imageAttachmentId: uuid("image_attachment_id"),
    externalUrl: text("external_url"),
    sortKey: varchar("sort_key", { length: 64 }).notNull().default("a0"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [unique("uq_visions_user_id_id").on(t.userId, t.id)],
);

export const goals = pgTable(
  "goals",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    why: text("why"),
    imageAttachmentId: uuid("image_attachment_id"),
    startAt: timestamp("start_at", { withTimezone: true }),
    targetAt: timestamp("target_at", { withTimezone: true }),
    progressMode: varchar("progress_mode", { length: 24 }).notNull().default("automatic"),
    manualProgress: numeric("manual_progress", { precision: 5, scale: 2 }),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    sortKey: varchar("sort_key", { length: 64 }).notNull().default("a0"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_goals_user_id_id").on(t.userId, t.id),
    check(
      "chk_goals_progress_mode",
      sql`${t.progressMode} IN ('manual', 'automatic', 'weighted_automatic')`,
    ),
    check(
      "chk_goals_manual_progress",
      sql`${t.manualProgress} IS NULL OR ${t.manualProgress} BETWEEN 0 AND 100`,
    ),
    check(
      "chk_goals_status",
      sql`${t.status} IN ('active', 'on_hold', 'completed', 'cancelled')`,
    ),
  ],
);

export const roadmaps = pgTable(
  "roadmaps",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    goalId: uuid("goal_id").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    sortKey: varchar("sort_key", { length: 64 }).notNull().default("a0"),
    weight: numeric("weight", { precision: 7, scale: 4 }),
    progressMode: varchar("progress_mode", { length: 24 }).notNull().default("automatic"),
    manualProgress: numeric("manual_progress", { precision: 5, scale: 2 }),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    startAt: timestamp("start_at", { withTimezone: true }),
    targetAt: timestamp("target_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_roadmaps_user_id_id").on(t.userId, t.id),
    foreignKey({
      name: "fk_roadmaps_user_goal",
      columns: [t.userId, t.goalId],
      foreignColumns: [goals.userId, goals.id],
    }).onDelete("restrict"),
    check("chk_roadmaps_weight", sql`${t.weight} IS NULL OR ${t.weight} > 0`),
    check(
      "chk_roadmaps_progress_mode",
      sql`${t.progressMode} IN ('manual', 'automatic', 'weighted_automatic')`,
    ),
    check(
      "chk_roadmaps_manual_progress",
      sql`${t.manualProgress} IS NULL OR ${t.manualProgress} BETWEEN 0 AND 100`,
    ),
    check(
      "chk_roadmaps_status",
      sql`${t.status} IN ('active', 'on_hold', 'completed', 'cancelled')`,
    ),
  ],
);

export const milestones = pgTable(
  "milestones",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    roadmapId: uuid("roadmap_id").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    sortKey: varchar("sort_key", { length: 64 }).notNull().default("a0"),
    weight: numeric("weight", { precision: 7, scale: 4 }),
    completionMode: varchar("completion_mode", { length: 24 }).notNull().default("automatic"),
    manualProgress: numeric("manual_progress", { precision: 5, scale: 2 }),
    manualWeight: numeric("manual_weight", { precision: 5, scale: 2 }),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    targetAt: timestamp("target_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_milestones_user_id_id").on(t.userId, t.id),
    foreignKey({
      name: "fk_milestones_user_roadmap",
      columns: [t.userId, t.roadmapId],
      foreignColumns: [roadmaps.userId, roadmaps.id],
    }).onDelete("restrict"),
    check("chk_milestones_weight", sql`${t.weight} IS NULL OR ${t.weight} > 0`),
    check(
      "chk_milestones_completion_mode",
      sql`${t.completionMode} IN ('manual', 'automatic', 'hybrid')`,
    ),
    check(
      "chk_milestones_manual_progress",
      sql`${t.manualProgress} IS NULL OR ${t.manualProgress} BETWEEN 0 AND 100`,
    ),
    check(
      "chk_milestones_manual_weight",
      sql`${t.manualWeight} IS NULL OR ${t.manualWeight} BETWEEN 0 AND 100`,
    ),
    check("chk_milestones_status", sql`${t.status} IN ('active', 'completed')`),
    check(
      "chk_milestones_hybrid_weight",
      sql`${t.completionMode} <> 'hybrid' OR ${t.manualWeight} IS NOT NULL`,
    ),
  ],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    startAt: timestamp("start_at", { withTimezone: true }),
    targetAt: timestamp("target_at", { withTimezone: true }),
    progressMode: varchar("progress_mode", { length: 24 }).notNull().default("automatic"),
    manualProgress: numeric("manual_progress", { precision: 5, scale: 2 }),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    sortKey: varchar("sort_key", { length: 64 }).notNull().default("a0"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_projects_user_id_id").on(t.userId, t.id),
    check(
      "chk_projects_progress_mode",
      sql`${t.progressMode} IN ('manual', 'automatic', 'weighted_automatic')`,
    ),
    check(
      "chk_projects_manual_progress",
      sql`${t.manualProgress} IS NULL OR ${t.manualProgress} BETWEEN 0 AND 100`,
    ),
    check(
      "chk_projects_status",
      sql`${t.status} IN ('active', 'on_hold', 'completed', 'cancelled')`,
    ),
  ],
);
