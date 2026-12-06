import {
  type Activity,
  type HabitCheckin,
  createHabitCheckinEntity,
} from "../../../domain/entities";
import {
  ConflictError,
  InvariantViolationError,
  NotFoundError,
  ValidationError,
} from "../../../domain/errors";
import {
  assertCanRecordHabitCheckin,
  assertCanRestore,
  assertNotDeleted,
  assertRevisionMatch,
  assertValidHabitDateWindow,
  computeNextRevision,
  evaluateHabitSummary,
  getHabitTodayIso,
  resolveHabitTimezone,
} from "../../../domain/policies";
import { getHabitReportMonths, summarizeHabitReport } from "../../../domain/policies/habit-report";
import {
  type DeleteHabitCheckinInput,
  type HabitOverviewDto,
  type HabitOverviewQueryInput,
  type HabitReportQueryInput,
  type ListHabitCheckinsQueryInput,
  type RecordHabitCheckinInput,
  type RevisionActionInput,
  MAX_HABIT_WINDOW_DAYS,
  deleteHabitCheckinSchema,
  habitOverviewQuerySchema,
  habitReportQuerySchema,
  listHabitCheckinsQuerySchema,
  recordHabitCheckinSchema,
} from "../../../shared/contracts";
import {
  DEFAULT_TIMEZONE,
  addDaysToIsoDate,
  formatLocalIsoDate,
  isValidIanaTimeZone,
} from "../../../shared/date-time";
import type {
  HabitCheckinRepository,
  RepositoryRegistry,
  UseCaseDeps,
} from "../../ports";
import {
  parseInput,
  parseRevisionAction,
  requireEntityId,
  requireUserId,
  resolveDeps,
  serializeForChangeLog,
} from "../_shared/helpers";

export interface RecordHabitCheckinResult {
  readonly checkin: HabitCheckin;
  readonly overview: HabitOverviewDto;
}

export interface ListHabitCheckinsResult {
  readonly checkins: readonly HabitCheckin[];
  readonly overview: HabitOverviewDto;
}

export async function getHabitReport(
  deps: UseCaseDeps, userId: string, id: string, query: HabitReportQueryInput, fallbackTimezone?: string,
) {
  const owner = requireUserId(userId);
  const activityId = requireEntityId(id);
  const { date, view } = parseInput(habitReportQuerySchema, query);
  const { uow, now } = resolveDeps(deps);
  return uow.execute(async (repos) => {
    const habit = assertHabitActivity(await repos.activities.findById(owner, activityId), activityId);
    const timezone = resolveHabitTimezone(habit, fallbackTimezone);
    const today = formatLocalIsoDate(now(), timezone);
    let ranges: ReturnType<typeof getHabitReportMonths>;
    try {
      ranges = getHabitReportMonths(date, view);
    } catch (cause) {
      throw new ValidationError("Date is outside the supported Jalali report calendar", { cause });
    }
    const earliest = ranges[0]!.fromDate;
    const latest = ranges.at(-1)!.throughDate;
    const checkins = earliest <= today ? await requireHabitCheckinRepo(repos).listByActivity(owner, activityId, {
      fromDate: earliest, toDate: latest < today ? latest : today,
    }) : [];
    return summarizeHabitReport(habit, timezone, today, checkins, ranges);
  });
}

function requireHabitCheckinRepo(
  repos: RepositoryRegistry,
): HabitCheckinRepository {
  if (!repos.habitCheckins) {
    throw new InvariantViolationError(
      "HabitCheckinRepository is not configured on RepositoryRegistry",
      { code: "INVARIANT_VIOLATION" },
    );
  }
  return repos.habitCheckins;
}

function assertHabitActivity(activity: Activity | null, id: string): Activity {
  if (!activity) {
    throw NotFoundError.forEntity("activity", id);
  }
  assertNotDeleted(activity, "activity", id);
  if (activity.type !== "habit") {
    throw new InvariantViolationError(
      "Habit check-in operations require an activity of type 'habit'",
      {
        code: "INVARIANT_VIOLATION",
        details: { id: activity.id, type: activity.type },
      },
    );
  }
  return activity;
}

function assertValidDateWindow(fromDate?: string, toDate?: string): void {
  assertValidHabitDateWindow(fromDate, toDate);
}

function assertExpectedToday(expectedTodayDate: string, todayIso: string): void {
  if (expectedTodayDate !== todayIso) {
    throw ConflictError.revisionConflict("The habit's local day has changed", {
      expectedTodayDate,
      todayIso,
    });
  }
}

