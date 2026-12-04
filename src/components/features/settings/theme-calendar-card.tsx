"use client";

import * as React from "react";
import { CalendarDays, Check, Clock, Moon, Sun } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Separator,
  useTheme,
} from "@/components/ui";
import {
  DEFAULT_TIMEZONE,
  formatJalaliDate,
} from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import { useClientClockReady } from "./settings-helpers";

export function ThemeCalendarCard() {
  const { theme, setTheme } = useTheme();
  const clockKey = useClientClockReady();

  const now = clockKey !== null ? new Date() : null;
  const jalaliNow = now
    ? formatJalaliDate(now, DEFAULT_TIMEZONE, {
        style: "full",
        includeTime: true,
      })
    : "در حال بارگذاری...";
  const gregorianNow = now
    ? new Intl.DateTimeFormat("en-US", {
        timeZone: DEFAULT_TIMEZONE,
        dateStyle: "full",
        timeStyle: "short",
      }).format(now)
    : "...";

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>ظاهر و تقویم</CardTitle>
            <CardDescription>
              انتخاب تم بصری Canopy & Clarity و پیش‌نمایش تقویم شمسی
            </CardDescription>
          </div>
          <Badge variant="moss">fa-IR · RTL</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Theme Selector Cards */}
        <div
          role="radiogroup"
          aria-label="انتخاب تم محیط کار"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <button
            type="button"
            role="radio"
            aria-checked={theme === "light"}
            onClick={() => setTheme("light")}
            className={cn(
              "forest-transition flex cursor-pointer items-center justify-between gap-3 rounded-[18px] border p-4 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
              theme === "light"
                ? "border-[var(--accent-sprout)] bg-[var(--tint-moss)]/35 ring-2 ring-[var(--accent-sprout)]/20"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 hover:border-[var(--accent-sprout)]/50",
            )}
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#DCE7E0] bg-[#F4F7F5] text-[#1B4332]"
                aria-hidden="true"
              >
                <Sun className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  تم روشن (مه صبحگاهی و سایه‌سار)
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Morning Mist &amp; Canopy
                </p>
              </div>
            </div>
            {theme === "light" ? (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1B4332] text-white">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            ) : null}
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={theme === "dark"}
            onClick={() => setTheme("dark")}
            className={cn(
              "forest-transition flex cursor-pointer items-center justify-between gap-3 rounded-[18px] border p-4 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
              theme === "dark"
                ? "border-[var(--accent-sprout)] bg-[var(--tint-moss)]/45 ring-2 ring-[var(--accent-sprout)]/20"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 hover:border-[var(--accent-sprout)]/50",
            )}
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#234234] bg-[#0B1712] text-[#52B788]"
                aria-hidden="true"
              >
                <Moon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  تم تاریک (جنگل نیمه‌شب)
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Midnight Woods
                </p>
              </div>
            </div>
            {theme === "dark" ? (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#52B788] text-[#102A1E]">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            ) : null}
          </button>
        </div>

        <Separator />

        {/* Timezone & Jalali Date Preview */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <Clock className="h-4 w-4 text-[var(--accent-sprout)]" aria-hidden="true" />
              <span>منطقه زمانی رسمی</span>
            </div>
            <p
              dir="ltr"
              className="mt-1.5 text-end font-mono text-sm font-semibold text-[var(--text-primary)]"
            >
              {DEFAULT_TIMEZONE}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              تبدیل پویا از طریق موتور مرکزی IANA بدون آفست ثابت
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <CalendarDays
                className="h-4 w-4 text-[var(--accent-sprout)]"
                aria-hidden="true"
              />
              <span>پیش‌نمایش تقویم شمسی</span>
            </div>
            <p className="tabular-nums mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
              {jalaliNow}
            </p>
            <p
              dir="ltr"
              className="tabular-nums mt-0.5 text-end text-[11px] text-[var(--text-secondary)]"
            >
              {gregorianNow}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
