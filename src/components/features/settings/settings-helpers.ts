"use client";

import * as React from "react";
import {
  BookOpen,
  Briefcase,
  Compass,
  HeartPulse,
  Sparkles,
  Sprout,
  Target,
  Users,
} from "lucide-react";
import { ApiClientError } from "@/components/lib/api-client";
import {
  DEFAULT_TIMEZONE,
  formatJalaliDate,
  toPersianDigits,
} from "@/shared/date-time";

export interface ColorPaletteOption {
  readonly hex: string;
  readonly label: string;
}

export const BOTANICAL_COLORS: readonly ColorPaletteOption[] = [
  { hex: "#52B788", label: "سبز برگ" },
  { hex: "#1B4332", label: "جنگل عمیق" },
  { hex: "#4EA8DE", label: "آبی آسمان" },
  { hex: "#E09F3E", label: "کهربایی گرم" },
  { hex: "#9D8DF1", label: "اسطوخودوس" },
  { hex: "#E07A5F", label: "سفالین" },
];

export interface LifeAreaIconOption {
  readonly key: string;
  readonly label: string;
  readonly Icon: React.ComponentType<{ className?: string }>;
}

export const LIFE_AREA_ICONS: readonly LifeAreaIconOption[] = [
  { key: "heart-pulse", label: "سلامت", Icon: HeartPulse },
  { key: "book-open", label: "یادگیری", Icon: BookOpen },
  { key: "briefcase", label: "کار و مالی", Icon: Briefcase },
  { key: "sparkles", label: "رشد فردی", Icon: Sparkles },
  { key: "users", label: "روابط", Icon: Users },
  { key: "sprout", label: "طبیعت", Icon: Sprout },
  { key: "target", label: "هدف", Icon: Target },
  { key: "compass", label: "مسیر", Icon: Compass },
];

export function resolveLifeAreaIcon(
  iconKey: string | null,
): React.ComponentType<{ className?: string }> {
  const found = LIFE_AREA_ICONS.find((item) => item.key === iconKey);
  return found?.Icon ?? Sprout;
}

export function formatNumberFa(value: number): string {
  return toPersianDigits(value);
}

export function formatJalaliTimestamp(isoTimestamp: string): string {
  return formatJalaliDate(isoTimestamp, DEFAULT_TIMEZONE, {
    style: "full",
    includeTime: true,
  });
}

function subscribeClock(): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const timer = window.setInterval(() => {
    // Keep client clock snapshot periodic.
  }, 30_000);
  return () => window.clearInterval(timer);
}

function getClientClockKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${now.getUTCMonth()}-${now.getUTCDate()}-${now.getUTCHours()}-${now.getUTCMinutes()}`;
}

function getServerClockKey(): string | null {
  return null;
}

export function useClientClockReady(): string | null {
  return React.useSyncExternalStore(
    subscribeClock,
    getClientClockKey,
    getServerClockKey,
  );
}

export function translateSettingsApiError(
  error: unknown,
  entityLabel = "مورد",
): {
  readonly title: string;
  readonly description: string;
  readonly shouldRefresh?: boolean;
} {
  if (error instanceof ApiClientError) {
    switch (error.code) {
      case "NAME_CONFLICT":
        return {
          title: `تداخل نام ${entityLabel}`,
          description: `یک ${entityLabel} فعال با این نام از قبل وجود دارد. نام دیگری انتخاب کنید.`,
        };
      case "REVISION_CONFLICT":
        return {
          title: "تضاد نسخه رخ داد",
          description:
            "این مورد جای دیگری تغییر کرده است. فهرست با آخرین وضعیت همگام‌سازی می‌شود.",
          shouldRefresh: true,
        };
      case "VALIDATION_ERROR":
        return {
          title: "اطلاعات نامعتبر است",
          description: "لطفاً نام و فیلدهای واردشده را بررسی کنید.",
        };
      case "NOT_FOUND":
        return {
          title: `${entityLabel} پیدا نشد`,
          description: "ممکن است این مورد پیش‌تر حذف شده باشد.",
          shouldRefresh: true,
        };
      case "SERVICE_UNAVAILABLE":
        return {
          title: "سرویس پایگاه داده در دسترس نیست",
          description: "اتصال به PostgreSQL با خطا مواجه شد.",
        };
      case "NETWORK_ERROR":
        return {
          title: "خطای ارتباط با سرور",
          description: "اتصال به سرور LifeOS برقرار نشد.",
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
