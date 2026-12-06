import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { activities } from "./activities";
import { appUsers } from "./core";

export const timeBlocks = pgTable(
  "time_blocks",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    activityId: uuid("activity_id"),
    title: varchar("title", { length: 200 }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    isAllDay: boolean("is_all_day").notNull().default(false),
    timezone: varchar("timezone", { length: 64 }).notNull(),
    state: varchar("state", { length: 20 }).notNull().default("planned"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_time_blocks_user_id_id").on(t.userId, t.id),
    foreignKey({
      name: "fk_time_blocks_user_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    check("chk_time_blocks_state", sql`${t.state} IN ('planned', 'cancelled')`),
    check("chk_time_blocks_ends_after_starts", sql`${t.endsAt} > ${t.startsAt}`),
    check(
      "chk_time_blocks_activity_or_title",
      sql`${t.activityId} IS NOT NULL OR ${t.title} IS NOT NULL`,
    ),
    index("ix_time_blocks_range")
      .on(t.userId, t.startsAt, t.endsAt)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const timeEntries = pgTable(
  "time_entries",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    entryKind: varchar("entry_kind", { length: 16 }).notNull().default("manual"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    durationSeconds: integer("duration_seconds").notNull(),
    targetDurationSeconds: integer("target_duration_seconds"),
    focusStatus: varchar("focus_status", { length: 16 }),
    distractionCount: integer("distraction_count").notNull().default(0),
    note: text("note"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    foreignKey({
      name: "fk_time_entries_user_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    check(
      "chk_time_entries_kind",
      sql`${t.entryKind} IN ('manual', 'timer', 'focus_session')`,
    ),
    check("chk_time_entries_duration", sql`${t.durationSeconds} >= 0`),
    check(
      "chk_time_entries_target_duration",
      sql`${t.targetDurationSeconds} IS NULL OR ${t.targetDurationSeconds} > 0`,
    ),
    check(
      "chk_time_entries_focus_status",
      sql`${t.focusStatus} IS NULL OR ${t.focusStatus} IN ('completed', 'abandoned')`,
    ),
    check("chk_time_entries_distraction_count", sql`${t.distractionCount} >= 0`),
    check(
      "chk_time_entries_ended_after_started",
      sql`${t.endedAt} IS NULL OR ${t.startedAt} IS NULL OR ${t.endedAt} >= ${t.startedAt}`,
    ),
    uniqueIndex("uq_time_entries_running_user").on(t.userId).where(
      sql`${t.deletedAt} IS NULL AND ${t.startedAt} IS NOT NULL AND ${t.endedAt} IS NULL AND ${t.entryKind} IN ('timer', 'focus_session')`,
    ),
    index("ix_time_entries_history").on(t.userId, t.createdAt, t.id).where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const calendarConnections = pgTable(
  "calendar_connections",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    provider: varchar("provider", { length: 32 }).notNull(),
    externalAccountId: varchar("external_account_id", { length: 200 }).notNull(),
    accountEmail: text("account_email"),
    encryptedCredentials: text("encrypted_credentials").notNull(),
    syncDirection: varchar("sync_direction", { length: 16 }).notNull().default("one_way_in"),
    syncToken: text("sync_token"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("uq_calendar_connections_user_id_id").on(t.userId, t.id),
    unique("uq_calendar_connections_provider_acct").on(
      t.userId,
      t.provider,
      t.externalAccountId,
    ),
    check(
      "chk_cal_conn_provider",
      sql`${t.provider} IN ('google', 'microsoft', 'apple', 'caldav')`,
    ),
    check(
      "chk_cal_conn_sync_direction",
      sql`${t.syncDirection} IN ('one_way_in', 'one_way_out', 'two_way')`,
    ),
    check("chk_cal_conn_status", sql`${t.status} IN ('active', 'paused', 'error', 'revoked')`),
  ],
);

export const externalCalendarEvents = pgTable(
  "external_calendar_events",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    connectionId: uuid("connection_id").notNull(),
    provider: varchar("provider", { length: 32 }).notNull(),
    externalCalendarId: varchar("external_calendar_id", { length: 200 }).notNull(),
    externalEventId: varchar("external_event_id", { length: 255 }).notNull(),
    etag: varchar("etag", { length: 255 }),
    localEntityType: varchar("local_entity_type", { length: 32 }),
    localEntityId: uuid("local_entity_id"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }).notNull().defaultNow(),
    rawMetadata: jsonb("raw_metadata").$type<Record<string, unknown>>(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("uq_ext_cal_events_conn_event").on(t.connectionId, t.externalEventId),
    foreignKey({
      name: "fk_ext_cal_events_user_conn",
      columns: [t.userId, t.connectionId],
      foreignColumns: [calendarConnections.userId, calendarConnections.id],
    }).onDelete("restrict"),
    check(
      "chk_ext_cal_events_local_type",
      sql`${t.localEntityType} IS NULL OR ${t.localEntityType} IN ('time_block', 'activity')`,
    ),
  ],
);
