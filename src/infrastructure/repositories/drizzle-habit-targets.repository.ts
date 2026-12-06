import { and, desc, eq, isNull } from "drizzle-orm";
import type { HabitTargetRepository } from "../../application/ports/habit-targets";
import type { HabitTargetVersionDto } from "../../shared/contracts";
import { appUsers, habitTargetVersions } from "../db/schema";
import type { DbExecutor } from "./repository-helpers";

const table = habitTargetVersions;
function map(row: typeof table.$inferSelect): HabitTargetVersionDto {
  return {
    ...row,
    measurement: row.measurement === "quantity" || row.measurement === "duration" ? row.measurement : "boolean",
    targetValue: row.targetValue === null ? null : Number(row.targetValue),
  };
}

export function createDrizzleHabitTargetRepository(db: DbExecutor): HabitTargetRepository {
  function toNumeric(target: number | null) { return target === null ? null : String(target); }
  return {
    async accountTimezone(userId) {
      const [user] = await db.select({ timezone: appUsers.timezone }).from(appUsers).where(eq(appUsers.id, userId));
      return user?.timezone ?? null;
    },
    async list(userId, activityId) {
      const rows = await db.select().from(table).where(and(
        eq(table.userId, userId), eq(table.activityId, activityId), isNull(table.deletedAt),
      )).orderBy(desc(table.effectiveFrom));
      return rows.map(map);
    },
    async create(version) {
      const [row] = await db.insert(table).values({ ...version, targetValue: toNumeric(version.targetValue) }).returning();
      if (!row) throw new Error("Habit target insert returned no row");
      return map(row);
    },
    async update(version) {
      const [row] = await db.update(table).set({
        effectiveTo: version.effectiveTo, measurement: version.measurement, targetValue: toNumeric(version.targetValue),
        unit: version.unit, updatedAt: version.updatedAt, serverRevision: version.serverRevision,
      }).where(and(eq(table.userId, version.userId), eq(table.id, version.id), isNull(table.deletedAt))).returning();
      if (!row) throw new Error("Habit target update returned no row");
      return map(row);
    },
  };
}
