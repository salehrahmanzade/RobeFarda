import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { activities } from "./activities";

/**
 * NOTE: The database-level `EXCLUDE USING gist` constraint preventing overlapping
 * active target periods (`daterange(effective_from, COALESCE(effective_to, 'infinity'::date), '[)')`)
 * and the `btree_gist` extension are defined in `migrations/0000_init_v0_2_0.sql`
 * because Drizzle's pgTable builder does not model PostgreSQL EXCLUDE constraints natively.
 */
export const habitTargetVersions = pgTable(
  "habit_target_versions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    measurement: varchar("measurement", { length: 16 }).notNull(),
    targetValue: numeric("target_value", { precision: 12, scale: 3 }),
    unit: varchar("unit", { length: 32 }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    foreignKey({
      name: "fk_habit_targets_user_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    check(
      "chk_habit_targets_measurement",
      sql`${t.measurement} IN ('boolean', 'quantity', 'duration')`,
    ),
    check(
      "chk_habit_targets_effective_range",
      sql`${t.effectiveTo} IS NULL OR ${t.effectiveTo} > ${t.effectiveFrom}`,
    ),
  ],
);

export const habitCheckins = pgTable(
  "habit_checkins",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    occurrenceDate: date("occurrence_date").notNull(),
    isCompleted: boolean("is_completed").notNull(),
    recordedValue: numeric("recorded_value", { precision: 12, scale: 3 }),
    note: text("note"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    clientRecordedAt: timestamp("client_recorded_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    foreignKey({
      name: "fk_habit_checkins_user_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    uniqueIndex("uq_habit_checkin_active")
      .on(t.activityId, t.occurrenceDate)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);
