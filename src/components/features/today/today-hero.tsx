"use client";

import * as React from "react";
import { Archive, CalendarCheck2, ListChecks, Sparkles } from "lucide-react";
import { cn } from "@/shared/utils/cn";
import {
  type TodayTabKey,
  formatJalaliFullDate,
  formatNumberFa,
  getPersianGreeting,
} from "./today-helpers";

export interface TodayHeroProps {
  readonly timezone: string;
  readonly activeTab: TodayTabKey;
  readonly onTabChange: (tab: TodayTabKey) => void;
  readonly todayIso: string | null;
  readonly completedCount: number;
  readonly totalCount: number;
  readonly cancelledCount: number;
  readonly percentage: number;
  readonly counts: Readonly<Record<TodayTabKey, number>>;
}

const TAB_ITEMS: readonly {
  readonly key: TodayTabKey;
  readonly label: string;
  readonly Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "my_day", label: "امروز من", Icon: CalendarCheck2 },
  { key: "all_open", label: "همه کارهای باز", Icon: ListChecks },
  { key: "archived_deleted", label: "آرشیو و حذف‌شده", Icon: Archive },
];

export function TodayHero({
  timezone,
  activeTab,
  onTabChange,
  todayIso,
  completedCount,
  totalCount,
  cancelledCount,
  percentage,
  counts,
}: TodayHeroProps) {
  const now = new Date();
  const greeting = todayIso !== null ? getPersianGreeting(now, timezone) : "سلام";
  const jalaliDateText =
    todayIso !== null ? formatJalaliFullDate(now, timezone) : "در حال بارگذاری تاریخ...";

  return (
    <section
      aria-label="خلاصه برنامه امروز"
      className="forest-hero-gradient rounded-[22px] p-6 text-white"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5 text-start">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white/95 backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5 text-[#D8F3DC]" aria-hidden="true" />
            <span className="tabular-nums">{jalaliDateText}</span>
          </div>
          <h2 className="text-xl font-bold tracking-[-0.01em] sm:text-2xl">
            {greeting}، مسیر امروزت روشن است
          </h2>
          <p className="tabular-nums text-sm text-white/85">
            {totalCount === 0
              ? "هنوز اقدامی برای امروز برنامه‌ریزی نشده است."
              : `${formatNumberFa(completedCount)} از ${formatNumberFa(totalCount)} اقدام امروز تکمیل‌شده`}
            {cancelledCount > 0
              ? ` (${formatNumberFa(cancelledCount)} لغوشده)`
              : ""}
          </p>
        </div>

        <div className="flex items-center gap-4 self-start rounded-2xl bg-white/12 px-4 py-3 backdrop-blur-xs lg:self-auto">
          <div className="text-start">
            <p className="text-xs text-white/75">پیشرفت امروز</p>
            <p className="tabular-nums text-2xl font-bold text-white">
              {formatNumberFa(percentage)}٪
            </p>
          </div>
          <div className="h-9 w-px bg-white/20" aria-hidden="true" />
          <div className="text-start">
            <p className="text-xs text-white/75">اقدام‌های امروز</p>
            <p className="tabular-nums text-lg font-semibold text-[#D8F3DC]">
              {formatNumberFa(counts.my_day)} مورد
            </p>
          </div>
        </div>
      </div>

      {/* Sleek Hero Progress Bar */}
      <div className="mt-5 space-y-2">
        <div
          role="progressbar"
          aria-label="نوار پیشرفت اقدامات امروز"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percentage}
          className="h-2 w-full overflow-hidden rounded-full bg-white/20"
        >
          <div
            className="forest-transition h-full rounded-full bg-[#D8F3DC]"
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="فیلتر نمای کارها"
        className="mt-5 flex flex-wrap items-center gap-2"
      >
        {TAB_ITEMS.map((tab) => {
          const isActive = activeTab === tab.key;
          const Icon = tab.Icon;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.key)}
              className={cn(
                "forest-transition inline-flex cursor-pointer items-center gap-2 rounded-[14px] px-3.5 py-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
                isActive
                  ? "bg-white text-[#1B4332] shadow-xs"
                  : "bg-white/12 text-white/90 hover:bg-white/20",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              <span
                className={cn(
                  "tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  isActive
                    ? "bg-[#D8F3DC] text-[#1B4332]"
                    : "bg-white/15 text-white",
                )}
              >
                {formatNumberFa(counts[tab.key])}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
