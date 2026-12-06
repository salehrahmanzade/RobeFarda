import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createActivity, createRecurringGroup } from "@/application/use-cases";
import { TEST_USER_HEADER } from "@/infrastructure/auth/session";
import { closeDbPool, getDb, loadEnvIfPresent, type LifeOsDatabase } from "@/infrastructure/db";
import { getDefaultMigrationsFolder, runMigrations } from "@/infrastructure/db/migrate";
import { activities, appUsers, changeLog, recurrenceRuleVersions, recurringActivityGroups, timeBlocks } from "@/infrastructure/db/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/repositories/drizzle-unit-of-work";
import { createApiClient } from "@/shared/api/client";
import { GET as getPlanner } from "../planner/route";
import { POST as createBlock } from "../time-blocks/route";
import { DELETE as deleteBlock, GET as getBlock, PATCH as patchBlock } from "../time-blocks/[id]/route";
import { POST as restoreBlock } from "../time-blocks/[id]/restore/route";

loadEnvIfPresent();

function clientFor(userId?: string) {
  return createApiClient({
    baseUrl: "http://localhost/api/v1",
    defaultHeaders: userId ? { [TEST_USER_HEADER]: userId } : {},
    fetchImpl: async (url, init) => {
      const request = new Request(url, init);
      const path = new URL(request.url).pathname;
      if (path.endsWith("/planner")) return getPlanner(request);
      if (path.endsWith("/time-blocks")) return createBlock(request);
      const [, id, action] = /\/time-blocks\/([^/]+)(?:\/(restore))?$/.exec(path) ?? [];
      const context = { params: Promise.resolve({ id: id! }) };
      if (action === "restore") return restoreBlock(request, context);
      if (request.method === "PATCH") return patchBlock(request, context);
      if (request.method === "DELETE") return deleteBlock(request, context);
      return getBlock(request, context);
    },
  });
}

const tina = randomUUID();
const ali = randomUUID();
const owners = [tina, ali];
const date = "2026-11-01";
const reservation = { title: "Reading", timezone: "America/New_York", startsAt: "2026-11-01T14:00:00Z", endsAt: "2026-11-01T15:00:00Z" };

describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.DATABASE_URL)("Planner and TimeBlock live API", () => {
  let db: LifeOsDatabase;

  beforeAll(async () => {
    if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    await closeDbPool();
    db = getDb();
    await runMigrations({ db, migrationsFolder: getDefaultMigrationsFolder() });
    await db.insert(appUsers).values([
      { id: tina, displayName: "Planner A", timezone: "America/New_York" },
      { id: ali, displayName: "Planner B", timezone: "Pacific/Kiritimati" },
    ]);
  });

  afterAll(async () => {
    if (!db) return;
    await db.delete(changeLog).where(inArray(changeLog.userId, owners));
    await db.delete(timeBlocks).where(inArray(timeBlocks.userId, owners));
    await db.delete(activities).where(inArray(activities.userId, owners));
    await db.delete(recurrenceRuleVersions).where(inArray(recurrenceRuleVersions.userId, owners));
    await db.delete(recurringActivityGroups).where(inArray(recurringActivityGroups.userId, owners));
    await db.delete(appUsers).where(inArray(appUsers.id, owners));
    await closeDbPool();
  });

  it("requires authentication and scopes reservations and linked activities to the account", async () => {
    await expect(clientFor().planner.get({ date })).rejects.toMatchObject({ status: 401 });
    await expect(clientFor().timeBlocks.create(reservation)).rejects.toMatchObject({ status: 401 });
    const owner = clientFor(tina);
    const stranger = clientFor(ali);
    const block = await owner.timeBlocks.create(reservation);
    const linked = await createActivity({ uow: new DrizzleUnitOfWork(db) }, tina, { title: "Private", type: "todo" });
    await expect(stranger.timeBlocks.create({ ...reservation, activityId: linked.id })).rejects.toMatchObject({ status: 404 });
    await expect(stranger.timeBlocks.get(block.id)).rejects.toMatchObject({ status: 404 });
    await expect(stranger.timeBlocks.update(block.id, { title: "Changed" })).rejects.toMatchObject({ status: 404 });
    await expect(stranger.timeBlocks.softDelete(block.id, {})).rejects.toMatchObject({ status: 404 });
    const other = await stranger.planner.get({ date: "2026-11-02", view: "week" });
    expect(other.days.flatMap((day) => day.blocks).map((item) => item.id)).not.toContain(block.id);
  });

  it("commits one change per accepted revision and keeps cancel, delete and restore distinct", async () => {
    const api = clientFor(tina);
    await expect(api.timeBlocks.create({ ...reservation, endsAt: reservation.startsAt })).rejects.toMatchObject({ status: 422, code: "INVALID_TIME_RANGE" });
    await expect(api.timeBlocks.create({ ...reservation, title: null })).rejects.toMatchObject({ status: 422 });
    const block = await api.timeBlocks.create(reservation);
    const writes = await Promise.allSettled([
      api.timeBlocks.update(block.id, { title: "First", baseServerRevision: 1 }),
      api.timeBlocks.update(block.id, { title: "Second", baseServerRevision: 1 }),
    ]);
    expect(writes.filter((write) => write.status === "fulfilled")).toHaveLength(1);
    expect(writes.find((write) => write.status === "rejected")).toMatchObject({ reason: { status: 409 } });
    const cancelled = await api.timeBlocks.update(block.id, { state: "cancelled", baseServerRevision: 2 });
    expect(cancelled.deletedAt).toBeNull();
    const deleted = await api.timeBlocks.softDelete(block.id, { baseServerRevision: 3 });
    expect(deleted.deletedAt).not.toBeNull();
    const shown = await api.planner.get({ date, view: "day" });
    expect(shown.days[0]!.blocks.map((item) => item.id)).not.toContain(block.id);
    const restored = await api.timeBlocks.restore(block.id, { baseServerRevision: 4 });
    expect(restored).toMatchObject({ deletedAt: null, state: "cancelled", serverRevision: 5 });
    await expect(api.timeBlocks.get(block.id)).resolves.toEqual(restored);
    const changes = await db.select().from(changeLog)
      .where(and(eq(changeLog.userId, tina), eq(changeLog.entityId, block.id))).orderBy(changeLog.seq);
    expect(changes.map((change) => [change.operationKind, change.entityRevision])).toEqual([
      ["create", 1], ["update", 2], ["update", 3], ["delete", 4], ["restore", 5],
    ]);
  });

  it("shows each recurring activity independently and keeps linked blocks, deadlines and My Day separate", async () => {
    const deps = { uow: new DrizzleUnitOfWork(db), now: () => new Date("2026-10-25T08:00:00Z") };
    const api = clientFor(tina);
    const activity = await createActivity(deps, tina, {
      title: "Deadline", type: "task", dueAt: "2026-11-01T18:00:00Z", plannedForDate: "2026-11-02",
    });
    const group = await createRecurringGroup(deps, tina, {
      title: "Daily", activityType: "task", startsAt: "2026-10-31T13:00:00Z",
      timezone: "America/New_York", calendarSystem: "gregorian",
      recurrenceRule: { frequency: "daily", localTime: "09:00" },
      horizonDays: 7,
    });
    const block = await api.timeBlocks.create({ ...reservation, activityId: activity.id, title: null });
    const week = await api.planner.get({ date, view: "week" });
    expect(week.days.map((day) => day.date)).toEqual([
      "2026-10-31", "2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06",
    ]);
    const recurring = week.days.flatMap((day) => day.timedActivities).filter((item) => item.recurringGroupId === group.group.id);
    expect(recurring).toHaveLength(7);
    expect(new Set(recurring.map((item) => item.id)).size).toBe(7);
    expect(week.days[1]!.blocks).toContainEqual(expect.objectContaining({ id: block.id, activityTitle: activity.title }));
    expect(week.days[1]!.deadlines).toContainEqual(expect.objectContaining({ id: activity.id }));
    expect(week.days[2]!.myDay).toContainEqual(expect.objectContaining({ id: activity.id, scheduledAt: null }));
    expect(week.days.flatMap((day) => day.timedActivities).map((item) => item.id)).not.toContain(activity.id);
    expect(week.queue).toContainEqual(expect.objectContaining({ id: activity.id }));
  });

  it("uses half-open intervals and retains the all-day civil date across zones and DST", async () => {
    const api = clientFor(tina);
    const allDay = await api.timeBlocks.create({
      title: "All day", isAllDay: true, timezone: "Pacific/Kiritimati",
      startsAt: "2026-10-31T10:00:00Z", endsAt: "2026-11-01T10:00:00Z",
    });
    const endAtMidnight = await api.timeBlocks.create({
      ...reservation, startsAt: "2026-11-01T03:00:00Z", endsAt: "2026-11-01T04:00:00Z",
    });
    const morning = await api.planner.get({ date, view: "day" });
    const [day] = morning.days;
    expect(day).toMatchObject({ startsAt: "2026-11-01T04:00:00.000Z", endsAt: "2026-11-02T05:00:00.000Z" });
    expect(day!.blocks.map((item) => item.id)).toContain(allDay.id);
    expect(day!.blocks.map((item) => item.id)).not.toContain(endAtMidnight.id);
    const previousDay = await api.planner.get({ date: "2026-10-31", view: "day" });
    expect(previousDay.days[0]!.blocks.map((item) => item.id)).not.toContain(allDay.id);
    await expect(api.timeBlocks.create({ ...reservation, isAllDay: true })).rejects.toMatchObject({ code: "INVALID_TIME_RANGE" });
  });
});