function buildHabitOverviewDto(
  habit: Activity,
  checkins: readonly HabitCheckin[],
  options: {
    readonly fallbackTimezone?: string | null;
    readonly now: Date;
    readonly windowDays?: number;
    readonly fromDate?: string;
    readonly toDate?: string;
  },
): HabitOverviewDto {
  const summary = evaluateHabitSummary({
    habit,
    checkins,
    fallbackTimezone: options.fallbackTimezone,
    now: options.now,
    windowDays: options.windowDays,
    fromDate: options.fromDate,
    toDate: options.toDate,
  });

  return {
    habit: {
      ...habit,
      overriddenFields: [...habit.overriddenFields],
    },
    ...summary,
    days: [...summary.days],
  };
}

export async function recordHabitCheckin(
  deps: UseCaseDeps,
  userId: string,
  activityId: string,
  input: RecordHabitCheckinInput,
  fallbackTimezone?: string | null,
): Promise<RecordHabitCheckinResult> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validActivityId = requireEntityId(activityId, "activityId");
  const parsed = parseInput(recordHabitCheckinSchema, input);

  return uow.execute(async (repos) => {
    const habitCheckinRepo = requireHabitCheckinRepo(repos);
    const activity = await repos.activities.findById(
      validUserId,
      validActivityId,
      { includeDeleted: false },
    );
    const habit = assertHabitActivity(activity, validActivityId);

    const serverNow = now();
    const todayIso = getHabitTodayIso(habit, fallbackTimezone, serverNow);
    if (parsed.expectedTodayDate !== undefined) {
      assertExpectedToday(parsed.expectedTodayDate, todayIso);
    }
    const occurrenceDate = parsed.occurrenceDate ?? todayIso;

    assertCanRecordHabitCheckin(
      habit,
      occurrenceDate,
      todayIso,
      parsed.recordedValue,
    );

    const existing = await habitCheckinRepo.findActiveByActivityAndDate(
      validUserId,
      validActivityId,
      occurrenceDate,
    );

    let savedCheckin: HabitCheckin;
    if (existing) {
      if (parsed.expectedCheckinId !== existing.id || parsed.baseServerRevision === undefined) {
        throw ConflictError.revisionConflict("The active habit check-in has changed", {
          activityId: validActivityId,
          occurrenceDate,
        });
      }
      assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
        entityType: "habit_checkin",
        id: existing.id,
      });

      const nextRevision = computeNextRevision(existing.serverRevision);
      savedCheckin = await habitCheckinRepo.update(validUserId, existing.id, {
        isCompleted: parsed.isCompleted,
        ...(parsed.recordedValue !== undefined
          ? { recordedValue: parsed.recordedValue }
          : {}),
        ...(parsed.note !== undefined ? { note: parsed.note } : {}),
        recordedAt: serverNow,
        ...(parsed.clientRecordedAt !== undefined
          ? { clientRecordedAt: parsed.clientRecordedAt }
          : {}),
        updatedAt: serverNow,
        serverRevision: nextRevision,
        baseServerRevision: existing.serverRevision,
      });

      await repos.changeLog.append({
        userId: validUserId,
        entityType: "habit_checkin",
        entityId: savedCheckin.id,
        relatedEntityId: validActivityId,
        operationKind: "update",
        entityRevision: savedCheckin.serverRevision,
        payload: serializeForChangeLog({
          activityId: savedCheckin.activityId,
          occurrenceDate: savedCheckin.occurrenceDate,
          isCompleted: savedCheckin.isCompleted,
          recordedValue: savedCheckin.recordedValue,
          note: savedCheckin.note,
          recordedAt: savedCheckin.recordedAt,
          clientRecordedAt: savedCheckin.clientRecordedAt,
        }),
      });
    } else {
      if (parsed.baseServerRevision !== undefined || parsed.expectedCheckinId !== undefined) {
        throw ConflictError.revisionConflict(
          "Habit check-in was deleted or modified on another client",
          {
            entityType: "habit_checkin",
            activityId: validActivityId,
            occurrenceDate,
          },
        );
      }

      const entity = createHabitCheckinEntity({
        id: idGenerator(),
        userId: validUserId,
        activityId: validActivityId,
        occurrenceDate,
        isCompleted: parsed.isCompleted,
        recordedValue: parsed.recordedValue ?? null,
        note: parsed.note ?? null,
        recordedAt: serverNow,
        clientRecordedAt: parsed.clientRecordedAt ?? null,
        now: serverNow,
      });

      savedCheckin = await habitCheckinRepo.create(entity);

      await repos.changeLog.append({
        userId: validUserId,
        entityType: "habit_checkin",
        entityId: savedCheckin.id,
        relatedEntityId: validActivityId,
        operationKind: "create",
        entityRevision: savedCheckin.serverRevision,
        payload: serializeForChangeLog({
          id: savedCheckin.id,
          activityId: savedCheckin.activityId,
          occurrenceDate: savedCheckin.occurrenceDate,
          isCompleted: savedCheckin.isCompleted,
          recordedValue: savedCheckin.recordedValue,
          note: savedCheckin.note,
          recordedAt: savedCheckin.recordedAt,
          clientRecordedAt: savedCheckin.clientRecordedAt,
        }),
      });
    }

    const activeCheckins = await habitCheckinRepo.listByActivity(
      validUserId,
      validActivityId,
      { includeDeleted: false },
    );

    const overview = buildHabitOverviewDto(habit, activeCheckins, {
      fallbackTimezone,
      now: serverNow,
    });

    return {
      checkin: savedCheckin,
      overview,
    };
  });
}

