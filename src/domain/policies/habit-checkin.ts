import {
  DEFAULT_TIMEZONE,
  addDaysToIsoDate,
  compareIsoDates,
  formatIsoDate,
  formatLocalIsoDate,
  getGregorianDayOfWeek,
  gregorianToJdn,
  isValidIanaTimeZone,
  isValidIsoDate,
  jdnToGregorian,
  parseIsoDate,
} from "../../shared/date-time";
import type { Activity, HabitCheckin } from "../entities";
import {
  MAX_HABIT_WINDOW_DAYS,
  isValidHabitRecordedValue,
} from "../../shared/contracts/activities";
import { InvariantViolationError, ValidationError } from "../errors";
import { assertNotDeleted } from "./lifecycle";

export { MAX_HABIT_WINDOW_DAYS } from "../../shared/contracts/activities";

export type HabitDayStatus =
  | "completed"
  | "missed"
  | "pending"
  | "future"
  | "unscheduled";


export interface HabitDaySummary {
  readonly occurrenceDate: string;
  readonly status: HabitDayStatus;
  readonly checkin: HabitCheckin | null;
}

export interface HabitSummary {
  readonly effectiveTimezone: string;
  readonly todayIso: string;
  readonly todayStatus: HabitDayStatus;
  readonly todayCheckin: HabitCheckin | null;
  readonly days: readonly HabitDaySummary[];
  readonly currentStreak: number;
  readonly bestStreak: number;
  readonly completedCount: number;
  readonly missedCount: number;
  readonly periodProgress: number;
}

export type HabitScheduleSubject = Pick<
  Activity,
  "habitScheduleRule" | "habitTimezone"
> & {
  readonly createdAt?: Date;
};

export interface EvaluateHabitDayStatusOptions {
  readonly habit?: Pick<
    Activity,
    "createdAt" | "habitScheduleRule" | "habitTimezone"
  >;
  readonly effectiveTimezone?: string;
}

export interface EvaluateHabitSummaryInput {
  readonly habit: Pick<
    Activity,
    | "id"
    | "type"
    | "habitScheduleRule"
    | "habitTimezone"
    | "createdAt"
    | "deletedAt"
    | "archivedAt"
    | "completionState"
  >;
  readonly checkins: readonly HabitCheckin[];
  readonly fallbackTimezone?: string | null;
  readonly now?: Date;
  readonly windowDays?: number;
  readonly fromDate?: string;
  readonly toDate?: string;
}

const DEFAULT_SUMMARY_WINDOW_DAYS = 14;
export const HABIT_PROGRESS_LOOKBACK_DAYS = 30;

const WEEKDAY_TOKEN_TO_INDEX: Readonly<Record<string, number>> = {
  sun: 0,
  sunday: 0,
  su: 0,
  mon: 1,
  monday: 1,
  mo: 1,
  tue: 2,
  tuesday: 2,
  tu: 2,
  wed: 3,
  wednesday: 3,
  we: 3,
  thu: 4,
  thursday: 4,
  th: 4,
  fri: 5,
  friday: 5,
  fr: 5,
  sat: 6,
  saturday: 6,
  sa: 6,
};

function assertValidIsoDateInput(date: string, field: string): void {
  if (!isValidIsoDate(date)) {
    throw new ValidationError(`${field} must be a valid YYYY-MM-DD date`, {
      details: { field, value: date },
    });
  }
}

function assertValidTimezoneInput(timezone: string): void {
  if (!isValidIanaTimeZone(timezone)) {
    throw new ValidationError("habitTimezone must be a valid IANA timezone", {
      details: { habitTimezone: timezone },
    });
  }
}

function isoDateDiffDays(fromDate: string, toDate: string): number {
  const from = parseIsoDate(fromDate);
  const to = parseIsoDate(toDate);
  return (
    gregorianToJdn(to.year, to.month, to.day) -
    gregorianToJdn(from.year, from.month, from.day)
  );
}

