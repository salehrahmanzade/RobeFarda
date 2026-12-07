"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { DEFAULT_TIMEZONE, formatJalaliDate } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";

function subscribeMinuteTick(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const timer = window.setInterval(onStoreChange, 30_000);
  return () => window.clearInterval(timer);
}

function getClientMinuteKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${now.getUTCMonth()}-${now.getUTCDate()}-${now.getUTCHours()}-${now.getUTCMinutes()}`;
}

function getServerMinuteKey(): string | null {
  return null;
}

function formatGregorianSubtitle(date: Date, timeZone: string): string {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
  return `${formatted} · ${timeZone}`;
}

export interface JalaliDatePillProps {
  readonly timeZone?: string;
  readonly calendarPreference?: "jalali" | "gregorian";
  readonly className?: string;
  readonly href?: string;
}

export function JalaliDatePill({
  timeZone = DEFAULT_TIMEZONE,
  calendarPreference = "jalali",
  className,
  href,
}: JalaliDatePillProps) {
  const minuteKey = React.useSyncExternalStore(
    subscribeMinuteTick,
    getClientMinuteKey,
    getServerMinuteKey,
  );

  if (minuteKey === null) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex h-8 w-36 animate-pulse rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)]",
          className,
        )}
      />
    );
  }

  const now = new Date();
  const jalaliText = formatJalaliDate(now, timeZone, { style: "long" });
  const gregorianText = formatGregorianSubtitle(now, timeZone);
  const pillClass = cn(
    "forest-transition tabular-nums inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--tint-moss)]/65 px-3 py-1.5 text-xs font-medium text-[#102A1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] dark:text-[#ECF5F0]",
    className,
  );
  const label = <>
    <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[var(--accent-sprout)]" aria-hidden="true" />
    <span>{calendarPreference === "jalali" ? jalaliText : gregorianText}</span>
  </>;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {href ? <Link href={href} className={pillClass}>{label}</Link> :
          <div tabIndex={0} className={pillClass}>{label}</div>}
      </TooltipTrigger>
      <TooltipContent side="bottom" dir="ltr" className="tabular-nums">
        {calendarPreference === "jalali" ? gregorianText : jalaliText}
      </TooltipContent>
    </Tooltip>
  );
}
