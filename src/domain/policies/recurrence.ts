import { recurrenceRuleSchema } from "../../shared/contracts/recurrence";
import {
  assertValidIanaTimeZone,
  compareIsoDates,
  formatIsoDate,
  formatLocalIsoDate,
  fromCalendarDateParts,
  getGregorianDayOfWeek,
  getLocalDateParts,
  getWeekIndexForCalendar,
  gregorianToJdn,
  isValidIsoDate,
  jdnToGregorian,
  parseIsoDate,
  resolveLocalDateTimeUtc,
  resolveMonthlyOccurrenceIsoDate,
  resolveYearlyOccurrenceIsoDate,
  toCalendarDateParts,
} from "../../shared/date-time";
import type {
  CalendarSystem,
  MonthDayOverflowPolicy,
  RecurrenceRuleVersion,
  RecurringActivityGroup,
} from "../entities";
import { InvariantViolationError, ValidationError } from "../errors";

export const MAX_RECURRENCE_HORIZON_DAYS = 365;
export const DEFAULT_RECURRENCE_HORIZON_DAYS = 60;

export const RECURRENCE_OVERRIDABLE_FIELDS = [
  "title",
  "description",
  "scheduledAt",
  "dueAt",
  "isAllDay",
  "isStarred",
  "priority",
  "estimatedDurationSeconds",
  "completionState",
] as const;

export const RECURRENCE_DELETE_OVERRIDE_FIELD = "deletedAt" as const;
export const RECURRENCE_RULE_PRUNED_FIELD = "recurrenceRulePruned" as const;

export type RecurrenceOverridableField =
  (typeof RECURRENCE_OVERRIDABLE_FIELDS)[number];

export type NormalizedRecurrenceTemplate = {
  readonly title: string;
  readonly description: string | null;
  readonly priority: number;
  readonly estimatedDurationSeconds: number | null;
  readonly isAllDay: boolean;
  readonly isStarred: boolean;
  readonly dueOffsetSeconds: number | null;
};

export type NormalizedRecurrenceRule = {
  readonly frequency: "daily" | "weekly" | "monthly" | "yearly";
  readonly interval: number;
  readonly weekdays?: readonly number[];
  readonly monthDay?: number;
  readonly month?: number;
  readonly localTime: string;
  readonly isAllDay: boolean;
  readonly count: number | null;
  readonly untilDate: string | null;
  readonly template: NormalizedRecurrenceTemplate;
};

export type RecurrenceRuleVersionContext = {
  readonly timezone: string;
  readonly calendarSystem: CalendarSystem;
  readonly monthDayOverflowPolicy: MonthDayOverflowPolicy;
};

export type NormalizedRecurrenceRuleSnapshot = NormalizedRecurrenceRule &
  RecurrenceRuleVersionContext;

export interface ValidateNormalizeRuleContext {
  readonly startsAt: Date;
  readonly timezone: string;
  readonly calendarSystem: CalendarSystem;
  readonly monthDayOverflowPolicy?: MonthDayOverflowPolicy;
  readonly fallbackTitle?: string | null;
}

export function resolveRuleVersionContext(
  rawRule: Record<string, unknown>,
  fallback: RecurrenceRuleVersionContext,
): RecurrenceRuleVersionContext {
  const rawTz = rawRule.timezone;
  const timezone =
    typeof rawTz === "string" && rawTz.trim().length > 0 ? rawTz : fallback.timezone;
  try {
    assertValidIanaTimeZone(timezone);
  } catch (err) {
    throw new ValidationError("timezone must be a valid IANA timezone", {
      details: { field: "timezone", timezone },
      cause: err,
    });
  }

  const rawCal = rawRule.calendarSystem;
  const calendarSystem: CalendarSystem =
    rawCal === "gregorian" || rawCal === "jalali"
      ? rawCal
      : fallback.calendarSystem;

  const rawOverflow = rawRule.monthDayOverflowPolicy;
  const monthDayOverflowPolicy: MonthDayOverflowPolicy =
    rawOverflow === "skip" || rawOverflow === "clamp_last_day"
      ? rawOverflow
      : fallback.monthDayOverflowPolicy;

  return { timezone, calendarSystem, monthDayOverflowPolicy };
}

