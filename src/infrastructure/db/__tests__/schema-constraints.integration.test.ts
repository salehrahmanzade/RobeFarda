import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, createPool, loadEnvIfPresent, type LifeOsDatabase } from "../index";
import { getDefaultMigrationsFolder, runMigrations } from "../migrate";
import {
  activities,
  appUsers,
  changeLog,
  goals,
  habitTargetVersions,
  lifeAreas,
  recurringActivityGroups,
  roadmaps,
  tags,
  timeBlocks,
} from "../schema";
import { DEFAULT_PERSONAL_USER_ID, DEFAULT_SYSTEM_LIFE_AREAS, seedDatabase } from "../seed";

loadEnvIfPresent();

function extractPgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current && typeof current === "object"; depth += 1) {
    if ("code" in current && typeof current.code === "string") {
      return current.code;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return undefined;
}

describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.DATABASE_URL)(
  "PostgreSQL v0.2.0 schema constraints & invariants (live DB)",
  () => {
    let pool: Pool;
    let db: LifeOsDatabase;
    const createdUserIds: string[] = [];

    async function createIsolatedUser(): Promise<string> {
      const userId = randomUUID();
      createdUserIds.push(userId);
      await db.insert(appUsers).values({
        id: userId,
        displayName: "Integration Test User",
        timezone: "Asia/Tehran",
        locale: "fa-IR",
        calendarPreference: "jalali",
      });
      return userId;
    }

    beforeAll(async () => {
      const connectionString = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
      pool = createPool(connectionString);
      db = createDb(pool);

      await runMigrations({
        db,
        migrationsFolder: getDefaultMigrationsFolder(),
      });
    });

    afterAll(async () => {
      if (db && createdUserIds.length > 0) {
        await db.delete(changeLog).where(inArray(changeLog.userId, createdUserIds));
        await db.delete(timeBlocks).where(inArray(timeBlocks.userId, createdUserIds));
        await db
          .delete(habitTargetVersions)
          .where(inArray(habitTargetVersions.userId, createdUserIds));
        await db.delete(activities).where(inArray(activities.userId, createdUserIds));
        await db
          .delete(recurringActivityGroups)
          .where(inArray(recurringActivityGroups.userId, createdUserIds));
        await db.delete(roadmaps).where(inArray(roadmaps.userId, createdUserIds));
        await db.delete(goals).where(inArray(goals.userId, createdUserIds));
        await db.delete(tags).where(inArray(tags.userId, createdUserIds));
        await db.delete(lifeAreas).where(inArray(lifeAreas.userId, createdUserIds));
        await db.delete(appUsers).where(inArray(appUsers.id, createdUserIds));
      }
      if (pool) {
        await pool.end();
      }
    });

    it("provisions all 36 public tables plus pgcrypto and btree_gist extensions", async () => {
      const tableResult = await db.execute<{ table_name: string }>(sql`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      `);

      expect(tableResult.rows.length).toBeGreaterThanOrEqual(36);

      const extResult = await db.execute<{ extname: string }>(sql`
        SELECT extname
        FROM pg_extension
        WHERE extname IN ('pgcrypto', 'btree_gist')
      `);
      const extensions = extResult.rows.map((row) => row.extname).sort();
      expect(extensions).toEqual(["btree_gist", "pgcrypto"]);
    });

    it("seeds default user and 5 Persian system life areas idempotently in one transaction", async () => {
      await seedDatabase(db);
      const beforeChangeLogCount = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(changeLog)
        .where(
          and(
            eq(changeLog.userId, DEFAULT_PERSONAL_USER_ID),
            eq(changeLog.entityType, "life_area"),
          ),
        );

      const secondRun = await seedDatabase(db);
      expect(secondRun).toEqual({ userInserted: false, lifeAreasInserted: 0 });

      const afterChangeLogCount = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(changeLog)
        .where(
          and(
            eq(changeLog.userId, DEFAULT_PERSONAL_USER_ID),
            eq(changeLog.entityType, "life_area"),
          ),
        );

      expect(afterChangeLogCount[0]?.count).toBe(beforeChangeLogCount[0]?.count);

      const seededAreas = await db
        .select()
        .from(lifeAreas)
        .where(eq(lifeAreas.userId, DEFAULT_PERSONAL_USER_ID));
      expect(seededAreas.length).toBeGreaterThanOrEqual(DEFAULT_SYSTEM_LIFE_AREAS.length);
    });

    it("rejects overlapping habit_target_versions via GiST (23P01) while allowing adjacent or soft-deleted ranges", async () => {
      const userId = await createIsolatedUser();
      const habitId = randomUUID();

      await db.insert(activities).values({
        id: habitId,
        userId,
        type: "habit",
        title: "مطالعه روزانه",
        habitMeasurement: "duration",
      });

      const v1Id = randomUUID();
      await db.insert(habitTargetVersions).values({
        id: v1Id,
        userId,
        activityId: habitId,
        effectiveFrom: "2026-01-01",
        effectiveTo: "2026-02-01",
        measurement: "duration",
        targetValue: "30.000",
        unit: "minute",
      });

      // Overlapping range must fail with exclusion_violation (23P01)
      let overlapErr: unknown;
      try {
        await db.insert(habitTargetVersions).values({
          id: randomUUID(),
          userId,
          activityId: habitId,
          effectiveFrom: "2026-01-15",
          effectiveTo: "2026-03-01",
          measurement: "duration",
          targetValue: "45.000",
          unit: "minute",
        });
      } catch (err) {
        overlapErr = err;
      }
      expect(extractPgErrorCode(overlapErr)).toBe("23P01");

      // Adjacent [2026-02-01, infinity) range must succeed
      await db.insert(habitTargetVersions).values({
        id: randomUUID(),
        userId,
        activityId: habitId,
        effectiveFrom: "2026-02-01",
        effectiveTo: null,
        measurement: "duration",
        targetValue: "45.000",
        unit: "minute",
      });

      // Soft-deleting v1 frees [2026-01-01, 2026-02-01) for replacement
      await db
        .update(habitTargetVersions)
        .set({ deletedAt: new Date() })
        .where(eq(habitTargetVersions.id, v1Id));

      await db.insert(habitTargetVersions).values({
        id: randomUUID(),
        userId,
        activityId: habitId,
        effectiveFrom: "2026-01-01",
        effectiveTo: "2026-02-01",
        measurement: "duration",
        targetValue: "25.000",
        unit: "minute",
      });
    });

    it("rejects cross-tenant references via Composite FK (23503)", async () => {
      const userA = await createIsolatedUser();
      const userB = await createIsolatedUser();
      const goalA = randomUUID();

      await db.insert(goals).values({
        id: goalA,
        userId: userA,
        title: "User A Goal",
      });

      let fkErr: unknown;
      try {
        await db.insert(roadmaps).values({
          id: randomUUID(),
          userId: userB,
          goalId: goalA,
          title: "Cross-user Roadmap",
        });
      } catch (err) {
        fkErr = err;
      }

      expect(extractPgErrorCode(fkErr)).toBe("23503");
    });

    it("rejects time_blocks where ends_at <= starts_at (23514)", async () => {
      const userId = await createIsolatedUser();
      const now = new Date("2026-06-01T09:00:00Z");

      let checkErr: unknown;
      try {
        await db.insert(timeBlocks).values({
          id: randomUUID(),
          userId,
          title: "Invalid time block",
          startsAt: now,
          endsAt: now,
          timezone: "Asia/Tehran",
        });
      } catch (err) {
        checkErr = err;
      }

      expect(extractPgErrorCode(checkErr)).toBe("23514");
    });

    it("rejects habit activity linked to recurring_group_id (23514)", async () => {
      const userId = await createIsolatedUser();
      const groupId = randomUUID();

      await db.insert(recurringActivityGroups).values({
        id: groupId,
        userId,
        title: "Weekly task",
        activityType: "task",
        recurrenceRule: { freq: "weekly", interval: 1 },
        timezone: "Asia/Tehran",
        startsAt: new Date("2026-06-01T09:00:00Z"),
      });

      let habitGroupErr: unknown;
      try {
        await db.insert(activities).values({
          id: randomUUID(),
          userId,
          recurringGroupId: groupId,
          type: "habit",
          title: "Invalid recurring habit",
        });
      } catch (err) {
        habitGroupErr = err;
      }

      expect(extractPgErrorCode(habitGroupErr)).toBe("23514");
    });

    it("allows reusing tag and life_area names after soft delete via partial unique indexes", async () => {
      const userId = await createIsolatedUser();
      const tag1Id = randomUUID();

      await db.insert(tags).values({
        id: tag1Id,
        userId,
        name: "DeepWork",
      });

      let dupTagErr: unknown;
      try {
        await db.insert(tags).values({
          id: randomUUID(),
          userId,
          name: "deepwork",
        });
      } catch (err) {
        dupTagErr = err;
      }
      expect(extractPgErrorCode(dupTagErr)).toBe("23505");

      await db.update(tags).set({ deletedAt: new Date() }).where(eq(tags.id, tag1Id));

      await db.insert(tags).values({
        id: randomUUID(),
        userId,
        name: "deepwork",
      });

      const area1Id = randomUUID();
      await db.insert(lifeAreas).values({
        id: area1Id,
        userId,
        name: "پژوهش",
      });

      let dupAreaErr: unknown;
      try {
        await db.insert(lifeAreas).values({
          id: randomUUID(),
          userId,
          name: "پژوهش",
        });
      } catch (err) {
        dupAreaErr = err;
      }
      expect(extractPgErrorCode(dupAreaErr)).toBe("23505");

      await db.update(lifeAreas).set({ deletedAt: new Date() }).where(eq(lifeAreas.id, area1Id));

      await db.insert(lifeAreas).values({
        id: randomUUID(),
        userId,
        name: "پژوهش",
      });
    });
  },
);
