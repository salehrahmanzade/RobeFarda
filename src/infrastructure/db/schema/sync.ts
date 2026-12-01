import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  check,
  index,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { appUsers } from "./core";

export const syncOperations = pgTable(
  "sync_operations",
  {
    operationId: uuid("operation_id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    clientId: uuid("client_id").notNull(),
    entityType: varchar("entity_type", { length: 64 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    operationKind: varchar("operation_kind", { length: 32 }).notNull(),
    baseServerRevision: bigint("base_server_revision", { mode: "number" }),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverReceivedAt: timestamp("server_received_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resultRevision: bigint("result_revision", { mode: "number" }),
    resultPayload: jsonb("result_payload").$type<Record<string, unknown>>(),
    state: varchar("state", { length: 20 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("chk_sync_operations_state", sql`${t.state} IN ('accepted', 'conflict', 'rejected')`),
    index("ix_sync_ops_user_client").on(t.userId, t.clientId, sql`${t.createdAt} DESC`),
  ],
);

export const changeLog = pgTable(
  "change_log",
  {
    seq: bigserial("seq", { mode: "number" }).primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    entityType: varchar("entity_type", { length: 64 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    relatedEntityId: uuid("related_entity_id"),
    operationKind: varchar("operation_kind", { length: 32 }).notNull(),
    entityRevision: bigint("entity_revision", { mode: "number" }).notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    operationId: uuid("operation_id").references(() => syncOperations.operationId, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "chk_change_log_operation_kind",
      sql`${t.operationKind} IN ('create', 'update', 'delete', 'restore', 'link', 'unlink')`,
    ),
    index("ix_change_log_user_seq").on(t.userId, t.seq),
  ],
);

export const conflictRecords = pgTable(
  "conflict_records",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    entityType: varchar("entity_type", { length: 64 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    fieldGroup: varchar("field_group", { length: 64 }).notNull(),
    baseValue: jsonb("base_value").$type<unknown>(),
    localValue: jsonb("local_value").$type<unknown>(),
    serverValue: jsonb("server_value").$type<unknown>(),
    detectedAt: timestamp("detected_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolution: varchar("resolution", { length: 32 }),
  },
  (t) => [
    index("ix_conflict_records_open")
      .on(t.userId, sql`${t.detectedAt} DESC`)
      .where(sql`${t.resolvedAt} IS NULL`),
  ],
);