export function buildRuleVersionSnapshot(
  rule: NormalizedRecurrenceRule,
  context: RecurrenceRuleVersionContext,
): NormalizedRecurrenceRuleSnapshot {
  try {
    assertValidIanaTimeZone(context.timezone);
  } catch (err) {
    throw new ValidationError("timezone must be a valid IANA timezone", {
      details: { field: "timezone", timezone: context.timezone },
      cause: err,
    });
  }
  return {
    ...rule,
    timezone: context.timezone,
    calendarSystem: context.calendarSystem,
    monthDayOverflowPolicy: context.monthDayOverflowPolicy,
  };
}

export interface PlannedOccurrenceSlot {
  readonly scheduledAt: Date;
  readonly dueAt: Date | null;
  readonly occurrenceKey: string;
  readonly nominalLocalIso: string;
  readonly generatedByRuleVersion: number;
  readonly template: NormalizedRecurrenceTemplate;
}

export interface EnumerateRuleVersionOccurrencesInput {
  readonly group: Pick<
    RecurringActivityGroup,
    "title" | "calendarSystem" | "monthDayOverflowPolicy" | "timezone" | "endsAt"
  >;
  readonly ruleVersion: Pick<
    RecurrenceRuleVersion,
    "ruleVersion" | "effectiveFrom" | "ruleJson"
  >;
  readonly effectiveFrom: Date;
  readonly untilInstant: Date;
  readonly untilExclusive?: boolean;
  readonly maxCount?: number;
  readonly existingRuleAnchor?: Date;
  readonly excludedOccurrenceKeys?: ReadonlySet<string>;
}

export interface PlanGroupHorizonOccurrencesInput {
  readonly group: Pick<
    RecurringActivityGroup,
    | "title"
    | "calendarSystem"
    | "monthDayOverflowPolicy"
    | "timezone"
    | "startsAt"
    | "endsAt"
  >;
  readonly ruleVersions: readonly Pick<
    RecurrenceRuleVersion,
    "ruleVersion" | "effectiveFrom" | "ruleJson"
  >[];
  readonly windowStart: Date;
  readonly windowEnd: Date;
}

const MS_PER_DAY = 86_400_000;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function normalizeLocalTimeString(localTime: string): string {
  const match = TIME_RE.exec(localTime);
  if (!match) {
    throw new ValidationError(
      `Invalid localTime "${localTime}" (expected HH:mm or HH:mm:ss)`,
      { details: { field: "localTime", localTime } },
    );
  }
  const hh = match[1]!;
  const mm = match[2]!;
  const ss = match[3];
  if (ss === undefined || ss === "00") {
    return `${hh}:${mm}`;
  }
  return `${hh}:${mm}:${ss}`;
}

/**
 * Deterministic occurrence identity within a recurring group:
 * ALWAYS `${nominalLocalIso}T${isAllDay ? "00:00" : localTime}` with ZERO `ruleVersion`
 * so rule edits never create duplicate occurrences for the same slot.
 */
export function buildDeterministicOccurrenceKey(
  nominalLocalIso: string,
  localTime: string,
  isAllDay: boolean,
): string {
  if (!isValidIsoDate(nominalLocalIso)) {
    throw new ValidationError(
      `Invalid nominalLocalIso "${nominalLocalIso}" (expected YYYY-MM-DD)`,
      { details: { field: "nominalLocalIso", nominalLocalIso } },
    );
  }
  const timePart = isAllDay ? "00:00" : normalizeLocalTimeString(localTime);
  return `${nominalLocalIso}T${timePart}`;
}

export function mergeOverriddenFields(
  existing: readonly string[],
  added: readonly string[],
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const field of existing) {
    if (!seen.has(field)) {
      seen.add(field);
      merged.push(field);
    }
  }
  for (const field of added) {
    if (!seen.has(field)) {
      seen.add(field);
      merged.push(field);
    }
  }
  return merged;
}

