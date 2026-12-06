import {
  type CalendarSystemDto,
  type CreateRecurringGroupInput,
  type EditRecurringFollowingInput,
  type MonthDayOverflowPolicyDto,
  type RecurrenceActivityTypeDto,
  type RecurrenceFrequencyDto,
  type RecurrenceRuleInput,
  type RecurringGroupStateDto,
  recurrenceRuleSchema,
} from "@/shared/contracts";
import type {
  ActivityRecord,
  RecurringActivityGroupRecord,
} from "@/shared/api/client";
import {
  DEFAULT_TIMEZONE,
  JALALI_MONTH_NAMES,
  addDaysToIsoDate,
  compareIsoDates,
  formatJalaliDate,
  formatLocalIsoDate,
  getLocalDateParts,
  isValidIanaTimeZone,
  isValidIsoDate,
  parseIsoDate,
  resolveLocalDateTimeUtc,
  toCalendarDateParts,
  toPersianDigits,
} from "@/shared/date-time";

export const CALENDAR_SYSTEM_LABELS: Readonly<Record<CalendarSystemDto, string>> =
  {
    jalali: "تقویم شمسی",
    gregorian: "تقویم میلادی",
  };

export const OVERFLOW_POLICY_LABELS: Readonly<
  Record<MonthDayOverflowPolicyDto, string>
> = {
  skip: "رد کردن ماه‌های کوتاه‌تر",
  clamp_last_day: "انتقال به آخرین روز ماه",
};

export const RECURRENCE_FREQUENCY_LABELS: Readonly<
  Record<RecurrenceFrequencyDto, string>
> = {
  daily: "روزانه",
  weekly: "هفتگی",
  monthly: "ماهانه",
  yearly: "سالانه",
};

export const RECURRING_GROUP_STATE_LABELS: Readonly<
  Record<RecurringGroupStateDto, string>
> = {
  active: "فعال",
  stopped: "متوقف‌شده",
  archived: "آرشیوشده",
};

export const RECURRENCE_OVERRIDDEN_FIELD_LABELS: Readonly<
  Record<string, string>
> = {
  title: "عنوان",
  description: "توضیحات",
  scheduledAt: "زمان‌بندی",
  dueAt: "مهلت",
  isAllDay: "تمام‌روز",
  isStarred: "ستاره",
  priority: "اولویت",
  estimatedDurationSeconds: "مدت تخمینی",
  completionState: "وضعیت انجام",
  plannedForDate: "امروز من",
  deletedAt: "حذف تکی نوبت",
};

export const GREGORIAN_MONTH_NAMES_FA: readonly string[] = [
  "ژانویه",
  "فوریه",
  "مارس",
  "آوریل",
  "مه",
  "ژوئن",
  "ژوئیه",
  "اوت",
  "سپتامبر",
  "اکتبر",
  "نوامبر",
  "دسامبر",
];

export interface RecurrenceWeekdayPill {
  readonly dayOfWeek: number;
  readonly shortLabel: string;
  readonly fullLabel: string;
}

/** Saturday-first 7-day order matching DESIGN.md (`ش ی د س چ پ ج`). */
export const RECURRENCE_WEEKDAY_PILLS: readonly RecurrenceWeekdayPill[] = [
  { dayOfWeek: 6, shortLabel: "ش", fullLabel: "شنبه" },
  { dayOfWeek: 0, shortLabel: "ی", fullLabel: "یکشنبه" },
  { dayOfWeek: 1, shortLabel: "د", fullLabel: "دوشنبه" },
  { dayOfWeek: 2, shortLabel: "س", fullLabel: "سه‌شنبه" },
  { dayOfWeek: 3, shortLabel: "چ", fullLabel: "چهارشنبه" },
  { dayOfWeek: 4, shortLabel: "پ", fullLabel: "پنج‌شنبه" },
  { dayOfWeek: 5, shortLabel: "ج", fullLabel: "جمعه" },
];