export function assertValidHabitDateWindow(
  fromDate?: string,
  toDate?: string,
): void {
  if (fromDate !== undefined) {
    assertValidIsoDateInput(fromDate, "fromDate");
  }
  if (toDate !== undefined) {
    assertValidIsoDateInput(toDate, "toDate");
  }
  if (fromDate === undefined || toDate === undefined) {
    return;
  }

  if (compareIsoDates(fromDate, toDate) > 0) {
    throw new ValidationError("fromDate must be on or before toDate", {
      details: { fromDate, toDate },
    });
  }

  const inclusiveDays = isoDateDiffDays(fromDate, toDate) + 1;
  if (inclusiveDays > MAX_HABIT_WINDOW_DAYS) {
    throw new ValidationError(
      `Date window must not exceed ${MAX_HABIT_WINDOW_DAYS} days`,
      {
        details: {
          fromDate,
          toDate,
          maxDays: MAX_HABIT_WINDOW_DAYS,
          actualDays: inclusiveDays,
        },
      },
    );
  }
}

function parseWeekdayToken(token: unknown): number | null {
  if (typeof token === "number") {
    return Number.isInteger(token) && token >= 0 && token <= 6 ? token : null;
  }
  if (typeof token === "string") {
    const normalized = token.trim().toLowerCase();
    if (/^[0-6]$/.test(normalized)) {
      return Number(normalized);
    }
    return WEEKDAY_TOKEN_TO_INDEX[normalized] ?? null;
  }
  return null;
}

export function resolveHabitTimezone(
  habit: Pick<Activity, "habitTimezone">,
  fallbackTimezone?: string | null,
): string {
  const effectiveTimezone =
    habit.habitTimezone ?? fallbackTimezone ?? DEFAULT_TIMEZONE;
  assertValidTimezoneInput(effectiveTimezone);
  return effectiveTimezone;
}

export function getHabitTodayIso(
  habit: Pick<Activity, "habitTimezone">,
  fallbackTimezone?: string | null,
  now: Date = new Date(),
): string {
  const effectiveTimezone = resolveHabitTimezone(habit, fallbackTimezone);
  return formatLocalIsoDate(now, effectiveTimezone);
}

export function isHabitScheduledOnDate(
  habit: Pick<Activity, "habitScheduleRule"> & {
    readonly habitTimezone?: string | null;
    readonly createdAt?: Date;
  },
  occurrenceDate: string,
  effectiveTimezone: string = resolveHabitTimezone({
    habitTimezone: habit.habitTimezone ?? null,
  }),
): boolean {
  assertValidIsoDateInput(occurrenceDate, "occurrenceDate");
  assertValidTimezoneInput(effectiveTimezone);

  const rule = habit.habitScheduleRule;
  if (!rule || Object.keys(rule).length === 0) {
    return true;
  }

  const rawType =
    typeof rule.frequency === "string"
      ? rule.frequency.trim().toLowerCase()
      : typeof rule.kind === "string"
        ? rule.kind.trim().toLowerCase()
        : null;

  if (rawType === "daily") {
    return true;
  }

  const rawWeekdays = rule.daysOfWeek ?? rule.byWeekday ?? rule.weekdays;
  if (
    rawType === "weekly" ||
    rawType === "weekdays" ||
    (rawType === null && Array.isArray(rawWeekdays))
  ) {
    if (!Array.isArray(rawWeekdays)) {
      return true;
    }
    const allowedWeekdays = new Set<number>();
    for (const token of rawWeekdays) {
      const parsed = parseWeekdayToken(token);
      if (parsed !== null) {
        allowedWeekdays.add(parsed);
      }
    }
    const { year, month, day } = parseIsoDate(occurrenceDate);
    const dow = getGregorianDayOfWeek(year, month, day);
    return allowedWeekdays.has(dow);
  }

  const rawInterval = rule.intervalDays ?? rule.interval;
  if (
    rawType === "interval" ||
    rawType === "every_n_days" ||
    (rawType === null && rawInterval !== undefined)
  ) {
    if (
      typeof rawInterval !== "number" ||
      !Number.isInteger(rawInterval) ||
      rawInterval < 1
    ) {
      return true;
    }
    const anchorIso =
      typeof rule.anchorDate === "string" && isValidIsoDate(rule.anchorDate)
        ? rule.anchorDate
        : habit.createdAt
          ? formatLocalIsoDate(habit.createdAt, effectiveTimezone)
          : occurrenceDate;
    const diffDays = isoDateDiffDays(anchorIso, occurrenceDate);
    return diffDays >= 0 && diffDays % rawInterval === 0;
  }

  return true;
}