export function validateAndNormalizeRecurrenceRule(
  rawRule: unknown,
  context: ValidateNormalizeRuleContext,
): NormalizedRecurrenceRule {
  try {
    assertValidIanaTimeZone(context.timezone);
  } catch (err) {
    throw new ValidationError("timezone must be a valid IANA timezone", {
      details: { field: "timezone", timezone: context.timezone },
      cause: err,
    });
  }

  if (
    !(context.startsAt instanceof Date) ||
    Number.isNaN(context.startsAt.getTime())
  ) {
    throw new ValidationError("startsAt must be a valid Date", {
      details: { field: "startsAt" },
    });
  }

  const parsedResult = recurrenceRuleSchema.safeParse(rawRule);
  if (!parsedResult.success) {
    throw new ValidationError("Invalid recurrence rule", {
      details: {
        issues: parsedResult.error.issues.map((issue) => ({
          path: issue.path.map(String).join("."),
          code: issue.code,
          message: issue.message,
        })),
      },
      cause: parsedResult.error,
    });
  }
  const parsed = parsedResult.data;

  const effectiveTimezone = parsed.timezone ?? context.timezone;
  const effectiveCalendarSystem = parsed.calendarSystem ?? context.calendarSystem;
  if (effectiveTimezone !== context.timezone) {
    try {
      assertValidIanaTimeZone(effectiveTimezone);
    } catch (err) {
      throw new ValidationError("timezone must be a valid IANA timezone", {
        details: { field: "timezone", timezone: effectiveTimezone },
        cause: err,
      });
    }
  }

  const anchorParts = getLocalDateParts(context.startsAt, effectiveTimezone);
  const isAllDay = parsed.isAllDay ?? parsed.template?.isAllDay ?? false;
  const derivedAnchorTime =
    anchorParts.second > 0
      ? `${pad2(anchorParts.hour)}:${pad2(anchorParts.minute)}:${pad2(anchorParts.second)}`
      : `${pad2(anchorParts.hour)}:${pad2(anchorParts.minute)}`;
  const localTime = isAllDay
    ? "00:00"
    : normalizeLocalTimeString(parsed.localTime ?? derivedAnchorTime);

  const templateTitle = (
    parsed.template?.title ??
    context.fallbackTitle ??
    ""
  ).trim();
  if (templateTitle.length === 0) {
    throw new ValidationError("Recurrence template title cannot be empty", {
      details: { field: "template.title" },
    });
  }

  const template: NormalizedRecurrenceTemplate = {
    title: templateTitle,
    description: parsed.template?.description ?? null,
    priority: parsed.template?.priority ?? 0,
    estimatedDurationSeconds: parsed.template?.estimatedDurationSeconds ?? null,
    isAllDay: parsed.template?.isAllDay ?? isAllDay,
    isStarred: parsed.template?.isStarred ?? false,
    dueOffsetSeconds: parsed.template?.dueOffsetSeconds ?? null,
  };

  let weekdays: readonly number[] | undefined;
  if (parsed.frequency === "weekly") {
    const rawWeekdays =
      parsed.weekdays && parsed.weekdays.length > 0
        ? parsed.weekdays
        : [anchorParts.dayOfWeek];
    weekdays = [...new Set(rawWeekdays)].sort((a, b) => a - b);
  }

  let monthDay: number | undefined;
  if (parsed.frequency === "monthly" || parsed.frequency === "yearly") {
    monthDay =
      parsed.monthDay ??
      (effectiveCalendarSystem === "jalali"
        ? anchorParts.jalaliDay
        : anchorParts.day);
  }

  let month: number | undefined;
  if (parsed.frequency === "yearly") {
    month =
      parsed.month ??
      (effectiveCalendarSystem === "jalali"
        ? anchorParts.jalaliMonth
        : anchorParts.month);
  }

  return {
    frequency: parsed.frequency,
    interval: parsed.interval,
    ...(weekdays !== undefined ? { weekdays } : {}),
    ...(monthDay !== undefined ? { monthDay } : {}),
    ...(month !== undefined ? { month } : {}),
    localTime,
    isAllDay,
    count: parsed.count ?? null,
    untilDate: parsed.untilDate ?? null,
    template,
  };
}

function isoDateToJdn(isoDate: string): number {
  const { year, month, day } = parseIsoDate(isoDate);
  return gregorianToJdn(year, month, day);
}

function jdnToIsoDate(jdn: number): string {
  const g = jdnToGregorian(jdn);
  return formatIsoDate(g.year, g.month, g.day);
}

