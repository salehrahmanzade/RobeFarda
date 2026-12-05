import type {
  HabitCheckinRecord,
  HabitDaySummaryRecord,
} from "@/components/lib/api-client";
import { MAX_HABIT_RECORDED_VALUE, isValidHabitRecordedValue } from "@/shared/contracts";

export interface HabitBackfillFormState {
  readonly occurrenceDate: string;
  readonly isCompleted: boolean;
  readonly recordedValue: string;
  readonly note: string;
}

export type HabitRecordedValueValidationResult =
  | { readonly ok: true; readonly value: number | null }
  | { readonly ok: false; readonly error: string };

export function getBackfillFormStateForDate(
  days: readonly HabitDaySummaryRecord[],
  occurrenceDate: string,
  checkinsByDate?: ReadonlyMap<string, HabitCheckinRecord>,
): HabitBackfillFormState {
  const fromMap = checkinsByDate?.get(occurrenceDate) ?? null;
  const fromDays =
    days.find((day) => day.occurrenceDate === occurrenceDate)?.checkin ?? null;
  const existing =
    fromMap && fromMap.deletedAt === null
      ? fromMap
      : fromDays && fromDays.deletedAt === null
        ? fromDays
        : null;

  if (existing) {
    return {
      occurrenceDate,
      isCompleted: existing.isCompleted,
      recordedValue:
        existing.recordedValue !== null ? String(existing.recordedValue) : "",
      note: existing.note ?? "",
    };
  }

  return {
    occurrenceDate,
    isCompleted: true,
    recordedValue: "",
    note: "",
  };
}

export function validateHabitRecordedValueInput(
  raw: string,
): HabitRecordedValueValidationResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: true, value: null };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return {
      ok: false,
      error: "لطفاً یک مقدار عددی معتبر وارد کنید.",
    };
  }

  if (parsed < 0) {
    return {
      ok: false,
      error: "مقدار عددی نمی‌تواند منفی باشد.",
    };
  }

  if (parsed > MAX_HABIT_RECORDED_VALUE) {
    return {
      ok: false,
      error: "مقدار ثبت‌شده نباید از ۹۹۹٬۹۹۹٬۹۹۹٫۹۹۹ بیشتر باشد.",
    };
  }

  if (!isValidHabitRecordedValue(parsed)) {
    return {
      ok: false,
      error: "مقدار ثبت‌شده حداکثر می‌تواند ۳ رقم اعشار داشته باشد.",
    };
  }

  return { ok: true, value: parsed === 0 ? 0 : parsed };
}