export const RECURRENCE_TIMEZONE_PRESETS: readonly {
  readonly value: string;
  readonly label: string;
}[] = [
  { value: "Asia/Tehran", label: "تهران (Asia/Tehran)" },
  { value: "UTC", label: "هماهنگ جهانی (UTC)" },
  { value: "Europe/Berlin", label: "برلین (Europe/Berlin)" },
  { value: "Europe/London", label: "لندن (Europe/London)" },
  { value: "America/New_York", label: "نیویورک (America/New_York)" },
  { value: "Asia/Dubai", label: "دبی (Asia/Dubai)" },
];

export interface RecurrenceFormState {
  readonly title: string;
  readonly activityType: RecurrenceActivityTypeDto;
  readonly calendarSystem: CalendarSystemDto;
  readonly monthDayOverflowPolicy: MonthDayOverflowPolicyDto;
  readonly timezone: string;
  readonly startDateIso: string;
  readonly localTime: string;
  readonly isAllDay: boolean;
  readonly frequency: RecurrenceFrequencyDto;
  readonly interval: number;
  readonly weekdays: readonly number[];
  readonly monthDay: number | null;
  readonly month: number | null;
  readonly endsDateIso: string | null;
  readonly count: number | null;
  readonly priority: number;
  readonly horizonDays: number;
}

export interface CreateDefaultRecurrenceFormOptions {
  readonly title?: string;
  readonly activityType?: RecurrenceActivityTypeDto;
  readonly startDateIso?: string;
  readonly timezone?: string;
  readonly now?: Date;
}

const TIME_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

