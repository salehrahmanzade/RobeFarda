import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { appUsers } from "./core";

export const recurringActivityGroups = pgTable(
  "recurring_activity_groups",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 200 }),
    activityType: varchar("activity_type", { length: 16 }).notNull(),
    recurrenceRule: jsonb("recurrence_rule").$type<Record<string, unknown>>().notNull(),
    ruleVersion: integer("rule_version").notNull().default(1),
    calendarSystem: varchar("calendar_system", { length: 16 }).notNull().default("gregorian"),
    monthDayOverflowPolicy: varchar("month_day_overflow_policy", { length: 16 })
      .notNull()
      .default("skip"),
    timezone: varchar("timezone", { length: 64 }).notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    generationUntil: timestamp("generation_until", { withTimezone: true }),
    state: varchar("state", { length: 20 }).notNull().default("active"),
    stoppedAt: timestamp("stopped_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_recurring_groups_user_id_id").on(t.userId, t.id),
    check("chk_rag_activity_type", sql`${t.activityType} IN ('task', 'todo')`),
    check("chk_rag_calendar_system", sql`${t.calendarSystem} IN ('gregorian', 'jalali')`),
    check(
      "chk_rag_overflow_policy",
      sql`${t.monthDayOverflowPolicy} IN ('skip', 'clamp_last_day')`,
    ),
    check("chk_rag_state", sql`${t.state} IN ('active', 'stopped', 'archived')`),
    check("chk_rag_ends_after_starts", sql`${t.endsAt} IS NULL OR ${t.endsAt} >= ${t.startsAt}`),
  ],
);

export const recurrenceRuleVersions = pgTable(
  "recurrence_rule_versions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    recurringGroupId: uuid("recurring_group_id").notNull(),
    ruleVersion: integer("rule_version").notNull(),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull(),
    ruleJson: jsonb("rule_json").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("uq_rule_versions_group_version").on(t.recurringGroupId, t.ruleVersion),
    foreignKey({
      name: "fk_rule_versions_user_group",
      columns: [t.userId, t.recurringGroupId],
      foreignColumns: [recurringActivityGroups.userId, recurringActivityGroups.id],
    }).onDelete("restrict"),
  ],
);

export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "restrict" }),
    recurringGroupId: uuid("recurring_group_id"),
    occurrenceKey: varchar("occurrence_key", { length: 160 }),
    generatedByRuleVersion: integer("generated_by_rule_version"),
    isDetached: boolean("is_detached").notNull().default(false),
    overriddenFields: jsonb("overridden_fields")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),

    type: varchar("type", { length: 16 }).notNull(),
    title: varchar("title", { length: 240 }).notNull(),
    description: text("description"),

    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    plannedForDate: date("planned_for_date"),
    isAllDay: boolean("is_all_day").notNull().default(false),
    isStarred: boolean("is_starred").notNull().default(false),
    priority: smallint("priority").notNull().default(0),
    sortKey: varchar("sort_key", { length: 64 }).notNull().default("a0"),

    estimatedDurationSeconds: integer("estimated_duration_seconds"),
    completionState: varchar("completion_state", { length: 20 }).notNull().default("open"),
    completedAt: timestamp("completed_at", { withTimezone: true }),

    habitScheduleRule: jsonb("habit_schedule_rule").$type<Record<string, unknown>>(),
    habitTimezone: varchar("habit_timezone", { length: 64 }),
    habitMeasurement: varchar("habit_measurement", { length: 16 }),
    habitTargetValue: numeric("habit_target_value", { precision: 12, scale: 3 }),
    habitTargetUnit: varchar("habit_target_unit", { length: 32 }),
    habitAdviceTime: time("habit_advice_time"),

    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_activities_user_id_id").on(t.userId, t.id),
    foreignKey({
      name: "fk_activities_user_recurring_group",
      columns: [t.userId, t.recurringGroupId],
      foreignColumns: [recurringActivityGroups.userId, recurringActivityGroups.id],
    }).onDelete("restrict"),
    check("chk_activities_type", sql`${t.type} IN ('task', 'todo', 'habit')`),
    check("chk_activities_priority", sql`${t.priority} BETWEEN 0 AND 3`),
    check(
      "chk_activities_est_duration",
      sql`${t.estimatedDurationSeconds} IS NULL OR ${t.estimatedDurationSeconds} >= 0`,
    ),
    check(
      "chk_activities_completion_state",
      sql`${t.completionState} IN ('open', 'completed', 'cancelled')`,
    ),
    check(
      "chk_activities_habit_measurement",
      sql`${t.habitMeasurement} IS NULL OR ${t.habitMeasurement} IN ('boolean', 'quantity', 'duration')`,
    ),
    check(
      "chk_activities_habit_no_group",
      sql`${t.type} <> 'habit' OR ${t.recurringGroupId} IS NULL`,
    ),
    uniqueIndex("uq_activity_occurrence")
      .on(t.recurringGroupId, t.occurrenceKey)
      .where(sql`${t.recurringGroupId} IS NOT NULL AND ${t.occurrenceKey} IS NOT NULL`),
    index("ix_activity_schedule")
      .on(t.userId, t.scheduledAt)
      .where(sql`${t.deletedAt} IS NULL`),
    index("ix_activity_due")
      .on(t.userId, t.dueAt)
      .where(sql`${t.deletedAt} IS NULL`),
    index("ix_activity_my_day")
      .on(t.userId, t.plannedForDate)
      .where(sql`${t.deletedAt} IS NULL AND ${t.plannedForDate} IS NOT NULL`),
  ],
);

export const activitySteps = pgTable(
  "activity_steps",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    title: varchar("title", { length: 240 }).notNull(),
    isCompleted: boolean("is_completed").notNull().default(false),
    sortKey: varchar("sort_key", { length: 64 }).notNull().default("a0"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    clientModifiedAt: timestamp("client_modified_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  },
  (t) => [
    unique("uq_activity_steps_user_id_id").on(t.userId, t.id),
    foreignKey({
      name: "fk_activity_steps_user_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    index("ix_activity_steps_parent")
      .on(t.userId, t.activityId)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);
