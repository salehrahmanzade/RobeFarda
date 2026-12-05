"use client";

import * as React from "react";
import {
  ApiClientError,
  type ActivityRecord,
  type HabitCheckinRecord,
  type HabitOverviewRecord,
} from "@/components/lib/api-client";
import type {
  ActivityTypeDto,
  CompletionStateDto,
  HabitDayStatusDto,
} from "@/shared/contracts";
import {
  DEFAULT_TIMEZONE,
  addDaysToIsoDate,
  formatJalaliDate,
  formatLocalIsoDate,
  getLocalDateParts,
  toPersianDigits,
} from "@/shared/date-time";

export type TodayTabKey = "my_day" | "all_open" | "archived_deleted";

export interface ActivityTypeMeta {
  readonly label: string;
  readonly pluralLabel: string;
  readonly shortLabel: string;
  readonly tileBgClass: string;
  readonly tileTextClass: string;
  readonly badgeVariant: "sky" | "sage" | "lavender";
}

export const ACTIVITY_TYPE_META: Readonly<Record<ActivityTypeDto, ActivityTypeMeta>> = {
  task: {
    label: "کار زمان‌دار",
    pluralLabel: "کارهای زمان‌دار (Tasks)",
    shortLabel: "کار",
    tileBgClass: "bg-[var(--pill-sky-bg)]",
    tileTextClass: "text-[var(--pill-sky-text)]",
    badgeVariant: "sky",
  },
  todo: {
    label: "اقدام سریع",
    pluralLabel: "اقدامات سریع (Todos)",
    shortLabel: "اقدام",
    tileBgClass: "bg-[var(--pill-sage-bg)]",
    tileTextClass: "text-[var(--pill-sage-text)]",
    badgeVariant: "sage",
  },
  habit: {
    label: "عادت",
    pluralLabel: "عادت‌ها (Habits)",
    shortLabel: "عادت",
    tileBgClass: "bg-[var(--pill-lavender-bg)]",
    tileTextClass: "text-[var(--pill-lavender-text)]",
    badgeVariant: "lavender",
  },
};

export interface PriorityMeta {
  readonly label: string;
  readonly badgeVariant: "default" | "sky" | "sand" | "clay";
}

export const PRIORITY_META: Readonly<Record<number, PriorityMeta>> = {
  0: { label: "عادی", badgeVariant: "default" },
  1: { label: "متوسط", badgeVariant: "sky" },
  2: { label: "بالا", badgeVariant: "sand" },
  3: { label: "فوری", badgeVariant: "clay" },
};

export const COMPLETION_STATE_LABELS: Readonly<Record<CompletionStateDto, string>> = {
  open: "باز",
  completed: "تکمیل‌شده",
  cancelled: "لغوشده",
};

export const HABIT_DAY_STATUS_LABELS: Readonly<
  Record<HabitDayStatusDto, string>
> = {
  completed: "انجام شده",
  missed: "از دست رفته",
  pending: "در انتظار ثبت امروز",
  future: "آینده",
  unscheduled: "خارج از برنامه",
};

export interface HabitWeekdayPill {
  readonly dayOfWeek: number;
  readonly shortLabel: string;
  readonly fullLabel: string;
}

export const HABIT_WEEKDAY_PILLS: readonly HabitWeekdayPill[] = [
  { dayOfWeek: 6, shortLabel: "ش", fullLabel: "شنبه" },
  { dayOfWeek: 0, shortLabel: "ی", fullLabel: "یکشنبه" },
  { dayOfWeek: 1, shortLabel: "د", fullLabel: "دوشنبه" },
  { dayOfWeek: 2, shortLabel: "س", fullLabel: "سه‌شنبه" },
  { dayOfWeek: 3, shortLabel: "چ", fullLabel: "چهارشنبه" },
  { dayOfWeek: 4, shortLabel: "پ", fullLabel: "پنج‌شنبه" },
  { dayOfWeek: 5, shortLabel: "ج", fullLabel: "جمعه" },
];

export type HabitScheduleFrequencyMode = "daily" | "weekly";

export interface ParsedHabitScheduleRule {
  readonly mode: HabitScheduleFrequencyMode;
  readonly weekdays: readonly number[];
}

export function parseHabitScheduleRule(
  rule: Record<string, unknown> | null | undefined,
): ParsedHabitScheduleRule {
  if (!rule || Object.keys(rule).length === 0) {
    return { mode: "daily", weekdays: [] };
  }

  const rawFrequency =
    typeof rule.frequency === "string"
      ? rule.frequency.trim().toLowerCase()
      : typeof rule.kind === "string"
        ? rule.kind.trim().toLowerCase()
        : null;

  const rawWeekdays = rule.daysOfWeek ?? rule.byWeekday ?? rule.weekdays;
  if (
    rawFrequency === "weekly" ||
    rawFrequency === "weekdays" ||
    (rawFrequency === null && Array.isArray(rawWeekdays))
  ) {
    const validWeekdays = new Set<number>();
    if (Array.isArray(rawWeekdays)) {
      for (const item of rawWeekdays) {
        if (
          typeof item === "number" &&
          Number.isInteger(item) &&
          item >= 0 &&
          item <= 6
        ) {
          validWeekdays.add(item);
        }
      }
    }
    const orderedWeekdays = HABIT_WEEKDAY_PILLS.map((p) => p.dayOfWeek).filter(
      (dow) => validWeekdays.has(dow),
    );
    return { mode: "weekly", weekdays: orderedWeekdays };
  }

  return { mode: "daily", weekdays: [] };
}

