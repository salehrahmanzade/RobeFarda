import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyTimeEntryAction, createActivity, createTimeBlock, createTimeEntry, getHabitReport, getTimeBlock, recordHabitCheckin, updateActivity,
} from "@/application/use-cases";
import { TEST_USER_HEADER } from "@/infrastructure/auth/session";
import { closeDbPool, getDb, loadEnvIfPresent, type LifeOsDatabase } from "@/infrastructure/db";
import { runMigrations } from "@/infrastructure/db/migrate";
import { activities, appUsers, changeLog, habitCheckins, habitTargetVersions, timeBlocks, timeEntries } from "@/infrastructure/db/schema";
import { DrizzleUnitOfWork } from "@/infrastructure/repositories/drizzle-unit-of-work";
import { createApiClient } from "@/shared/api/client";
import { GET as habitTargetRoute } from "../activities/[id]/habit-targets/route";
import { GET as habitReportRoute } from "../activities/[id]/habit-report/route";
import { GET, POST } from "../time-entries/route";
import { DELETE, PATCH } from "../time-entries/[id]/route";
import { POST as restore } from "../time-entries/[id]/restore/route";

loadEnvIfPresent();
const owner = randomUUID();
const stranger = randomUUID();
const owners = [owner, stranger];

function client(userId?: string) {
  return createApiClient({
    baseUrl: "http://localhost/api/v1",
    defaultHeaders: userId ? { [TEST_USER_HEADER]: userId } : {},
    fetchImpl: async (input, init) => {
      const request = new Request(input, init);
      const path = new URL(request.url).pathname;
      if (path.endsWith("/time-entries")) return request.method === "POST" ? POST(request) : GET(request);
      const [, targetId] = /\/activities\/([^/]+)\/habit-targets$/.exec(path) ?? [];
      if (targetId) return habitTargetRoute(request, { params: Promise.resolve({ id: targetId }) });
      const [, reportId] = /\/activities\/([^/]+)\/habit-report$/.exec(path) ?? [];
      if (reportId) return habitReportRoute(request, { params: Promise.resolve({ id: reportId }) });
      const [, id, action] = /\/time-entries\/([^/]+)(?:\/(restore))?$/.exec(path) ?? [];
      if (!id) throw new Error("Unexpected API route");
      const context = { params: Promise.resolve({ id }) };
      if (action === "restore") return restore(request, context);
      return request.method === "DELETE" ? DELETE(request, context) : PATCH(request, context);
    },
  });
}

describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.DATABASE_URL)("Phase 2 execution on PostgreSQL", () => {
  let db: LifeOsDatabase;
  let uow: DrizzleUnitOfWork;
  const api = client(owner);

  beforeAll(async () => {
    if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    await closeDbPool();
    db = getDb();
    await runMigrations({ db });
    uow = new DrizzleUnitOfWork(db);
    await db.insert(appUsers).values([
      { id: owner, displayName: "Focus owner", timezone: "Asia/Tehran" },
      { id: stranger, displayName: "Focus stranger", timezone: "UTC" },
    ]);
  });

  afterAll(async () => {
    if (!db) return;
    await db.delete(changeLog).where(inArray(changeLog.userId, owners));
    await db.delete(timeEntries).where(inArray(timeEntries.userId, owners));
    await db.delete(timeBlocks).where(inArray(timeBlocks.userId, owners));
    await db.delete(habitTargetVersions).where(inArray(habitTargetVersions.userId, owners));
    await db.delete(habitCheckins).where(inArray(habitCheckins.userId, owners));
    await db.delete(activities).where(inArray(activities.userId, owners));
    await db.delete(appUsers).where(inArray(appUsers.id, owners));
    await closeDbPool();
  });

  it("scopes actual time to its owner and preserves manual edit, deletion and restoration history", async () => {
    await expect(client().timeEntries.list()).rejects.toMatchObject({ status: 401 });
    const activity = await createActivity({ uow }, owner, { title: "Reading", type: "task" });
    const draft = { id: randomUUID(), entryKind: "manual", activityId: activity.id, durationSeconds: 600 } as const;
    await expect(client(stranger).timeEntries.create(draft)).rejects.toMatchObject({ status: 404 });
    await expect(api.timeEntries.create({ ...draft, endedAt: "2090-01-01T00:00:00Z" })).rejects.toMatchObject({ status: 422 });
    const entry = await api.timeEntries.create(draft);
    expect((await api.timeEntries.create(draft)).id).toBe(entry.id);
    await expect(client(stranger).timeEntries.action(entry.id, { action: "edit", durationSeconds: 900 })).rejects.toMatchObject({ status: 404 });
    await expect(client(stranger).timeEntries.softDelete(entry.id, {})).rejects.toMatchObject({ status: 404 });
    expect((await client(stranger).timeEntries.list()).entries).toHaveLength(0);
    const edited = await api.timeEntries.action(entry.id, { action: "edit", durationSeconds: 900, baseServerRevision: 1 });
    expect(edited.durationSeconds).toBe(900);
    await expect(api.timeEntries.action(entry.id, { action: "edit", durationSeconds: 100, baseServerRevision: 1 })).rejects.toMatchObject({ status: 409 });
    const deleted = await api.timeEntries.softDelete(entry.id, { baseServerRevision: 2 });
    expect((await api.timeEntries.list({ activityId: activity.id })).totalSeconds).toBe(0);
    const restored = await api.timeEntries.restore(entry.id, { baseServerRevision: deleted.serverRevision });
    expect(restored.deletedAt).toBeNull();
    expect((await api.timeEntries.list({ activityId: activity.id })).totalSeconds).toBe(900);
    const changes = await db.select().from(changeLog).where(and(eq(changeLog.userId, owner), eq(changeLog.entityId, entry.id))).orderBy(changeLog.seq);
    expect(changes.map((record) => [record.operationKind, record.entityRevision])).toEqual([
      ["create", 1], ["update", 2], ["delete", 3], ["restore", 4],
    ]);
  });

  it("allows one active session across tabs, reconnects using the same ID and records real time separately", async () => {
    const start = { uow, now: () => new Date("2026-12-01T09:00:00Z") };
    const activity = await createActivity(start, owner, { title: "Study", type: "task", plannedForDate: "2026-12-01" });
    const block = await createTimeBlock(start, owner, {
      activityId: activity.id, startsAt: "2026-12-01T14:00:00Z", endsAt: "2026-12-01T15:00:00Z", timezone: "UTC",
    });
    const id = randomUUID();
    const draft = { activityId: activity.id, id, entryKind: "focus_session", targetDurationSeconds: 120 } as const;
    const attempts = await Promise.allSettled([
      createTimeEntry(start, owner, draft),
      createTimeEntry(start, owner, { ...draft, id: randomUUID() }),
    ]);
    const success = attempts.find((attempt) => attempt.status === "fulfilled");
    expect(success).toBeDefined();
    expect(attempts.find((attempt) => attempt.status === "rejected")).toMatchObject({ reason: { code: "REVISION_CONFLICT" } });
    const runningId = success!.value.id;
    expect((await createTimeEntry(start, owner, { ...draft, id: runningId })).id).toBe(runningId);
    const snapshot = await api.timeEntries.list({ activityId: activity.id });
    expect(snapshot.active?.id).toBe(runningId);
    expect(snapshot.totalSeconds).toBe(0);
    await expect(api.timeEntries.softDelete(runningId, {})).rejects.toMatchObject({ status: 422 });
    await expect(client(stranger).timeEntries.action(runningId, { action: "stop" })).rejects.toMatchObject({ status: 404 });
    const stop = { uow, now: () => new Date("2026-12-01T09:03:18Z") };
    const distracted = await applyTimeEntryAction(stop, owner, runningId, { action: "distraction", baseServerRevision: 1 });
    expect(distracted.distractionCount).toBe(1);
    const stopped = await Promise.all([
      applyTimeEntryAction(stop, owner, runningId, { action: "stop", baseServerRevision: 2 }),
      applyTimeEntryAction(stop, owner, runningId, { action: "stop", baseServerRevision: 2 }),
    ]);
    expect(stopped[0]).toMatchObject({ durationSeconds: 198, focusStatus: "completed", serverRevision: 3 });
    expect(stopped[1]).toMatchObject({ durationSeconds: 198, serverRevision: 3 });
    expect((await api.timeEntries.list({ activityId: activity.id })).totalSeconds).toBe(198);
    expect(await getTimeBlock(start, owner, block.id)).toEqual(block);
    const [unchanged] = await db.select().from(activities).where(eq(activities.id, activity.id));
    expect(unchanged).toMatchObject({ scheduledAt: null, plannedForDate: "2026-12-01", serverRevision: 1 });
  });

  it("uses each habit's local calendar date and keeps previous target periods immutable", async () => {
    const first = { uow, now: () => new Date("2026-12-01T19:30:00Z") };
    const habit = await createActivity(first, owner, { type: "habit", title: "Walk", habitMeasurement: "duration", habitTargetValue: 10, habitTargetUnit: "دقیقه" });
    const sameDay = await updateActivity(first, owner, habit.id, { habitTargetValue: 12, baseServerRevision: 1 });
    const next = { uow, now: () => new Date("2026-12-01T21:00:00Z") };
    const updated = await updateActivity(next, owner, habit.id, { habitTargetValue: 15, baseServerRevision: sameDay.serverRevision });
    expect(updated.habitTargetValue).toBe(15);
    await expect(updateActivity(next, owner, habit.id, { habitTargetValue: 15.9999 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const history = await api.activities.habitTargets(habit.id);
    expect(history.map((version) => [version.effectiveFrom, version.effectiveTo, version.targetValue])).toEqual([
      ["2026-12-02", null, 15],
      ["2026-12-01", "2026-12-02", 12],
    ]);
    await expect(client(stranger).activities.habitTargets(habit.id)).rejects.toMatchObject({ status: 404 });
    const changes = await db.select().from(changeLog).where(and(
      eq(changeLog.userId, owner), eq(changeLog.relatedEntityId, habit.id), eq(changeLog.entityType, "habit_target_version"),
    ));
    expect(changes).toHaveLength(4);
  });

  it("reports the leap Esfand month and year without counting pending or pre-creation dates", async () => {
    const birth = { uow, now: () => new Date("2025-03-18T08:00:00Z") };
    const today = { uow, now: () => new Date("2025-03-20T08:00:00Z") };
    const habit = await createActivity(birth, owner, { type: "habit", title: "Reading" });
    await recordHabitCheckin(today, owner, habit.id, { occurrenceDate: "2025-03-18", isCompleted: true }, "Asia/Tehran");
    const month = await getHabitReport(today, owner, habit.id, { date: "2025-03-20", view: "month" }, "Asia/Tehran");
    expect(month).toMatchObject({ throughDate: "2025-03-20", completed: 1, missed: 1, completionRate: 50 });
    const year = await getHabitReport(today, owner, habit.id, { date: "2025-03-20", view: "year" }, "Asia/Tehran");
    expect(year.months).toHaveLength(12);
    expect(year.months[11]).toEqual({ month: 12, completed: 1, missed: 1 });
    expect((await api.activities.habitReport(habit.id, { date: "2025-03-20" })).completed).toBe(1);
    await expect(client(stranger).activities.habitReport(habit.id, { date: "2025-03-20" })).rejects.toMatchObject({ status: 404 });
  });
});