export function enumerateRuleVersionOccurrences(
  input: EnumerateRuleVersionOccurrencesInput,
): readonly PlannedOccurrenceSlot[] {
  const { group, ruleVersion, maxCount, existingRuleAnchor } = input;
  const untilExclusive = input.untilExclusive ?? false;

  if (
    !(input.effectiveFrom instanceof Date) ||
    Number.isNaN(input.effectiveFrom.getTime()) ||
    !(input.untilInstant instanceof Date) ||
    Number.isNaN(input.untilInstant.getTime())
  ) {
    throw new ValidationError("effectiveFrom and untilInstant must be valid Dates");
  }

  if (maxCount !== undefined && maxCount <= 0) {
    return [];
  }

  const effectiveStart =
    input.effectiveFrom.getTime() >= ruleVersion.effectiveFrom.getTime()
      ? input.effectiveFrom
      : ruleVersion.effectiveFrom;

  const anchorInstant = existingRuleAnchor ?? ruleVersion.effectiveFrom;
  const versionContext = resolveRuleVersionContext(ruleVersion.ruleJson, group);
  const normalizedRule = validateAndNormalizeRecurrenceRule(
    ruleVersion.ruleJson,
    {
      startsAt: anchorInstant,
      timezone: versionContext.timezone,
      calendarSystem: versionContext.calendarSystem,
      monthDayOverflowPolicy: versionContext.monthDayOverflowPolicy,
      fallbackTitle: group.title,
    },
  );

  const effectiveMaxCount = Math.min(
    normalizedRule.count ?? Number.POSITIVE_INFINITY,
    maxCount ?? Number.POSITIVE_INFINITY,
  );
  if (effectiveMaxCount <= 0) {
    return [];
  }

  const maxHorizonInstant = new Date(
    effectiveStart.getTime() + MAX_RECURRENCE_HORIZON_DAYS * MS_PER_DAY,
  );
  let cappedEnd =
    input.untilInstant.getTime() <= maxHorizonInstant.getTime()
      ? input.untilInstant
      : maxHorizonInstant;
  let cappedExclusive =
    untilExclusive && cappedEnd.getTime() === input.untilInstant.getTime();

  if (group.endsAt !== null && group.endsAt.getTime() <= cappedEnd.getTime()) {
    if (group.endsAt.getTime() < cappedEnd.getTime()) {
      cappedEnd = group.endsAt;
      cappedExclusive = false;
    }
  }

  if (
    cappedExclusive
      ? effectiveStart.getTime() >= cappedEnd.getTime()
      : effectiveStart.getTime() > cappedEnd.getTime()
  ) {
    return [];
  }

  const startIso = formatLocalIsoDate(effectiveStart, versionContext.timezone);
  const endIso = formatLocalIsoDate(cappedEnd, versionContext.timezone);
  const anchorIso = formatLocalIsoDate(anchorInstant, versionContext.timezone);

  const effectiveEndIso =
    normalizedRule.untilDate !== null &&
    compareIsoDates(normalizedRule.untilDate, endIso) < 0
      ? normalizedRule.untilDate
      : endIso;

  if (compareIsoDates(startIso, effectiveEndIso) > 0) {
    return [];
  }

  const slots: PlannedOccurrenceSlot[] = [];
  const tryPushSlot = (nominalLocalIso: string): boolean => {
    if (compareIsoDates(nominalLocalIso, effectiveEndIso) > 0) {
      return false;
    }

    const scheduledAt = resolveLocalDateTimeUtc(
      nominalLocalIso,
      normalizedRule.isAllDay ? "00:00" : normalizedRule.localTime,
      versionContext.timezone,
    );

    if (scheduledAt.getTime() < effectiveStart.getTime()) {
      return true; // Continue scanning later dates
    }

    if (group.endsAt !== null && scheduledAt.getTime() > group.endsAt.getTime()) {
      return false;
    }

    if (
      cappedExclusive
        ? scheduledAt.getTime() >= cappedEnd.getTime()
        : scheduledAt.getTime() > cappedEnd.getTime()
    ) {
      return false;
    }

    const dueAt =
      normalizedRule.template.dueOffsetSeconds !== null
        ? new Date(
            scheduledAt.getTime() +
              normalizedRule.template.dueOffsetSeconds * 1000,
          )
        : null;

    const occurrenceKey = buildDeterministicOccurrenceKey(
      nominalLocalIso,
      normalizedRule.localTime,
      normalizedRule.isAllDay,
    );
    if (input.excludedOccurrenceKeys?.has(occurrenceKey)) {
      return true;
    }

    slots.push({
      scheduledAt,
      dueAt,
      occurrenceKey,
      nominalLocalIso,
      generatedByRuleVersion: ruleVersion.ruleVersion,
      template: normalizedRule.template,
    });

    return slots.length < effectiveMaxCount;
  };

  if (normalizedRule.frequency === "daily") {
    const anchorJdn = isoDateToJdn(anchorIso);
    const startJdn = Math.max(anchorJdn, isoDateToJdn(startIso));
    const endJdn = isoDateToJdn(effectiveEndIso);
    const rem = (startJdn - anchorJdn) % normalizedRule.interval;
    const firstJdn =
      rem === 0 ? startJdn : startJdn + (normalizedRule.interval - rem);

    for (
      let jdn = firstJdn;
      jdn <= endJdn;
      jdn += normalizedRule.interval
    ) {
      if (!tryPushSlot(jdnToIsoDate(jdn))) {
        break;
      }
    }
    return slots;
  }

  if (normalizedRule.frequency === "weekly") {
    const allowedWeekdays = new Set(normalizedRule.weekdays ?? []);
    const anchorWeekIdx = getWeekIndexForCalendar(
      anchorIso,
      versionContext.calendarSystem,
    );
    const startJdn = Math.max(isoDateToJdn(anchorIso), isoDateToJdn(startIso));
    const endJdn = isoDateToJdn(effectiveEndIso);

    for (let jdn = startJdn; jdn <= endJdn; jdn += 1) {
      const cursorIso = jdnToIsoDate(jdn);
      const weekIdx = getWeekIndexForCalendar(
        cursorIso,
        versionContext.calendarSystem,
      );
      const weekDiff = weekIdx - anchorWeekIdx;
      if (weekDiff < 0 || weekDiff % normalizedRule.interval !== 0) {
        continue;
      }
      const { year, month, day } = parseIsoDate(cursorIso);
      const dow = getGregorianDayOfWeek(year, month, day);
      if (!allowedWeekdays.has(dow)) {
        continue;
      }
      if (!tryPushSlot(cursorIso)) {
        break;
      }
    }
    return slots;
  }

  if (normalizedRule.frequency === "monthly") {
    const anchorCal = toCalendarDateParts(
      anchorIso,
      versionContext.calendarSystem,
    );
    const startCal = toCalendarDateParts(
      startIso,
      versionContext.calendarSystem,
    );
    const targetDay = normalizedRule.monthDay ?? anchorCal.day;
    const rawMonthDiff =
      (startCal.year - anchorCal.year) * 12 + (startCal.month - anchorCal.month);
    let initialMonthOffset = 0;
    if (rawMonthDiff > 0) {
      const rem = rawMonthDiff % normalizedRule.interval;
      initialMonthOffset =
        rem === 0
          ? rawMonthDiff
          : rawMonthDiff + (normalizedRule.interval - rem);
    }

    for (
      let monthOffset = initialMonthOffset;
      ;
      monthOffset += normalizedRule.interval
    ) {
      const zeroBased =
        anchorCal.year * 12 + (anchorCal.month - 1) + monthOffset;
      const targetYear = Math.floor(zeroBased / 12);
      const targetMonth = (((zeroBased % 12) + 12) % 12) + 1;
      const firstOfMonthIso = fromCalendarDateParts(
        versionContext.calendarSystem,
        targetYear,
        targetMonth,
        1,
      );
      if (compareIsoDates(firstOfMonthIso, effectiveEndIso) > 0) {
        break;
      }

      const candidateIso = resolveMonthlyOccurrenceIsoDate({
        calendarSystem: versionContext.calendarSystem,
        anchorYear: anchorCal.year,
        anchorMonth: anchorCal.month,
        monthOffset,
        targetDay,
        monthDayOverflowPolicy: versionContext.monthDayOverflowPolicy,
      });

      if (candidateIso === null) {
        continue;
      }
      if (compareIsoDates(candidateIso, startIso) < 0) {
        continue;
      }
      if (!tryPushSlot(candidateIso)) {
        break;
      }
    }
    return slots;
  }

  // yearly
  const anchorCal = toCalendarDateParts(anchorIso, versionContext.calendarSystem);
  const startCal = toCalendarDateParts(startIso, versionContext.calendarSystem);
  const targetMonth = normalizedRule.month ?? anchorCal.month;
  const targetDay = normalizedRule.monthDay ?? anchorCal.day;
  const rawYearDiff = startCal.year - anchorCal.year;
  let initialYearOffset = 0;
  if (rawYearDiff > 0) {
    const rem = rawYearDiff % normalizedRule.interval;
    initialYearOffset =
      rem === 0 ? rawYearDiff : rawYearDiff + (normalizedRule.interval - rem);
  }

  for (
    let yearOffset = initialYearOffset;
    ;
    yearOffset += normalizedRule.interval
  ) {
    const targetYear = anchorCal.year + yearOffset;
    const firstOfTargetMonthIso = fromCalendarDateParts(
      versionContext.calendarSystem,
      targetYear,
      targetMonth,
      1,
    );
    if (compareIsoDates(firstOfTargetMonthIso, effectiveEndIso) > 0) {
      break;
    }

    const candidateIso = resolveYearlyOccurrenceIsoDate({
      calendarSystem: versionContext.calendarSystem,
      anchorYear: anchorCal.year,
      yearOffset,
      targetMonth,
      targetDay,
      monthDayOverflowPolicy: versionContext.monthDayOverflowPolicy,
    });

    if (candidateIso === null) {
      continue;
    }
    if (compareIsoDates(candidateIso, startIso) < 0) {
      continue;
    }
    if (!tryPushSlot(candidateIso)) {
      break;
    }
  }

  return slots;
}