export const PROFILE_DEFAULT_TIMEZONE_SENTINEL = "__profile_default__";

export const HABIT_TIMEZONE_PRESETS: readonly {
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

export function resolveEffectiveHabitTimezone(
  activity: Pick<ActivityRecord, "habitTimezone">,
  habitOverview?: Pick<HabitOverviewRecord, "effectiveTimezone"> | null,
  fallbackTimezone?: string | null,
): string {
  return (
    activity.habitTimezone ??
    habitOverview?.effectiveTimezone ??
    fallbackTimezone ??
    DEFAULT_TIMEZONE
  );
}

export interface HabitTodayMutationTarget {
  readonly effectiveTimezone: string;
  readonly liveTodayIso: string;
  readonly hasStaleOverview: boolean;
  readonly existingTodayCheckin: HabitCheckinRecord | null;
  readonly liveTodayStatus: HabitDayStatusDto | null;
}

export function resolveHabitTodayMutationTarget(
  activity: Pick<ActivityRecord, "habitTimezone">,
  habitOverview?: HabitOverviewRecord | null,
  now: Date = new Date(),
  fallbackTimezone?: string | null,
): HabitTodayMutationTarget {
  const effectiveTimezone = resolveEffectiveHabitTimezone(
    activity,
    habitOverview,
    fallbackTimezone,
  );
  const liveTodayIso = formatLocalIsoDate(now, effectiveTimezone);
  const hasStaleOverview = Boolean(
    habitOverview && habitOverview.todayIso !== liveTodayIso,
  );
  const existingTodayCheckin =
    habitOverview?.todayCheckin &&
    habitOverview.todayCheckin.occurrenceDate === liveTodayIso
      ? habitOverview.todayCheckin
      : null;
  const todayDaySummary =
    habitOverview?.days.find((d) => d.occurrenceDate === liveTodayIso) ?? null;
  const liveTodayStatus =
    todayDaySummary?.status ??
    (habitOverview && !hasStaleOverview ? habitOverview.todayStatus : null);

  return {
    effectiveTimezone,
    liveTodayIso,
    hasStaleOverview,
    existingTodayCheckin,
    liveTodayStatus,
  };
}

function subscribeToClock(onChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const timer = window.setInterval(onChange, 30_000);
  const handleFocus = () => onChange();
  const handleVisibilityChange = () => {
    if (
      typeof document !== "undefined" &&
      document.visibilityState === "visible"
    ) {
      onChange();
    }
  };
  window.addEventListener("focus", handleFocus);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", handleFocus);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  };
}

function getServerTodayIso(): string | null {
  return null;
}

export function useTodayIso(timezone: string): string | null {
  return React.useSyncExternalStore(
    subscribeToClock,
    () => formatLocalIsoDate(new Date(), timezone),
    getServerTodayIso,
  );
}

export function getTomorrowIso(todayIso: string): string {
  return addDaysToIsoDate(todayIso, 1);
}

export function getPersianGreeting(now: Date = new Date(), timezone = DEFAULT_TIMEZONE): string {
  const { hour } = getLocalDateParts(now, timezone);
  if (hour >= 5 && hour < 12) return "صبح بخیر";
  if (hour >= 12 && hour < 17) return "ظهر بخیر";
  if (hour >= 17 && hour < 21) return "عصر بخیر";
  return "شب بخیر";
}

export function formatJalaliShortDate(isoOrTimestamp: string): string {
  return formatJalaliDate(isoOrTimestamp, DEFAULT_TIMEZONE, {
    style: "medium",
    includeYear: false,
  });
}

export function formatJalaliFullDate(now: Date = new Date(), timezone = DEFAULT_TIMEZONE): string {
  return formatJalaliDate(now, timezone, { style: "full" });
}

export function isActiveActivity(item: ActivityRecord): boolean {
  return item.archivedAt === null && item.deletedAt === null;
}

export function isActivityInMyDay(
  item: ActivityRecord,
  todayIso: string | null,
): boolean {
  if (!isActiveActivity(item) || todayIso === null) {
    return false;
  }
  if (item.type === "habit") {
    return item.completionState !== "cancelled";
  }
  return item.plannedForDate === todayIso;
}

export function getActivityTabCounts(
  items: readonly ActivityRecord[],
  todayIso: string | null,
): Record<TodayTabKey, number> {
  let myDay = 0;
  let allOpen = 0;
  let archivedDeleted = 0;

  for (const item of items) {
    if (!isActiveActivity(item)) {
      archivedDeleted += 1;
      continue;
    }
    if (item.completionState === "open") {
      allOpen += 1;
    }
    if (isActivityInMyDay(item, todayIso)) {
      myDay += 1;
    }
  }

  return {
    my_day: myDay,
    all_open: allOpen,
    archived_deleted: archivedDeleted,
  };
}

export function getTodayProgressStats(
  items: readonly ActivityRecord[],
  todayIso: string | null,
  habitOverviewById: Readonly<Record<string, HabitOverviewRecord>> = {},
): {
  readonly completedCount: number;
  readonly totalCount: number;
  readonly cancelledCount: number;
  readonly percentage: number;
} {
  if (todayIso === null) {
    return {
      completedCount: 0,
      totalCount: 0,
      cancelledCount: 0,
      percentage: 0,
    };
  }

  let completedCount = 0;
  let openCount = 0;
  let cancelledCount = 0;

  for (const item of items) {
    if (!isActiveActivity(item)) {
      continue;
    }
    if (item.type === "habit") {
      if (item.completionState === "cancelled") {
        if (item.plannedForDate === todayIso) {
          cancelledCount += 1;
        }
        continue;
      }
      const overview = habitOverviewById[item.id];
      if (overview?.todayStatus === "completed") {
        completedCount += 1;
      } else {
        openCount += 1;
      }
      continue;
    }

    if (item.plannedForDate !== todayIso) {
      continue;
    }
    if (item.completionState === "completed") {
      completedCount += 1;
    } else if (item.completionState === "cancelled") {
      cancelledCount += 1;
    } else {
      openCount += 1;
    }
  }

  const totalCount = completedCount + openCount;
  const percentage =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    completedCount,
    totalCount,
    cancelledCount,
    percentage,
  };
}

