import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { createPool } from "../index";
import { DEFAULT_PERSONAL_USER_ID, DEFAULT_SYSTEM_LIFE_AREAS } from "../seed";
import { schema } from "../schema";

const EXPECTED_TABLES = [
  "app_users",
  "life_areas",
  "tags",
  "visions",
  "goals",
  "roadmaps",
  "milestones",
  "projects",
  "recurring_activity_groups",
  "recurrence_rule_versions",
  "activities",
  "activity_steps",
  "habit_target_versions",
  "habit_checkins",
  "time_blocks",
  "time_entries",
  "calendar_connections",
  "external_calendar_events",
  "notes",
  "goal_visions",
  "goal_life_areas",
  "project_goals",
  "project_milestones",
  "activity_goals",
  "activity_projects",
  "activity_milestones",
  "activity_visions",
  "activity_life_areas",
  "activity_tags",
  "note_tags",
  "note_projects",
  "note_goals",
  "note_life_areas",
  "sync_operations",
  "change_log",
  "conflict_records",
] as const;

const DB_DIR = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const MIGRATIONS_DIR = path.join(DB_DIR, "migrations");
const INITIAL_SQL_PATH = path.join(MIGRATIONS_DIR, "0000_init_v0_2_0.sql");
const JOURNAL_PATH = path.join(MIGRATIONS_DIR, "meta", "_journal.json");

describe("PostgreSQL v0.2.0 Drizzle schema & migration definitions", () => {
  it("exports the 36 core tables and two account tables in schema/index.ts", () => {
    const schemaTables = Object.values(schema);
    expect(schemaTables).toHaveLength(38);

    const actualTableNames = schemaTables.map((table) => getTableConfig(table).name).sort();
    const expectedSorted = [...EXPECTED_TABLES, "account_attempts", "account_sessions"].sort();
    expect(actualTableNames).toEqual(expectedSorted);
  });

  it("enforces zero ON DELETE CASCADE and matches 55 RESTRICT + 1 SET NULL foreign keys", () => {
    let restrictCount = 0;
    let setNullCount = 0;

    for (const table of Object.values(schema)) {
      const config = getTableConfig(table);
      for (const fk of config.foreignKeys) {
        expect(fk.onDelete).not.toBe("cascade");
        if (fk.onDelete === "restrict") {
          restrictCount += 1;
        } else if (fk.onDelete === "set null") {
          setNullCount += 1;
        }
      }
    }

    expect(restrictCount).toBe(55);
    expect(setNullCount).toBe(1);
  });

  it("models all 51 CHECK constraints and JS number bigint mode on revision/cursor columns", () => {
    let totalChecks = 0;
    for (const table of Object.values(schema)) {
      totalChecks += getTableConfig(table).checks.length;
    }
    expect(totalChecks).toBe(51);

    const changeLogConfig = getTableConfig(schema.changeLog);
    const seqColumn = changeLogConfig.columns.find((col) => col.name === "seq");
    const entityRevisionCol = changeLogConfig.columns.find((col) => col.name === "entity_revision");
    expect(seqColumn).toBeDefined();
    expect(seqColumn?.dataType).toBe("number");
    expect(entityRevisionCol?.dataType).toBe("number");
    expect(changeLogConfig.columns.some((col) => col.name === "cursor_seq")).toBe(false);

    const syncOpsConfig = getTableConfig(schema.syncOperations);
    expect(syncOpsConfig.columns.find((col) => col.name === "base_server_revision")?.dataType).toBe(
      "number",
    );
    expect(syncOpsConfig.columns.find((col) => col.name === "result_revision")?.dataType).toBe(
      "number",
    );

    const goalsConfig = getTableConfig(schema.goals);
    expect(goalsConfig.columns.find((col) => col.name === "server_revision")?.dataType).toBe(
      "number",
    );
  });

  it("ships 0000_init_v0_2_0.sql faithful to v0.2.0 extensions, tables, GiST, partial unique indexes, and change_log(seq)", () => {
    const sqlText = fs.readFileSync(INITIAL_SQL_PATH, "utf8");

    expect(sqlText).toContain("CREATE EXTENSION IF NOT EXISTS pgcrypto;");
    expect(sqlText).toContain("CREATE EXTENSION IF NOT EXISTS btree_gist;");
    expect(sqlText).not.toMatch(/ON DELETE CASCADE/i);

    for (const tableName of EXPECTED_TABLES) {
      expect(sqlText).toMatch(new RegExp(`CREATE TABLE ${tableName}\\b`));
    }

    expect(sqlText).toContain("EXCLUDE USING gist");
    expect(sqlText).toContain(
      "daterange(effective_from, COALESCE(effective_to, 'infinity'::date), '[)') WITH &&",
    );

    expect(sqlText).toMatch(/CREATE UNIQUE INDEX uq_life_area_active_name[\s\S]*WHERE deleted_at IS NULL/);
    expect(sqlText).toMatch(/CREATE UNIQUE INDEX uq_tag_active_name[\s\S]*WHERE deleted_at IS NULL/);
    expect(sqlText).toMatch(
      /CREATE UNIQUE INDEX uq_habit_checkin_active[\s\S]*WHERE deleted_at IS NULL/,
    );
    expect(sqlText).toMatch(
      /CREATE UNIQUE INDEX uq_activity_occurrence[\s\S]*WHERE recurring_group_id IS NOT NULL AND occurrence_key IS NOT NULL/,
    );

    expect(sqlText).toMatch(/CREATE TABLE change_log\s*\(\s*seq bigserial PRIMARY KEY/);
  });

  it("includes valid Drizzle migrator journal and parses 0000_init_v0_2_0.sql", () => {
    const journal = JSON.parse(fs.readFileSync(JOURNAL_PATH, "utf8")) as {
      version: string;
      dialect: string;
      entries: Array<{ tag: string; breakpoints: boolean }>;
    };

    expect(journal.dialect).toBe("postgresql");
    expect(journal.entries[0]?.tag).toBe("0000_init_v0_2_0");

    const migrations = readMigrationFiles({ migrationsFolder: MIGRATIONS_DIR });
    expect(migrations).toHaveLength(journal.entries.length);
    expect(migrations[0]?.sql.length).toBeGreaterThanOrEqual(50);
    expect(migrations.at(-1)?.sql.join("\n")).toContain("uq_time_entries_running_user");
  });

  it("defines deterministic seed constants for personal user and 5 Persian system life areas", () => {
    expect(DEFAULT_PERSONAL_USER_ID).toBe("00000000-0000-4000-8000-000000000001");
    expect(DEFAULT_SYSTEM_LIFE_AREAS).toHaveLength(5);

    const ids = new Set(DEFAULT_SYSTEM_LIFE_AREAS.map((item) => item.id));
    expect(ids.size).toBe(5);
  });

  it("throws a clear error from createPool when connection string is empty", () => {
    expect(() => createPool("")).toThrow(/DATABASE_URL/i);
  });
});
