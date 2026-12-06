"use client";

import { useEffect, useState } from "react";
import { apiClient, type HabitOverviewRecord } from "@/components/lib/api-client";
import { Button } from "@/components/ui";
import type { HabitReportDto } from "@/shared/contracts";
import { formatJalaliDate, JALALI_MONTH_NAMES, toPersianDigits } from "@/shared/date-time";

export function HabitPeriodReport({ id, date, timezone, overview }: {
  readonly id: string;
  readonly date: string;
  readonly timezone: string;
  readonly overview: HabitOverviewRecord | null;
}) {
  const [view, setView] = useState<"month" | "year" | null>(null);
  const [result, setResult] = useState<{ key: string; data?: HabitReportDto }>();
  const key = `${id}/${date}/${view}`;
  useEffect(() => {
    if (!view) return;
    const controller = new AbortController();
    apiClient.activities.habitReport(id, { date, view }, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setResult({ key, data }); },
      () => { if (!controller.signal.aborted) setResult({ key }); },
    );
    return () => controller.abort();
  }, [date, id, key, view, overview]);
  const report = result?.key === key ? result.data : undefined;
  return <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="text-xs font-medium">گزارش روز انتخاب‌شده</h3>
      <Button size="sm" variant={view === "month" ? "moss" : "ghost"} aria-pressed={view === "month"} onClick={() => setView("month")}>ماه شمسی</Button>
      <Button size="sm" variant={view === "year" ? "moss" : "ghost"} aria-pressed={view === "year"} onClick={() => setView("year")}>سال شمسی</Button>
    </div>
    {view && !report && <p role="status" className="text-xs">
      {result?.key === key ? "گزارش دریافت نشد." : "در حال محاسبهٔ گزارش…"}
    </p>}
    {report && <>
      <p className="text-xs text-[var(--text-secondary)]">
        {formatJalaliDate(report.fromDate, timezone, { style: "medium" })} تا {formatJalaliDate(report.throughDate, timezone, { style: "medium" })}
      </p>
      <p className="text-sm tabular-nums">
        {toPersianDigits(report.completed)} انجام‌شده · {toPersianDigits(report.missed)} انجام‌نشده · {toPersianDigits(report.completionRate)}٪
      </p>
      {view === "year" && <ul className="grid grid-cols-2 gap-1 text-xs tabular-nums">
        {report.months.map((month) => <li key={month.month} className="rounded-md bg-[var(--bg-subtle)] px-2 py-1">
          {JALALI_MONTH_NAMES[month.month - 1]} · {toPersianDigits(month.completed)} از {toPersianDigits(month.completed + month.missed)}
        </li>)}
      </ul>}
    </>}
  </div>;
}
