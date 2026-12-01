import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { activities } from "./activities";
import { appUsers } from "./core";

export const notes = pgTable(
  "notes",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 240 }),
    content: text("content").notNull().default(""),
    noteKind: varchar("note_kind", { length: 16 }).notNull().default("note"),
    isPinned: boolean("is_pinned").notNull().default(false),
    color: varchar("color", { length: 32 }),
    sortKey: varchar("sort_key", { length: 64 }).notNull().default("a0"),
    convertedActivityId: uuid("converted_activity_id"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_notes_user_id_id").on(t.userId, t.id),
    foreignKey({
      name: "fk_notes_user_converted_activity",
      columns: [t.userId, t.convertedActivityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    check("chk_notes_kind", sql`${t.noteKind} IN ('note', 'idea', 'journal', 'inbox')`),
    index("ix_notes_active")
      .on(t.userId, sql`${t.isPinned} DESC`, sql`${t.updatedAt} DESC`)
      .where(sql`${t.deletedAt} IS NULL AND ${t.archivedAt} IS NULL`),
  ],
);