function isExpectedOnDateWithCreatedIso(
  habit: Pick<Activity, "habitScheduleRule" | "habitTimezone" | "createdAt">,
  occurrenceDate: string,
  effectiveTimezone: string,
  habitCreatedIso: string,
): boolean {
  return (
    compareIsoDates(occurrenceDate, habitCreatedIso) >= 0 &&
    isHabitScheduledOnDate(habit, occurrenceDate, effectiveTimezone)
  );
}

export function isHabitExpectedOnDate(
  habit: Pick<Activity, "createdAt" | "habitScheduleRule" | "habitTimezone">,
  occurrenceDate: string,
  effectiveTimezone: string = resolveHabitTimezone(habit),
): boolean {
  assertValidIsoDateInput(occurrenceDate, "occurrenceDate");
  assertValidTimezoneInput(effectiveTimezone);
  const habitCreatedIso = formatLocalIsoDate(habit.createdAt, effectiveTimezone);
  return isExpectedOnDateWithCreatedIso(
    habit,
    occurrenceDate,
    effectiveTimezone,
    habitCreatedIso,
  );
}

export function evaluateHabitDayStatus(
  occurrenceDate: string,
  habitTodayIso: string,
  activeCheckin?:
    | (Pick<HabitCheckin, "isCompleted"> & { readonly deletedAt?: Date | null })
    | null,
  options?: EvaluateHabitDayStatusOptions,
): HabitDayStatus {
  assertValidIsoDateInput(occurrenceDate, "occurrenceDate");
  assertValidIsoDateInput(habitTodayIso, "habitTodayIso");

  if (activeCheckin && (activeCheckin.deletedAt ?? null) === null) {
    return activeCheckin.isCompleted ? "completed" : "missed";
  }

  const cmp = compareIsoDates(occurrenceDate, habitTodayIso);
  if (cmp > 0) {
    return "future";
  }

  if (options?.habit) {
    const effectiveTimezone =
      options.effectiveTimezone ?? resolveHabitTimezone(options.habit);
    if (!isHabitExpectedOnDate(options.habit, occurrenceDate, effectiveTimezone)) {
      return "unscheduled";
    }
  }

  if (cmp === 0) {
    return "pending";
  }
  return "missed";
}

export function assertCanRecordHabitCheckin(
  habit: Pick<
    Activity,
    "id" | "type" | "deletedAt" | "archivedAt" | "completionState"
  >,
  occurrenceDate: string,
  habitTodayIso: string,
  recordedValue?: number | null,
): void {
  if (habit.type !== "habit") {
    throw new InvariantViolationError(
      "Habit check-ins are only allowed on activities with type 'habit'",
      {
        code: "INVARIANT_VIOLATION",
        details: { id: habit.id, type: habit.type },
      },
    );
  }

  assertNotDeleted(habit, "activity", habit.id);

  if (habit.archivedAt !== null) {
    throw new InvariantViolationError(
      "Cannot record check-in for an archived habit",
      {
        code: "INVALID_LIFECYCLE_TRANSITION",
        details: {
          id: habit.id,
          archivedAt: habit.archivedAt.toISOString(),
        },
      },
    );
  }

  if (habit.completionState === "cancelled") {
    throw new InvariantViolationError(
      "Cannot record check-in for a cancelled habit",
      {
        code: "INVALID_LIFECYCLE_TRANSITION",
        details: {
          id: habit.id,
          completionState: habit.completionState,
        },
      },
    );
  }

  assertValidIsoDateInput(occurrenceDate, "occurrenceDate");
  assertValidIsoDateInput(habitTodayIso, "habitTodayIso");

  if (compareIsoDates(occurrenceDate, habitTodayIso) > 0) {
    throw new InvariantViolationError(
      `Cannot record habit check-in for future date ${occurrenceDate} (today is ${habitTodayIso})`,
      {
        code: "FUTURE_CHECKIN_NOT_ALLOWED",
        details: { occurrenceDate, habitTodayIso },
      },
    );
  }

  if (
    recordedValue !== undefined &&
    recordedValue !== null &&
    (typeof recordedValue !== "number" || !isValidHabitRecordedValue(recordedValue))
  ) {
    throw new ValidationError(
      "recordedValue must be a finite non-negative number up to 999999999.999 with at most 3 decimal places",
      {
        details: { field: "recordedValue", recordedValue },
      },
    );
  }
}