export function formatNumberFa(value: number): string {
  return toPersianDigits(value);
}

export function translateTodayApiError(error: unknown): {
  readonly title: string;
  readonly description: string;
  readonly shouldRefresh?: boolean;
} {
  if (error instanceof ApiClientError) {
    switch (error.code) {
      case "REVISION_CONFLICT":
        return {
          title: "تضاد نسخه رخ داد",
          description:
            "این فعالیت جای دیگری ویرایش شده است. فهرست با آخرین نسخه همگام‌سازی می‌شود.",
          shouldRefresh: true,
        };
      case "IMMUTABLE_TYPE_VIOLATION":
        return {
          title: "تغییر مستقیم نوع مجاز نیست",
          description:
            "نوع فعالیت پس از ایجاد تغییرناپذیر است؛ از بخش «تبدیل نوع» در پنل جزئیات استفاده کنید.",
        };
      case "NAME_CONFLICT":
        return {
          title: "نام تکراری",
          description: "مورد فعالی با این نام از قبل وجود دارد.",
        };
      case "FUTURE_CHECKIN_NOT_ALLOWED":
        return {
          title: "ثبت برای تاریخ آینده مجاز نیست",
          description:
            "امکان ثبت چک‌این عادت برای روزهای آینده وجود ندارد؛ حداکثر تا تاریخ امروز مجاز است.",
        };
      case "DUPLICATE_CHECKIN":
        return {
          title: "ثبت تکراری برای این تاریخ",
          description:
            "برای این عادت در تاریخ انتخاب‌شده از قبل یک چک‌این فعال ثبت شده است.",
          shouldRefresh: true,
        };
      case "INVALID_LIFECYCLE_TRANSITION":
        return {
          title: "تغییر وضعیت مجاز نیست",
          description:
            "این تغییر وضعیت برای عادت یا وضعیت فعلی فعالیت مجاز نیست؛ تکمیل روزانه عادت فقط از طریق چک‌این انجام می‌شود.",
          shouldRefresh: true,
        };
      case "VALIDATION_ERROR":
        return {
          title: "اطلاعات نامعتبر است",
          description: "لطفاً عنوان یا مقادیر واردشده را بررسی کنید.",
        };
      case "NOT_FOUND":
        return {
          title: "فعالیت پیدا نشد",
          description: "ممکن است این مورد پیش‌تر حذف شده باشد.",
          shouldRefresh: true,
        };
      case "NETWORK_ERROR":
        return {
          title: "خطای ارتباط با سرور",
          description: "دسترسی به سرور LifeOS برقرار نشد. دوباره تلاش کنید.",
        };
      default:
        return {
          title: "خطا در انجام عملیات",
          description: error.message || "درخواست با خطا مواجه شد.",
        };
    }
  }

  return {
    title: "خطای غیرمنتظره",
    description:
      error instanceof Error ? error.message : "عملیات با خطا مواجه شد.",
  };
}
