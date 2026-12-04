import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const appUsers = pgTable(
  "app_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").unique("uq_app_users_email"),
    passwordHash: text("password_hash"),
    displayName: varchar("display_name", { length: 120 }),
    timezone: varchar("timezone", { length: 64 }).notNull().default("Asia/Tehran"),
    locale: varchar("locale", { length: 16 }).notNull().default("fa-IR"),
    calendarPreference: varchar("calendar_preference", { length: 16 }).notNull().default("jalali"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_app_users_calendar_preference",
      sql`${t.calendarPreference} IN ('gregorian', 'jalali')`,
    ),
  ],
);

export const lifeAreas = pgTable(
  "life_areas",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    isSystem: boolean("is_system").notNull().default(false),
    sortKey: varchar("sort_key", { length: 64 }).notNull().default("a0"),
    color: varchar("color", { length: 32 }),
    icon: varchar("icon", { length: 64 }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_life_areas_user_id_id").on(t.userId, t.id),
    uniqueIndex("uq_life_area_active_name")
      .on(t.userId, sql`lower(${t.name})`)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 80 }).notNull(),
    color: varchar("color", { length: 32 }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_tags_user_id_id").on(t.userId, t.id),
    uniqueIndex("uq_tag_active_name")
      .on(t.userId, sql`lower(${t.name})`)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);