function indexActiveCheckins(
  activityId: string,
  checkins: readonly HabitCheckin[],
): Map<string, HabitCheckin> {
  const byDate = new Map<string, HabitCheckin>();
  for (const checkin of checkins) {
    if (checkin.deletedAt !== null || checkin.activityId !== activityId) {
      continue;
    }
    const existing = byDate.get(checkin.occurrenceDate);
    if (
      !existing ||
      checkin.updatedAt.getTime() >= existing.updatedAt.getTime()
    ) {
      byDate.set(checkin.occurrenceDate, checkin);
    }
  }
  return byDate;
}

function computeStreaks(
  habit: Pick<Activity, "createdAt" | "habitScheduleRule" | "habitTimezone">,
  effectiveTimezone: string,
  habitCreatedIso: string,
  activeByDate: ReadonlyMap<string, HabitCheckin>,
  todayIso: string,
): { readonly currentStreak: number; readonly bestStreak: number } {
  let minCompletedDate: string | null = null;
  for (const checkin of activeByDate.values()) {
    if (
      checkin.isCompleted &&
      compareIsoDates(checkin.occurrenceDate, todayIso) <= 0 &&
      (minCompletedDate === null ||
        compareIsoDates(checkin.occurrenceDate, minCompletedDate) < 0)
    ) {
      minCompletedDate = checkin.occurrenceDate;
    }
  }

  if (minCompletedDate === null) {
    return { currentStreak: 0, bestStreak: 0 };
  }

  const startParts = parseIsoDate(minCompletedDate);
  const endParts = parseIsoDate(todayIso);
  const startJdn = gregorianToJdn(
    startParts.year,
    startParts.month,
    startParts.day,
  );
  const endJdn = gregorianToJdn(endParts.year, endParts.month, endParts.day);

  let running = 0;
  let bestStreak = 0;

  for (let jdn = startJdn; jdn <= endJdn; jdn += 1) {
    const g = jdnToGregorian(jdn);
    const cursor = formatIsoDate(g.year, g.month, g.day);
    const checkin = activeByDate.get(cursor) ?? null;

    if (checkin !== null) {
      if (checkin.isCompleted) {
        running += 1;
        if (running > bestStreak) {
          bestStreak = running;
        }
      } else {
        running = 0;
      }
      continue;
    }

    if (cursor === todayIso) {
      continue;
    }

    if (
      isExpectedOnDateWithCreatedIso(
        habit,
        cursor,
        effectiveTimezone,
        habitCreatedIso,
      )
    ) {
      running = 0;
    }
  }

  return { currentStreak: running, bestStreak };
}

function computeRollingPeriodProgress(
  habit: Pick<Activity, "createdAt" | "habitScheduleRule" | "habitTimezone">,
  effectiveTimezone: string,
  habitCreatedIso: string,
  todayIso: string,
  activeByDate: ReadonlyMap<string, HabitCheckin>,
): number {
  const rollingMinStart = addDaysToIsoDate(
    todayIso,
    -(HABIT_PROGRESS_LOOKBACK_DAYS - 1),
  );

  let earliestCheckinInWindow: string | null = null;
  for (const date of activeByDate.keys()) {
    if (
      compareIsoDates(date, rollingMinStart) >= 0 &&
      compareIsoDates(date, todayIso) <= 0 &&
      (earliestCheckinInWindow === null ||
        compareIsoDates(date, earliestCheckinInWindow) < 0)
    ) {
      earliestCheckinInWindow = date;
    }
  }

  let windowStart =
    earliestCheckinInWindow !== null &&
    compareIsoDates(earliestCheckinInWindow, habitCreatedIso) < 0
      ? earliestCheckinInWindow
      : habitCreatedIso;

  if (compareIsoDates(windowStart, rollingMinStart) < 0) {
    windowStart = rollingMinStart;
  }
  if (compareIsoDates(windowStart, todayIso) > 0) {
    windowStart = todayIso;
  }

  let completed = 0;
  let denominator = 0;
  let cursor = windowStart;

  while (compareIsoDates(cursor, todayIso) <= 0) {
    const checkin = activeByDate.get(cursor);
    if (checkin !== undefined) {
      denominator += 1;
      if (checkin.isCompleted) {
        completed += 1;
      }
    } else if (
      compareIsoDates(cursor, todayIso) < 0 &&
      isExpectedOnDateWithCreatedIso(
        habit,
        cursor,
        effectiveTimezone,
        habitCreatedIso,
      )
    ) {
      denominator += 1;
    }
    cursor = addDaysToIsoDate(cursor, 1);
  }

  if (denominator === 0) {
    return 0;
  }

  return Math.round((completed / denominator) * 10000) / 100;
}