function normalizeTimeToHhMm(rawTime: string, fallback = "09:00"): string {
  const match = TIME_HHMM_RE.exec(rawTime.trim());
  if (!match) {
    return fallback;
  }
  const hh = match[1]!;
  const mm = match[2]!;
  const ss = match[3];
  if (ss !== undefined && ss !== "00") {
    return `${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}`;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function sanitizeWeekdays(
  weekdays: readonly number[],
  fallbackDayOfWeek: number,
): number[] {
  const validSet = new Set<number>();
  for (const dow of weekdays) {
    if (Number.isInteger(dow) && dow >= 0 && dow <= 6) {
      validSet.add(dow);
    }
  }
  if (validSet.size === 0) {
    validSet.add(fallbackDayOfWeek);
  }
  return [...validSet].sort((a, b) => a - b);
}

export function sortWeekdaysSaturdayFirst(
  weekdays: readonly number[],
): number[] {
  const allowed = new Set(weekdays);
  return RECURRENCE_WEEKDAY_PILLS.map((pill) => pill.dayOfWeek).filter((dow) =>
    allowed.has(dow),
  );
}

export function createDefaultRecurrenceFormState(
  options: CreateDefaultRecurrenceFormOptions = {},
): RecurrenceFormState {
  const timezone =
    options.timezone && isValidIanaTimeZone(options.timezone)
      ? options.timezone
      : DEFAULT_TIMEZONE;
  const now = options.now ?? new Date();
  const startDateIso =
    options.startDateIso && isValidIsoDate(options.startDateIso)
      ? options.startDateIso
      : formatLocalIsoDate(now, timezone);

  const calendarParts = toCalendarDateParts(startDateIso, "jalali");
  const anchorUtc = resolveLocalDateTimeUtc(startDateIso, "09:00", timezone);
  const localParts = getLocalDateParts(anchorUtc, timezone);

  return {
    title: options.title ?? "",
    activityType: options.activityType ?? "task",
    calendarSystem: "jalali",
    monthDayOverflowPolicy: "skip",
    timezone,
    startDateIso,
    localTime: "09:00",
    isAllDay: false,
    frequency: "daily",
    interval: 1,
    weekdays: [localParts.dayOfWeek],
    monthDay: calendarParts.day,
    month: calendarParts.month,
    endsDateIso: null,
    count: null,
    priority: 0,
    horizonDays: 60,
  };
}

export function validateRecurrenceFormState(
  form: RecurrenceFormState,
): string | null {
  if (form.title.trim().length === 0) {
    return "عنوان فعالیت تکرارشونده نمی‌تواند خالی باشد.";
  }
  if (!isValidIanaTimeZone(form.timezone)) {
    return "منطقه زمانی انتخاب‌شده معتبر نیست.";
  }
  if (!isValidIsoDate(form.startDateIso)) {
    return "تاریخ شروع معتبر نیست.";
  }
  if (!form.isAllDay && !TIME_HHMM_RE.test(form.localTime.trim())) {
    return "ساعت اجرا باید در قالب HH:MM وارد شود.";
  }
  if (!Number.isInteger(form.interval) || form.interval < 1 || form.interval > 365) {
    return "فاصله تکرار باید عددی بین ۱ تا ۳۶۵ باشد.";
  }
  if (form.frequency === "weekly" && form.weekdays.length === 0) {
    return "برای تکرار هفتگی حداقل یک روز هفته را انتخاب کنید.";
  }
  if (
    (form.frequency === "monthly" || form.frequency === "yearly") &&
    form.monthDay !== null &&
    (!Number.isInteger(form.monthDay) || form.monthDay < 1 || form.monthDay > 31)
  ) {
    return "روز ماه باید بین ۱ تا ۳۱ باشد.";
  }
  if (
    form.frequency === "yearly" &&
    form.month !== null &&
    (!Number.isInteger(form.month) || form.month < 1 || form.month > 12)
  ) {
    return "ماه سال باید بین ۱ تا ۱۲ باشد.";
  }
  if (form.endsDateIso !== null && form.endsDateIso.trim().length > 0) {
    if (!isValidIsoDate(form.endsDateIso.trim())) {
      return "تاریخ پایان معتبر نیست.";
    }
    if (compareIsoDates(form.endsDateIso.trim(), form.startDateIso) < 0) {
      return "تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.";
    }
  }
  if (
    form.count !== null &&
    (!Number.isInteger(form.count) || form.count < 1 || form.count > 1000)
  ) {
    return "تعداد نوبت‌ها باید بین ۱ تا ۱۰۰۰ باشد.";
  }
  return null;
}

function buildRulePayload(
  form: RecurrenceFormState,
  anchorInstant: Date,
): RecurrenceRuleInput {
  const trimmedTitle = form.title.trim();
  const normalizedLocalTime = form.isAllDay
    ? "00:00"
    : normalizeTimeToHhMm(form.localTime, "09:00");
  const interval = Math.max(1, Math.min(365, Math.trunc(form.interval || 1)));
  const anchorParts = getLocalDateParts(anchorInstant, form.timezone);
  const calendarParts = toCalendarDateParts(
    form.startDateIso,
    form.calendarSystem,
  );
  const normalizedEndsDateIso =
    form.endsDateIso && form.endsDateIso.trim().length > 0
      ? form.endsDateIso.trim()
      : null;
  const normalizedCount =
    form.count !== null && Number.isFinite(form.count) && form.count > 0
      ? Math.min(1000, Math.trunc(form.count))
      : null;

  const weekdays =
    form.frequency === "weekly"
      ? sanitizeWeekdays(form.weekdays, anchorParts.dayOfWeek)
      : undefined;

  const monthDay =
    form.frequency === "monthly" || form.frequency === "yearly"
      ? form.monthDay !== null &&
        Number.isInteger(form.monthDay) &&
        form.monthDay >= 1 &&
        form.monthDay <= 31
        ? form.monthDay
        : calendarParts.day
      : undefined;

  const month =
    form.frequency === "yearly"
      ? form.month !== null &&
        Number.isInteger(form.month) &&
        form.month >= 1 &&
        form.month <= 12
        ? form.month
        : calendarParts.month
      : undefined;

  return {
    frequency: form.frequency,
    interval,
    ...(weekdays !== undefined ? { weekdays } : {}),
    ...(monthDay !== undefined ? { monthDay } : {}),
    ...(month !== undefined ? { month } : {}),
    localTime: normalizedLocalTime,
    isAllDay: form.isAllDay,
    count: normalizedCount,
    untilDate: normalizedEndsDateIso,
    template: {
      title: trimmedTitle,
      priority: Math.max(0, Math.min(3, Math.trunc(form.priority))),
      isAllDay: form.isAllDay,
    },
  };
}

export function buildCreateRecurringGroupInput(
  form: RecurrenceFormState,
): CreateRecurringGroupInput {
  const trimmedTitle = form.title.trim();
  if (trimmedTitle.length === 0) {
    throw new RangeError("Recurring group title cannot be empty");
  }

  const timeStr = form.isAllDay
    ? "00:00"
    : normalizeTimeToHhMm(form.localTime, "09:00");
  const startsAtUtc = resolveLocalDateTimeUtc(
    form.startDateIso,
    timeStr,
    form.timezone,
  );

  const normalizedEndsDateIso =
    form.endsDateIso && form.endsDateIso.trim().length > 0
      ? form.endsDateIso.trim()
      : null;
  const endsAtIso =
    normalizedEndsDateIso !== null
      ? resolveLocalDateTimeUtc(
          normalizedEndsDateIso,
          "23:59:59",
          form.timezone,
        ).toISOString()
      : null;

  const horizonDays = Math.max(
    1,
    Math.min(365, Math.trunc(form.horizonDays || 60)),
  );

  return {
    title: trimmedTitle,
    activityType: form.activityType,
    calendarSystem: form.calendarSystem,
    monthDayOverflowPolicy: form.monthDayOverflowPolicy,
    timezone: form.timezone,
    startsAt: startsAtUtc.toISOString(),
    endsAt: endsAtIso,
    recurrenceRule: buildRulePayload(form, startsAtUtc),
    horizonDays,
  };
}

export interface BuildEditRecurringFollowingOptions {
  readonly baseServerRevision: number;
  readonly fromActivityId?: string;
  readonly anchorScheduledAt?: string | Date | null;
  readonly groupStartsAt?: string | Date | null;
  readonly effectiveFrom?: string | Date;
}

export function buildEditRecurringFollowingInput(
  form: RecurrenceFormState,
  options: BuildEditRecurringFollowingOptions,
): EditRecurringFollowingInput {
  const trimmedTitle = form.title.trim();
  if (trimmedTitle.length === 0) {
    throw new RangeError("Recurring group title cannot be empty");
  }

  const timeStr = form.isAllDay
    ? "00:00"
    : normalizeTimeToHhMm(form.localTime, "09:00");
  const formStartUtc = resolveLocalDateTimeUtc(
    form.startDateIso,
    timeStr,
    form.timezone,
  );

  let effectiveFromDate: Date;
  if (options.effectiveFrom !== undefined) {
    effectiveFromDate =
      options.effectiveFrom instanceof Date
        ? options.effectiveFrom
        : new Date(options.effectiveFrom);
  } else if (options.anchorScheduledAt) {
    const anchorDate =
      options.anchorScheduledAt instanceof Date
        ? options.anchorScheduledAt
        : new Date(options.anchorScheduledAt);
    const anchorIso = formatLocalIsoDate(anchorDate, form.timezone);
    effectiveFromDate =
      form.startDateIso === anchorIso &&
      formStartUtc.getTime() > anchorDate.getTime()
        ? anchorDate
        : formStartUtc;

    if (options.groupStartsAt) {
      const groupStart =
        options.groupStartsAt instanceof Date
          ? options.groupStartsAt
          : new Date(options.groupStartsAt);
      if (effectiveFromDate.getTime() < groupStart.getTime()) {
        effectiveFromDate = groupStart;
      }
    }
  } else {
    effectiveFromDate = formStartUtc;
  }

  const normalizedEndsDateIso =
    form.endsDateIso && form.endsDateIso.trim().length > 0
      ? form.endsDateIso.trim()
      : null;
  const endsAtIso =
    normalizedEndsDateIso !== null
      ? resolveLocalDateTimeUtc(
          normalizedEndsDateIso,
          "23:59:59",
          form.timezone,
        ).toISOString()
      : null;

  const horizonDays = Math.max(
    1,
    Math.min(365, Math.trunc(form.horizonDays || 60)),
  );

  return {
    ...(options.fromActivityId !== undefined
      ? { fromActivityId: options.fromActivityId }
      : {}),
    effectiveFrom: effectiveFromDate.toISOString(),
    title: trimmedTitle,
    calendarSystem: form.calendarSystem,
    monthDayOverflowPolicy: form.monthDayOverflowPolicy,
    timezone: form.timezone,
    endsAt: endsAtIso,
    recurrenceRule: buildRulePayload(form, formStartUtc),
    horizonDays,
    baseServerRevision: options.baseServerRevision,
  };
}

export function parseRecurrenceFormFromGroup(
  group: Pick<
    RecurringActivityGroupRecord,
    | "title"
    | "activityType"
    | "recurrenceRule"
    | "calendarSystem"
    | "monthDayOverflowPolicy"
    | "timezone"
    | "startsAt"
    | "endsAt"
  >,
  targetActivity?: Pick<
    ActivityRecord,
    "title" | "scheduledAt" | "isAllDay" | "priority"
  > | null,
): RecurrenceFormState {
  const timezone = isValidIanaTimeZone(group.timezone)
    ? group.timezone
    : DEFAULT_TIMEZONE;
  const anchorSource = targetActivity?.scheduledAt ?? group.startsAt;
  const startDateIso = formatLocalIsoDate(anchorSource, timezone);
  const anchorParts = getLocalDateParts(anchorSource, timezone);
  const calendarParts = toCalendarDateParts(startDateIso, group.calendarSystem);

  const parsedRuleResult = recurrenceRuleSchema.safeParse(group.recurrenceRule);
  const rule = parsedRuleResult.success ? parsedRuleResult.data : null;

  const isAllDay =
    rule?.isAllDay ??
    rule?.template?.isAllDay ??
    targetActivity?.isAllDay ??
    false;

  const derivedAnchorTime = `${pad2(anchorParts.hour)}:${pad2(anchorParts.minute)}`;
  const localTime = isAllDay
    ? "09:00"
    : normalizeTimeToHhMm(rule?.localTime ?? derivedAnchorTime, "09:00");

  const endsDateIso =
    rule?.untilDate ??
    (group.endsAt !== null
      ? formatLocalIsoDate(group.endsAt, timezone)
      : null);

  return {
    title:
      rule?.template?.title ??
      group.title ??
      targetActivity?.title ??
      "",
    activityType: group.activityType,
    calendarSystem: group.calendarSystem,
    monthDayOverflowPolicy: group.monthDayOverflowPolicy,
    timezone,
    startDateIso,
    localTime,
    isAllDay,
    frequency: rule?.frequency ?? "daily",
    interval: rule?.interval ?? 1,
    weekdays: rule?.weekdays
      ? sanitizeWeekdays(rule.weekdays, anchorParts.dayOfWeek)
      : [anchorParts.dayOfWeek],
    monthDay: rule?.monthDay ?? calendarParts.day,
    month: rule?.month ?? calendarParts.month,
    endsDateIso,
    count: rule?.count ?? null,
    priority: rule?.template?.priority ?? targetActivity?.priority ?? 0,
    horizonDays: 60,
  };
}

export function formatIsoDateInCalendarFa(
  isoDate: string,
  calendarSystem: CalendarSystemDto,
): string {
  if (!isValidIsoDate(isoDate)) {
    return isoDate;
  }
  if (calendarSystem === "jalali") {
    return formatJalaliDate(isoDate, DEFAULT_TIMEZONE, { style: "medium" });
  }
  const { year, month, day } = parseIsoDate(isoDate);
  const monthName = GREGORIAN_MONTH_NAMES_FA[month - 1] ?? String(month);
  return toPersianDigits(`${day} ${monthName} ${year}`);
}

export function formatRecurrenceRuleSummaryFa(
  group: Pick<
    RecurringActivityGroupRecord,
    | "calendarSystem"
    | "monthDayOverflowPolicy"
    | "timezone"
    | "recurrenceRule"
    | "startsAt"
    | "endsAt"
  >,
): string {
  const parsed = recurrenceRuleSchema.safeParse(group.recurrenceRule);
  const rule = parsed.success ? parsed.data : null;
  const frequency = rule?.frequency ?? "daily";
  const interval = rule?.interval ?? 1;
  const parts: string[] = [];

  if (frequency === "daily") {
    parts.push(interval === 1 ? "هر روز" : `هر ${toPersianDigits(interval)} روز`);
  } else if (frequency === "weekly") {
    const base =
      interval === 1 ? "هر هفته" : `هر ${toPersianDigits(interval)} هفته`;
    const sortedDays = sortWeekdaysSaturdayFirst(rule?.weekdays ?? []);
    if (sortedDays.length > 0) {
      const dayLabels = sortedDays
        .map(
          (dow) =>
            RECURRENCE_WEEKDAY_PILLS.find((pill) => pill.dayOfWeek === dow)
              ?.fullLabel ?? "",
        )
        .filter((label) => label.length > 0)
        .join("، ");
      parts.push(`${base} (${dayLabels})`);
    } else {
      parts.push(base);
    }
  } else if (frequency === "monthly") {
    const base =
      interval === 1 ? "هر ماه" : `هر ${toPersianDigits(interval)} ماه`;
    const dayLabel =
      rule?.monthDay !== undefined
        ? `روز ${toPersianDigits(rule.monthDay)}`
        : null;
    parts.push(dayLabel ? `${base} (${dayLabel})` : base);
  } else {
    const base =
      interval === 1 ? "هر سال" : `هر ${toPersianDigits(interval)} سال`;
    const monthName =
      rule?.month !== undefined
        ? group.calendarSystem === "jalali"
          ? JALALI_MONTH_NAMES[rule.month - 1]
          : GREGORIAN_MONTH_NAMES_FA[rule.month - 1]
        : undefined;
    if (monthName && rule?.monthDay !== undefined) {
      parts.push(`${base} (${toPersianDigits(rule.monthDay)} ${monthName})`);
    } else {
      parts.push(base);
    }
  }

  const isAllDay = rule?.isAllDay ?? rule?.template?.isAllDay ?? false;
  if (isAllDay) {
    parts.push("تمام‌روز");
  } else if (rule?.localTime) {
    parts.push(`ساعت ${toPersianDigits(normalizeTimeToHhMm(rule.localTime))}`);
  } else {
    const tz = isValidIanaTimeZone(group.timezone)
      ? group.timezone
      : DEFAULT_TIMEZONE;
    const anchorParts = getLocalDateParts(group.startsAt, tz);
    parts.push(
      `ساعت ${toPersianDigits(`${pad2(anchorParts.hour)}:${pad2(anchorParts.minute)}`)}`,
    );
  }

  parts.push(group.calendarSystem === "jalali" ? "شمسی" : "میلادی");

  if (
    (frequency === "monthly" || frequency === "yearly") &&
    group.monthDayOverflowPolicy === "clamp_last_day"
  ) {
    parts.push("انتقال به آخر ماه");
  }

  if (rule?.count !== null && rule?.count !== undefined) {
    parts.push(`${toPersianDigits(rule.count)} نوبت`);
  }

  const tz = isValidIanaTimeZone(group.timezone)
    ? group.timezone
    : DEFAULT_TIMEZONE;
  const untilIso =
    rule?.untilDate ??
    (group.endsAt !== null ? formatLocalIsoDate(group.endsAt, tz) : null);
  if (untilIso !== null) {
    parts.push(`تا ${formatIsoDateInCalendarFa(untilIso, group.calendarSystem)}`);
  }

  return parts.join(" · ");
}

export function getTomorrowIsoForZone(
  todayIso: string | null | undefined,
  timezone: string,
): string {
  const baseIso =
    todayIso && isValidIsoDate(todayIso)
      ? todayIso
      : formatLocalIsoDate(new Date(), timezone);
  return addDaysToIsoDate(baseIso, 1);
}