export function planGroupHorizonOccurrences(
  input: PlanGroupHorizonOccurrencesInput,
): readonly PlannedOccurrenceSlot[] {
  const { group, ruleVersions, windowStart, windowEnd } = input;

  if (
    !(windowStart instanceof Date) ||
    Number.isNaN(windowStart.getTime()) ||
    !(windowEnd instanceof Date) ||
    Number.isNaN(windowEnd.getTime())
  ) {
    throw new ValidationError("windowStart and windowEnd must be valid Dates");
  }

  if (ruleVersions.length === 0) {
    return [];
  }

  const effectiveWindowEnd =
    group.endsAt !== null && group.endsAt.getTime() < windowEnd.getTime()
      ? group.endsAt
      : windowEnd;

  if (effectiveWindowEnd.getTime() < windowStart.getTime()) {
    return [];
  }

  // Evaluate versions by descending precedence: any newer ruleVersion j > i
  // starting at T_j supersedes every earlier version i < j from T_j onward.
  const versionsAsc = [...ruleVersions].sort(
    (a, b) => a.ruleVersion - b.ruleVersion,
  );
  const nextBoundaryByVersion = new Map<number, number>();
  let earliestNewerBoundary = Number.POSITIVE_INFINITY;
  for (const version of [...versionsAsc].reverse()) {
    nextBoundaryByVersion.set(version.ruleVersion, earliestNewerBoundary);
    earliestNewerBoundary = Math.min(earliestNewerBoundary, version.effectiveFrom.getTime());
  }

  const planned: PlannedOccurrenceSlot[] = [];
  const seenOccurrenceKeys = new Set<string>();
  const hasCountLimit = versionsAsc.some(
    (version) => typeof version.ruleJson.count === "number",
  );
  // Keep keys close to the requested window when offsets on either side of a
  // version boundary map the same local slot to different UTC instants.
  const scanStart = hasCountLimit
    ? group.startsAt
    : new Date(windowStart.getTime() - 2 * MS_PER_DAY);
  let totalEmitted = 0;

  for (let i = 0; i < versionsAsc.length; i += 1) {
    const current = versionsAsc[i]!;

    const minLaterStartMs = nextBoundaryByVersion.get(current.ruleVersion) ?? Number.POSITIVE_INFINITY;

    const segmentStart =
      current.effectiveFrom.getTime() >= group.startsAt.getTime()
        ? current.effectiveFrom
        : group.startsAt;

    if (segmentStart.getTime() > effectiveWindowEnd.getTime()) {
      continue;
    }

    let segmentEnd = effectiveWindowEnd;
    let untilExclusive = false;

    if (minLaterStartMs <= effectiveWindowEnd.getTime()) {
      segmentEnd = new Date(minLaterStartMs);
      untilExclusive = true;
    }

    if (
      untilExclusive
        ? segmentStart.getTime() >= segmentEnd.getTime()
        : segmentStart.getTime() > segmentEnd.getTime()
    ) {
      continue;
    }

    const anchor = i === 0 ? group.startsAt : current.effectiveFrom;
    const versionContext = resolveRuleVersionContext(current.ruleJson, group);
    const normalized = validateAndNormalizeRecurrenceRule(current.ruleJson, {
      startsAt: anchor,
      timezone: versionContext.timezone,
      calendarSystem: versionContext.calendarSystem,
      monthDayOverflowPolicy: versionContext.monthDayOverflowPolicy,
      fallbackTitle: group.title,
    });

    if (
      (untilExclusive
        ? segmentEnd.getTime() <= scanStart.getTime()
        : segmentEnd.getTime() < scanStart.getTime())
    ) {
      continue;
    }

    let remainingCount: number | undefined;
    if (normalized.count !== null) {
      remainingCount = Math.max(0, normalized.count - totalEmitted);
      if (remainingCount === 0) {
        continue;
      }
    }

    const effectiveSegStart =
      scanStart.getTime() > segmentStart.getTime()
        ? scanStart
        : segmentStart;

    let cursorMs = effectiveSegStart.getTime();
    const segEndMs = segmentEnd.getTime();
    const chunkSpanMs = MAX_RECURRENCE_HORIZON_DAYS * MS_PER_DAY;
    let segmentEmitted = 0;

    while (untilExclusive ? cursorMs < segEndMs : cursorMs <= segEndMs) {
      const chunkEndMs = Math.min(segEndMs, cursorMs + chunkSpanMs);
      const isLastChunk = chunkEndMs === segEndMs;
      const chunkRemaining =
        remainingCount !== undefined
          ? Math.max(0, remainingCount - segmentEmitted)
          : undefined;
      if (chunkRemaining !== undefined && chunkRemaining === 0) {
        break;
      }

      const chunkSlots = enumerateRuleVersionOccurrences({
        group,
        ruleVersion: current,
        effectiveFrom: new Date(cursorMs),
        untilInstant: new Date(chunkEndMs),
        untilExclusive: isLastChunk ? untilExclusive : true,
        maxCount: chunkRemaining,
        existingRuleAnchor: anchor,
        excludedOccurrenceKeys: seenOccurrenceKeys,
      });

      for (const slot of chunkSlots) {
        // A zone change can place the same nominal wall-clock key on both sides of
        // a version boundary. The earlier segment keeps that occurrence identity.
        seenOccurrenceKeys.add(slot.occurrenceKey);
        segmentEmitted += 1;
        totalEmitted += 1;
        if (slot.scheduledAt.getTime() >= windowStart.getTime()) {
          planned.push(slot);
        }
      }

      if (isLastChunk) {
        break;
      }
      cursorMs = chunkEndMs;
    }
  }

  return planned.sort(
    (a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime(),
  );
}

export function assertRecurringGroupEditable(
  group: Pick<
    RecurringActivityGroup,
    "id" | "state" | "archivedAt" | "deletedAt"
  >,
): void {
  if (group.deletedAt !== null) {
    throw new InvariantViolationError(
      "Cannot modify a soft-deleted recurring activity group",
      {
        code: "INVALID_LIFECYCLE_TRANSITION",
        details: { id: group.id, deletedAt: group.deletedAt.toISOString() },
      },
    );
  }
  if (group.archivedAt !== null || group.state === "archived") {
    throw new InvariantViolationError(
      "Cannot modify an archived recurring activity group",
      {
        code: "INVALID_LIFECYCLE_TRANSITION",
        details: {
          id: group.id,
          state: group.state,
          archivedAt: group.archivedAt?.toISOString() ?? null,
        },
      },
    );
  }
  if (group.state !== "active") {
    throw new InvariantViolationError(
      `Cannot perform recurrence operation on group in state '${group.state}'`,
      {
        code: "INVALID_LIFECYCLE_TRANSITION",
        details: { id: group.id, state: group.state },
      },
    );
  }
}

export function assertRecurringGroupStoppable(
  group: Pick<
    RecurringActivityGroup,
    "id" | "state" | "archivedAt" | "deletedAt"
  >,
): void {
  if (group.deletedAt !== null) {
    throw new InvariantViolationError(
      "Cannot stop a soft-deleted recurring activity group",
      {
        code: "INVALID_LIFECYCLE_TRANSITION",
        details: { id: group.id, deletedAt: group.deletedAt.toISOString() },
      },
    );
  }
  if (group.archivedAt !== null || group.state === "archived") {
    throw new InvariantViolationError(
      "Cannot stop an archived recurring activity group",
      {
        code: "INVALID_LIFECYCLE_TRANSITION",
        details: {
          id: group.id,
          state: group.state,
          archivedAt: group.archivedAt?.toISOString() ?? null,
        },
      },
    );
  }
}