export function evaluateHabitSummary(
  input: EvaluateHabitSummaryInput,
): HabitSummary {
  const { habit, checkins, fallbackTimezone, fromDate, toDate } = input;
  if (habit.type !== "habit") {
    throw new InvariantViolationError(
      "Habit summary is only supported for activities with type 'habit'",
      {
        code: "INVARIANT_VIOLATION",
        details: { id: habit.id, type: habit.type },
      },
    );
  }

  const effectiveTimezone = resolveHabitTimezone(habit, fallbackTimezone);
  const currentNow = input.now ?? new Date();
  const todayIso = formatLocalIsoDate(currentNow, effectiveTimezone);
  const habitCreatedIso = formatLocalIsoDate(habit.createdAt, effectiveTimezone);

  const windowDays = input.windowDays ?? DEFAULT_SUMMARY_WINDOW_DAYS;
  if (
    !Number.isInteger(windowDays) ||
    windowDays < 1 ||
    windowDays > MAX_HABIT_WINDOW_DAYS
  ) {
    throw new ValidationError(
      `windowDays must be an integer between 1 and ${MAX_HABIT_WINDOW_DAYS}`,
      {
        details: { windowDays, maxDays: MAX_HABIT_WINDOW_DAYS },
      },
    );
  }

  if (toDate !== undefined) {
    assertValidIsoDateInput(toDate, "toDate");
  }
  if (fromDate !== undefined) {
    assertValidIsoDateInput(fromDate, "fromDate");
  }

  const resolvedToDate = toDate ?? todayIso;
  const resolvedFromDate =
    fromDate ?? addDaysToIsoDate(resolvedToDate, -(windowDays - 1));

  assertValidHabitDateWindow(resolvedFromDate, resolvedToDate);

  const activeByDate = indexActiveCheckins(habit.id, checkins);
  const days: HabitDaySummary[] = [];
  let completedCount = 0;
  let missedCount = 0;

  let cursor = resolvedFromDate;
  while (compareIsoDates(cursor, resolvedToDate) <= 0) {
    const checkin = activeByDate.get(cursor) ?? null;
    const status = evaluateHabitDayStatus(cursor, todayIso, checkin, {
      habit,
      effectiveTimezone,
    });
    if (status === "completed") {
      completedCount += 1;
    } else if (status === "missed") {
      missedCount += 1;
    }
    days.push({
      occurrenceDate: cursor,
      status,
      checkin,
    });
    cursor = addDaysToIsoDate(cursor, 1);
  }

  const todayCheckin = activeByDate.get(todayIso) ?? null;
  const todayStatus = evaluateHabitDayStatus(todayIso, todayIso, todayCheckin, {
    habit,
    effectiveTimezone,
  });
  const { currentStreak, bestStreak } = computeStreaks(
    habit,
    effectiveTimezone,
    habitCreatedIso,
    activeByDate,
    todayIso,
  );
  const periodProgress = computeRollingPeriodProgress(
    habit,
    effectiveTimezone,
    habitCreatedIso,
    todayIso,
    activeByDate,
  );

  return {
    effectiveTimezone,
    todayIso,
    todayStatus,
    todayCheckin,
    days,
    currentStreak,
    bestStreak,
    completedCount,
    missedCount,
    periodProgress,
  };
}