export async function listHabitCheckins(
  deps: UseCaseDeps,
  userId: string,
  activityId: string,
  query?: ListHabitCheckinsQueryInput,
  fallbackTimezone?: string | null,
): Promise<ListHabitCheckinsResult> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validActivityId = requireEntityId(activityId, "activityId");
  const parsed = parseInput(listHabitCheckinsQuerySchema, query ?? {});
  assertValidDateWindow(parsed.fromDate, parsed.toDate);

  return uow.execute(async (repos) => {
    const habitCheckinRepo = requireHabitCheckinRepo(repos);
    const activity = await repos.activities.findById(
      validUserId,
      validActivityId,
      { includeDeleted: false },
    );
    const habit = assertHabitActivity(activity, validActivityId);

    const serverNow = now();
    const todayIso = getHabitTodayIso(habit, fallbackTimezone, serverNow);
    const toDate = parsed.toDate ?? todayIso;
    const fromDate = parsed.fromDate ?? addDaysToIsoDate(toDate, 1 - MAX_HABIT_WINDOW_DAYS);
    assertValidHabitDateWindow(fromDate, toDate);

    const checkins = await habitCheckinRepo.listByActivity(
      validUserId,
      validActivityId,
      { fromDate, toDate, includeDeleted: parsed.includeDeleted },
    );

    // Lifetime streaks need the active history independently of the response window.
    const allActiveCheckins = await habitCheckinRepo.listByActivity(
      validUserId, validActivityId, { includeDeleted: false },
    );

    const overview = buildHabitOverviewDto(habit, allActiveCheckins, {
      fallbackTimezone,
      now: serverNow,
      fromDate: parsed.fromDate,
      toDate: parsed.toDate,
    });

    return {
      checkins,
      overview,
    };
  });
}

export async function deleteHabitCheckin(
  deps: UseCaseDeps,
  userId: string,
  activityId: string,
  checkinId: string,
  input?: DeleteHabitCheckinInput,
  fallbackTimezone?: string | null,
): Promise<HabitCheckin> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validActivityId = requireEntityId(activityId, "activityId");
  const validCheckinId = requireEntityId(checkinId, "checkinId");
  const { baseServerRevision, expectedTodayDate } = parseInput(deleteHabitCheckinSchema, input ?? {});

  return uow.execute(async (repos) => {
    const habitCheckinRepo = requireHabitCheckinRepo(repos);
    const activity = await repos.activities.findById(
      validUserId,
      validActivityId,
      { includeDeleted: false },
    );
    const habit = assertHabitActivity(activity, validActivityId);
    const timestamp = now();
    if (expectedTodayDate !== undefined) {
      assertExpectedToday(expectedTodayDate, getHabitTodayIso(habit, fallbackTimezone, timestamp));
    }

    const existing = await habitCheckinRepo.findById(
      validUserId,
      validCheckinId,
      { includeDeleted: false },
    );
    if (!existing || existing.activityId !== validActivityId) {
      throw NotFoundError.forEntity("habit_checkin", validCheckinId);
    }
    if (expectedTodayDate !== undefined && existing.occurrenceDate !== expectedTodayDate) {
      throw ConflictError.revisionConflict("The check-in does not belong to the current day", {
        expectedTodayDate,
        occurrenceDate: existing.occurrenceDate,
      });
    }

    assertNotDeleted(existing, "habit_checkin", validCheckinId);
    assertRevisionMatch(baseServerRevision, existing.serverRevision, {
      entityType: "habit_checkin",
      id: validCheckinId,
    });

    const nextRevision = computeNextRevision(existing.serverRevision);
    const deleted = await habitCheckinRepo.softDelete(
      validUserId,
      validCheckinId,
      {
        deletedAt: timestamp,
        updatedAt: timestamp,
        serverRevision: nextRevision,
        baseServerRevision: existing.serverRevision,
      },
    );

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "habit_checkin",
      entityId: deleted.id,
      relatedEntityId: deleted.activityId,
      operationKind: "delete",
      entityRevision: deleted.serverRevision,
      payload: {
        activityId: deleted.activityId,
        occurrenceDate: deleted.occurrenceDate,
        deletedAt: deleted.deletedAt?.toISOString() ?? timestamp.toISOString(),
      },
    });

    return deleted;
  });
}

