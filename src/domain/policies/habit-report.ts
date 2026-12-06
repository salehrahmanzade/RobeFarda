import type { Activity, HabitCheckin } from "../entities";
import type { HabitReportDto } from "../../shared/contracts";
import { addDaysToIsoDate, getJalaliMonthDays, toIsoDateFromJalali, toJalaliFromIsoDate } from "../../shared/date-time";
import { evaluateHabitDayStatus } from "./habit-checkin";

export function getHabitReportMonths(date: string, view: "month" | "year") {
  const { year, month } = toJalaliFromIsoDate(date);
  const months = view === "year" ? Array.from({ length: 12 }, (_, index) => index + 1) : [month];
  return months.map((value) => ({
    month: value,
    fromDate: toIsoDateFromJalali(year, value, 1),
    throughDate: toIsoDateFromJalali(year, value, getJalaliMonthDays(year, value)),
  }));
}

export function summarizeHabitReport(
  habit: Activity, timezone: string, today: string, checkins: readonly HabitCheckin[],
  ranges: ReturnType<typeof getHabitReportMonths>,
): HabitReportDto {
  const checkinsByDate = new Map(checkins.map((entry) => [entry.occurrenceDate, entry]));
  const months = ranges.map(({ month, fromDate, throughDate }) => {
    let completed = 0;
    let missed = 0;
    for (let date = fromDate; date <= throughDate && date <= today; date = addDaysToIsoDate(date, 1)) {
      const status = evaluateHabitDayStatus(date, today, checkinsByDate.get(date), { habit, effectiveTimezone: timezone });
      if (status === "completed") completed += 1;
      if (status === "missed") missed += 1;
    }
    return { month, completed, missed };
  });
  const completed = months.reduce((sum, month) => sum + month.completed, 0);
  const missed = months.reduce((sum, month) => sum + month.missed, 0);
  return {
    fromDate: ranges[0]!.fromDate, throughDate: ranges.at(-1)!.throughDate,
    completed, missed, months,
    completionRate: completed + missed ? Math.round(100 * completed / (completed + missed)) : 0,
  };
}
