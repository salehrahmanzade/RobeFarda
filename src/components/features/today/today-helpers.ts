"use client";

import * as React from "react";
import { ApiClientError, type ActivityRecord } from "@/components/lib/api-client";
import type { ActivityTypeDto, CompletionStateDto } from "@/shared/contracts";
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

function subscribeToClock(onChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const timer = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(timer);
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
    if (todayIso !== null && item.plannedForDate === todayIso) {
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
    if (!isActiveActivity(item) || item.plannedForDate !== todayIso) {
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