export async function restoreHabitCheckin(
  deps: UseCaseDeps,
  userId: string,
  activityId: string,
  checkinId: string,
  input?: RevisionActionInput,
): Promise<HabitCheckin> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validActivityId = requireEntityId(activityId, "activityId");
  const validCheckinId = requireEntityId(checkinId, "checkinId");
  const baseServerRevision = parseRevisionAction(input);

  return uow.execute(async (repos) => {
    const habitCheckinRepo = requireHabitCheckinRepo(repos);
    const activity = await repos.activities.findById(
      validUserId,
      validActivityId,
      { includeDeleted: false },
    );
    assertHabitActivity(activity, validActivityId);

    const existing = await habitCheckinRepo.findById(
      validUserId,
      validCheckinId,
      { includeDeleted: true },
    );
    if (!existing || existing.activityId !== validActivityId) {
      throw NotFoundError.forEntity("habit_checkin", validCheckinId);
    }

    assertCanRestore(existing, "habit_checkin", validCheckinId);
    assertRevisionMatch(baseServerRevision, existing.serverRevision, {
      entityType: "habit_checkin",
      id: validCheckinId,
    });

    const conflicting = await habitCheckinRepo.findActiveByActivityAndDate(
      validUserId,
      existing.activityId,
      existing.occurrenceDate,
    );
    if (conflicting && conflicting.id !== existing.id) {
      throw new ConflictError(
        "An active check-in already exists for this habit and occurrence date",
        {
          code: "DUPLICATE_CHECKIN",
          details: {
            activityId: existing.activityId,
            occurrenceDate: existing.occurrenceDate,
            existingCheckinId: conflicting.id,
          },
        },
      );
    }

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const restored = await habitCheckinRepo.restore(
      validUserId,
      validCheckinId,
      {
        updatedAt: timestamp,
        serverRevision: nextRevision,
        baseServerRevision: existing.serverRevision,
      },
    );

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "habit_checkin",
      entityId: restored.id,
      relatedEntityId: restored.activityId,
      operationKind: "restore",
      entityRevision: restored.serverRevision,
      payload: {
        activityId: restored.activityId,
        occurrenceDate: restored.occurrenceDate,
        deletedAt: null,
      },
    });

    return restored;
  });
}

export async function listHabitsOverview(
  deps: UseCaseDeps,
  userId: string,
  query?: HabitOverviewQueryInput,
  fallbackTimezone?: string | null,
): Promise<readonly HabitOverviewDto[]> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(habitOverviewQuerySchema, query ?? {});
  assertValidDateWindow(parsed.fromDate, parsed.toDate);

  return uow.execute(async (repos) => {
    const habitCheckinRepo = requireHabitCheckinRepo(repos);
    const serverNow = now();

    const habits = await repos.activities.list(validUserId, {
      type: "habit",
      includeArchived: false,
      includeDeleted: false,
    });
    const activeHabits = habits.filter(
      (habit) => habit.completionState !== "cancelled",
    );

    if (activeHabits.length === 0) {
      if (parsed.fromDate !== undefined || parsed.toDate !== undefined) {
        const effectiveTz =
          fallbackTimezone && isValidIanaTimeZone(fallbackTimezone)
            ? fallbackTimezone
            : DEFAULT_TIMEZONE;
        const todayIso = formatLocalIsoDate(serverNow, effectiveTz);
        const resolvedToDate = parsed.toDate ?? todayIso;
        const resolvedFromDate =
          parsed.fromDate ??
          addDaysToIsoDate(resolvedToDate, -(parsed.days - 1));
        assertValidHabitDateWindow(resolvedFromDate, resolvedToDate);
      }
      return [];
    }

    const allActiveCheckins = await habitCheckinRepo.listActiveForActivities(
      validUserId,
      activeHabits.map((habit) => habit.id),
    );

    const checkinsByActivityId = new Map<string, HabitCheckin[]>();
    for (const checkin of allActiveCheckins) {
      const group = checkinsByActivityId.get(checkin.activityId);
      if (group) {
        group.push(checkin);
      } else {
        checkinsByActivityId.set(checkin.activityId, [checkin]);
      }
    }

    return activeHabits.map((habit) =>
      buildHabitOverviewDto(
        habit,
        checkinsByActivityId.get(habit.id) ?? [],
        {
          fallbackTimezone,
          now: serverNow,
          windowDays: parsed.days,
          fromDate: parsed.fromDate,
          toDate: parsed.toDate,
        },
      ),
    );
  });
}
