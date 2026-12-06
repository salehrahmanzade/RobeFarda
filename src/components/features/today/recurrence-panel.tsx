"use client";

import * as React from "react";
import {
  AlertCircle,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  Info,
  Pencil,
  Play,
  Repeat,
  Save,
  SlidersHorizontal,
  Square,
  Unlink,
  X,
} from "lucide-react";
import {
  ApiClientError,
  type ActivityRecord,
  type RecurringActivityGroupRecord,
  type RecurringGroupWithDetailsRecord,
  apiClient,
} from "@/components/lib/api-client";
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useToast,
} from "@/components/ui";
import type {
  CalendarSystemDto,
  CreateRecurringGroupInput,
  MonthDayOverflowPolicyDto,
  RecurrenceActivityTypeDto,
  RecurrenceFrequencyDto,
  RecurringGroupStateDto,
} from "@/shared/contracts";
import {
  DEFAULT_TIMEZONE,
  JALALI_MONTH_NAMES,
  formatJalaliDate,
  inputDir,
  isValidIanaTimeZone,
  isValidIsoDate,
  toCalendarDateParts,
} from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import {
  CALENDAR_SYSTEM_LABELS,
  GREGORIAN_MONTH_NAMES_FA,
  OVERFLOW_POLICY_LABELS,
  RECURRENCE_FREQUENCY_LABELS,
  RECURRENCE_OVERRIDDEN_FIELD_LABELS,
  RECURRENCE_TIMEZONE_PRESETS,
  RECURRENCE_WEEKDAY_PILLS,
  RECURRING_GROUP_STATE_LABELS,
  type RecurrenceFormState,
  buildCreateRecurringGroupInput,
  buildEditRecurringFollowingInput,
  createDefaultRecurrenceFormState,
  formatRecurrenceRuleSummaryFa,
  getTomorrowIsoForZone,
  parseRecurrenceFormFromGroup,
  sortWeekdaysSaturdayFirst,
  validateRecurrenceFormState,
} from "./recurrence-helpers";
import {
  ACTIVITY_TYPE_META,
  PRIORITY_META,
  formatNumberFa,
  translateTodayApiError,
} from "./today-helpers";

function translateRecurrenceApiError(error: unknown): {
  readonly title: string;
  readonly description: string;
  readonly shouldRefresh?: boolean;
} {
  if (error instanceof ApiClientError) {
    if (error.code === "INVALID_TIME_RANGE") {
      return {
        title: "بازه زمانی نامعتبر است",
        description:
          "مرز «این نوبت و آینده» نمی‌تواند در گذشته یا قبل از شروع گروه باشد؛ برای نوبت گذشته فقط «همین نوبت» قابل ویرایش است.",
      };
    }
    if (error.code === "INVARIANT_VIOLATION") {
      return {
        title: "عملیات با وضعیت فعلی گروه مجاز نیست",
        description:
          error.message ||
          "ممکن است این گروه تکرار متوقف یا آرشیو شده باشد.",
        shouldRefresh: true,
      };
    }
  }
  return translateTodayApiError(error);
}

function getGroupStateBadgeVariant(
  state: RecurringGroupStateDto,
): "sage" | "sand" | "default" {
  if (state === "active") return "sage";
  if (state === "stopped") return "sand";
  return "default";
}

function resolveTimezoneSelectOptions(currentTimezone: string) {
  const exists = RECURRENCE_TIMEZONE_PRESETS.some(
    (preset) => preset.value === currentTimezone,
  );
  if (exists) {
    return RECURRENCE_TIMEZONE_PRESETS;
  }
  return [
    { value: currentTimezone, label: currentTimezone },
    ...RECURRENCE_TIMEZONE_PRESETS,
  ];
}

export interface RecurrenceRuleFieldsProps {
  readonly value: RecurrenceFormState;
  readonly onChange: (next: RecurrenceFormState) => void;
  readonly disabled?: boolean;
  readonly idPrefix: string;
  readonly todayIso?: string | null;
  readonly allowDateChange?: boolean;
}

export function RecurrenceRuleFields({
  value,
  onChange,
  disabled = false,
  idPrefix,
  todayIso,
  allowDateChange = true,
}: RecurrenceRuleFieldsProps) {
  const timezoneOptions = React.useMemo(
    () => resolveTimezoneSelectOptions(value.timezone),
    [value.timezone],
  );
  const monthNames =
    value.calendarSystem === "jalali"
      ? JALALI_MONTH_NAMES
      : GREGORIAN_MONTH_NAMES_FA;

  const previewSummary = React.useMemo(() => {
    try {
      const built = buildCreateRecurringGroupInput({
        ...value,
        title: value.title.trim().length > 0 ? value.title : "پیش‌نمایش",
      });
      return formatRecurrenceRuleSummaryFa({
        calendarSystem: value.calendarSystem,
        monthDayOverflowPolicy: value.monthDayOverflowPolicy,
        timezone: value.timezone,
        recurrenceRule: built.recurrenceRule as Record<string, unknown>,
        startsAt: String(built.startsAt),
        endsAt: built.endsAt ? String(built.endsAt) : null,
      });
    } catch {
      return null;
    }
  }, [value]);

  const handleCalendarSystemChange = (nextCalendar: CalendarSystemDto) => {
    const parts = isValidIsoDate(value.startDateIso)
      ? toCalendarDateParts(value.startDateIso, nextCalendar)
      : null;
    onChange({
      ...value,
      calendarSystem: nextCalendar,
      monthDay: parts ? parts.day : value.monthDay,
      month: parts ? parts.month : value.month,
    });
  };

  const handleToggleWeekday = (dayOfWeek: number) => {
    const exists = value.weekdays.includes(dayOfWeek);
    if (exists) {
      if (value.weekdays.length <= 1) return;
      onChange({
        ...value,
        weekdays: sortWeekdaysSaturdayFirst(
          value.weekdays.filter((dow) => dow !== dayOfWeek),
        ),
      });
      return;
    }
    onChange({
      ...value,
      weekdays: sortWeekdaysSaturdayFirst([...value.weekdays, dayOfWeek]),
    });
  };

  const handleStartDateChange = (nextStartIso: string) => {
    if (!nextStartIso) return;
    const parts = isValidIsoDate(nextStartIso)
      ? toCalendarDateParts(nextStartIso, value.calendarSystem)
      : null;
    onChange({
      ...value,
      startDateIso: nextStartIso,
      monthDay: parts ? parts.day : value.monthDay,
      month: parts ? parts.month : value.month,
    });
  };

  return (
    <div className="space-y-3 text-start">
      {/* Row 1: Calendar System, Frequency, Interval */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-calendar`}
            className="block text-[11px] font-medium text-[var(--text-secondary)]"
          >
            تقویم الگو
          </label>
          <Select
            value={value.calendarSystem}
            disabled={disabled}
            onValueChange={(next) =>
              handleCalendarSystemChange(next as CalendarSystemDto)
            }
          >
            <SelectTrigger id={`${idPrefix}-calendar`} className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["jalali", "gregorian"] as const).map((cal) => (
                <SelectItem key={cal} value={cal}>
                  {CALENDAR_SYSTEM_LABELS[cal]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-frequency`}
            className="block text-[11px] font-medium text-[var(--text-secondary)]"
          >
            دوره تکرار
          </label>
          <Select
            value={value.frequency}
            disabled={disabled}
            onValueChange={(next) =>
              onChange({
                ...value,
                frequency: next as RecurrenceFrequencyDto,
              })
            }
          >
            <SelectTrigger id={`${idPrefix}-frequency`} className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["daily", "weekly", "monthly", "yearly"] as const).map(
                (freq) => (
                  <SelectItem key={freq} value={freq}>
                    {RECURRENCE_FREQUENCY_LABELS[freq]}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-interval`}
            className="block text-[11px] font-medium text-[var(--text-secondary)]"
          >
            هر چند{" "}
            {value.frequency === "daily"
              ? "روز"
              : value.frequency === "weekly"
                ? "هفته"
                : value.frequency === "monthly"
                  ? "ماه"
                  : "سال"}
          </label>
          <Input
            id={`${idPrefix}-interval`}
            type="number"
            min={1}
            max={365}
            dir="ltr"
            disabled={disabled}
            value={String(value.interval)}
            onChange={(event) => {
              const parsed = Number(event.target.value);
              onChange({
                ...value,
                interval: Number.isFinite(parsed)
                  ? Math.max(1, Math.min(365, Math.trunc(parsed)))
                  : 1,
              });
            }}
            className="h-9 text-xs tabular-nums"
          />
        </div>
      </div>

      {/* Weekly: Saturday-first weekday pills */}
      {value.frequency === "weekly" ? (
        <div className="space-y-1.5">
          <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
            روزهای هفته (شنبه تا جمعه)
          </span>
          <div
            role="group"
            aria-label="روزهای هفته برای تکرار"
            className="flex flex-wrap items-center gap-1.5"
          >
            {RECURRENCE_WEEKDAY_PILLS.map((pill) => {
              const selected = value.weekdays.includes(pill.dayOfWeek);
              return (
                <button
                  key={pill.dayOfWeek}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  aria-label={pill.fullLabel}
                  title={pill.fullLabel}
                  onClick={() => handleToggleWeekday(pill.dayOfWeek)}
                  className={cn(
                    "forest-transition flex h-8 min-w-[2.1rem] cursor-pointer items-center justify-center rounded-xl border px-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] disabled:cursor-not-allowed disabled:opacity-50",
                    selected
                      ? "border-[var(--brand-action)] bg-[var(--brand-action)] text-white"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-sprout)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {pill.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Monthly / Yearly: month, monthDay, overflowPolicy */}
      {value.frequency === "monthly" || value.frequency === "yearly" ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {value.frequency === "yearly" ? (
            <div className="space-y-1">
              <label
                htmlFor={`${idPrefix}-month`}
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                ماه ({value.calendarSystem === "jalali" ? "شمسی" : "میلادی"})
              </label>
              <Select
                value={String(value.month ?? 1)}
                disabled={disabled}
                onValueChange={(next) =>
                  onChange({
                    ...value,
                    month: Number(next),
                  })
                }
              >
                <SelectTrigger id={`${idPrefix}-month`} className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {monthNames.map((name, idx) => (
                    <SelectItem key={name} value={String(idx + 1)}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="space-y-1">
            <label
              htmlFor={`${idPrefix}-monthday`}
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              روز ماه (۱ تا ۳۱)
            </label>
            <Input
              id={`${idPrefix}-monthday`}
              type="number"
              min={1}
              max={31}
              dir="ltr"
              disabled={disabled}
              value={String(value.monthDay ?? 1)}
              onChange={(event) => {
                const parsed = Number(event.target.value);
                onChange({
                  ...value,
                  monthDay: Number.isFinite(parsed)
                    ? Math.max(1, Math.min(31, Math.trunc(parsed)))
                    : 1,
                });
              }}
              className="h-9 text-xs tabular-nums"
            />
          </div>

          <div
            className={cn(
              "space-y-1",
              value.frequency === "monthly" ? "sm:col-span-2" : "",
            )}
          >
            <label
              htmlFor={`${idPrefix}-overflow`}
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              در ماه‌های کوتاه‌تر (مثل ۲۹/۳۰/۳۱)
            </label>
            <Select
              value={value.monthDayOverflowPolicy}
              disabled={disabled}
              onValueChange={(next) =>
                onChange({
                  ...value,
                  monthDayOverflowPolicy: next as MonthDayOverflowPolicyDto,
                })
              }
            >
              <SelectTrigger
                id={`${idPrefix}-overflow`}
                className="h-9 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["skip", "clamp_last_day"] as const).map((policy) => (
                  <SelectItem key={policy} value={policy}>
                    {OVERFLOW_POLICY_LABELS[policy]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}

      {/* Time & All-day & Timezone */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="space-y-1">
          <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
            زمان نوبت
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={disabled}
              aria-pressed={value.isAllDay}
              onClick={() =>
                onChange({
                  ...value,
                  isAllDay: !value.isAllDay,
                })
              }
              className={cn(
                "forest-transition h-9 shrink-0 cursor-pointer rounded-xl border px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] disabled:opacity-50",
                value.isAllDay
                  ? "border-[var(--brand-action)] bg-[var(--tint-moss)] text-[var(--brand-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]",
              )}
            >
              تمام‌روز
            </button>
            {!value.isAllDay ? (
              <Input
                id={`${idPrefix}-time`}
                type="time"
                dir="ltr"
                disabled={disabled}
                aria-label="ساعت اجرا"
                value={value.localTime}
                onChange={(event) =>
                  onChange({
                    ...value,
                    localTime: event.target.value || "09:00",
                  })
                }
                className="h-9 flex-1 text-xs tabular-nums"
              />
            ) : null}
          </div>
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-timezone`}
            className="block text-[11px] font-medium text-[var(--text-secondary)]"
          >
            منطقه زمانی (IANA)
          </label>
          <Select
            value={value.timezone}
            disabled={disabled}
            onValueChange={(nextTz) =>
              onChange({
                ...value,
                timezone: nextTz,
              })
            }
          >
            <SelectTrigger id={`${idPrefix}-timezone`} className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {timezoneOptions.map((tz) => (
                <SelectItem key={tz.value} value={tz.value}>
                  {tz.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-priority`}
            className="block text-[11px] font-medium text-[var(--text-secondary)]"
          >
            اولویت پیش‌فرض نوبت‌ها
          </label>
          <Select
            value={String(value.priority)}
            disabled={disabled}
            onValueChange={(next) =>
              onChange({
                ...value,
                priority: Number(next),
              })
            }
          >
            <SelectTrigger id={`${idPrefix}-priority`} className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {([0, 1, 2, 3] as const).map((level) => (
                <SelectItem key={level} value={String(level)}>
                  {PRIORITY_META[level]?.label ?? "عادی"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Start Date, Optional End Date, Optional Count */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-start-date`}
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              {allowDateChange ? "تاریخ شروع" : "تاریخ شروع اعمال تغییر"}
            </label>
            {allowDateChange ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    const baseToday =
                      todayIso && isValidIsoDate(todayIso)
                        ? todayIso
                        : createDefaultRecurrenceFormState({
                            timezone: value.timezone,
                          }).startDateIso;
                    handleStartDateChange(baseToday);
                  }}
                  className="cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] font-medium text-[var(--brand-primary)] hover:bg-[var(--tint-moss)]"
                >
                  امروز
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    handleStartDateChange(
                      getTomorrowIsoForZone(todayIso, value.timezone),
                    )
                  }
                  className="cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] font-medium text-[var(--brand-primary)] hover:bg-[var(--tint-moss)]"
                >
                  فردا
                </button>
              </div>
            ) : null}
          </div>
          <Input
            id={`${idPrefix}-start-date`}
            type="date"
            dir="ltr"
            disabled={disabled || !allowDateChange}
            value={value.startDateIso}
            onChange={(event) => handleStartDateChange(event.target.value)}
            className="h-9 text-xs tabular-nums"
          />
          {isValidIsoDate(value.startDateIso) ? (
            <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
              شمسی:{" "}
              {formatJalaliDate(value.startDateIso, DEFAULT_TIMEZONE, {
                style: "medium",
              })}
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-end-date`}
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              تاریخ پایان (اختیاری)
            </label>
            {value.endsDateIso ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...value, endsDateIso: null })}
                className="cursor-pointer text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                حذف پایان
              </button>
            ) : null}
          </div>
          <Input
            id={`${idPrefix}-end-date`}
            type="date"
            dir="ltr"
            disabled={disabled}
            value={value.endsDateIso ?? ""}
            onChange={(event) =>
              onChange({
                ...value,
                endsDateIso: event.target.value ? event.target.value : null,
              })
            }
            className="h-9 text-xs tabular-nums"
          />
          {value.endsDateIso && isValidIsoDate(value.endsDateIso) ? (
            <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
              شمسی:{" "}
              {formatJalaliDate(value.endsDateIso, DEFAULT_TIMEZONE, {
                style: "medium",
              })}
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-count`}
            className="block text-[11px] font-medium text-[var(--text-secondary)]"
          >
            تعداد نوبت (اختیاری)
          </label>
          <Input
            id={`${idPrefix}-count`}
            type="number"
            min={1}
            max={1000}
            dir="ltr"
            disabled={disabled}
            placeholder="نامحدود"
            value={value.count !== null ? String(value.count) : ""}
            onChange={(event) => {
              const raw = event.target.value.trim();
              if (raw.length === 0) {
                onChange({ ...value, count: null });
                return;
              }
              const parsed = Number(raw);
              onChange({
                ...value,
                count: Number.isFinite(parsed)
                  ? Math.max(1, Math.min(1000, Math.trunc(parsed)))
                  : null,
              });
            }}
            className="h-9 text-xs tabular-nums"
          />
        </div>
      </div>

      {/* Live Persian Rule Summary */}
      {previewSummary ? (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          <Repeat
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-sprout)]"
            aria-hidden="true"
          />
          <span className="tabular-nums leading-relaxed">{previewSummary}</span>
        </div>
      ) : null}
    </div>
  );
}

export interface RecurringGroupCreatorCardProps {
  readonly embedded?: boolean;
  readonly value?: RecurrenceFormState;
  readonly onChange?: (next: RecurrenceFormState) => void;
  readonly timezone?: string;
  readonly todayIso?: string | null;
  readonly isSubmitting?: boolean;
  readonly validationError?: string | null;
  readonly onCreateRecurring?: (
    input: CreateRecurringGroupInput,
  ) => Promise<boolean>;
}

export function RecurringGroupCreatorCard({
  embedded = false,
  value,
  onChange,
  timezone = DEFAULT_TIMEZONE,
  todayIso,
  isSubmitting = false,
  validationError = null,
  onCreateRecurring,
}: RecurringGroupCreatorCardProps) {
  const [internalForm, setInternalForm] = React.useState<RecurrenceFormState>(
    () =>
      createDefaultRecurrenceFormState({
        timezone,
        startDateIso: todayIso ?? undefined,
      }),
  );
  const [localError, setLocalError] = React.useState<string | null>(null);

  const form = value ?? internalForm;
  const setForm = onChange ?? setInternalForm;

  if (embedded) {
    return (
      <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Repeat
              className="h-3.5 w-3.5 text-[var(--accent-sprout)]"
              aria-hidden="true"
            />
            <span>تنظیمات گروه تکرار (افق پیش‌فرض ۶۰ روز)</span>
          </span>
          <Badge variant="outline">
            {ACTIVITY_TYPE_META[form.activityType].label}
          </Badge>
        </div>

        <RecurrenceRuleFields
          value={form}
          onChange={setForm}
          disabled={isSubmitting}
          idPrefix="quick-recurrence"
          todayIso={todayIso}
        />

        {validationError ? (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[var(--text-danger)]">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </p>
        ) : null}
      </div>
    );
  }

  const handleStandaloneSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!onCreateRecurring || isSubmitting) return;
    const error = validateRecurrenceFormState(form);
    if (error) {
      setLocalError(error);
      return;
    }
    setLocalError(null);
    const payload = buildCreateRecurringGroupInput(form);
    const created = await onCreateRecurring(payload);
    if (created) {
      setForm(
        createDefaultRecurrenceFormState({
          timezone: form.timezone,
          activityType: form.activityType,
          startDateIso: todayIso ?? undefined,
        }),
      );
    }
  };

  return (
    <form
      onSubmit={handleStandaloneSubmit}
      className="space-y-3 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-start"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
          <Repeat
            className="h-4 w-4 text-[var(--accent-sprout)]"
            aria-hidden="true"
          />
          <span>ساخت گروه تکرار جدید</span>
        </span>

        <div
          role="radiogroup"
          aria-label="نوع فعالیت تکرارشونده"
          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1"
        >
          {(["todo", "task"] as const satisfies readonly RecurrenceActivityTypeDto[]).map(
            (type) => (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={form.activityType === type}
                disabled={isSubmitting}
                onClick={() => setForm({ ...form, activityType: type })}
                className={cn(
                  "forest-transition cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium",
                  form.activityType === type
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]",
                )}
              >
                {ACTIVITY_TYPE_META[type].label}
              </button>
            ),
          )}
        </div>
      </div>

      <Input
        value={form.title}
        onChange={(event) => setForm({ ...form, title: event.target.value })}
        dir={inputDir(form.title, "fa")}
        placeholder="عنوان فعالیت تکرارشونده..."
        aria-label="عنوان گروه تکرار"
        maxLength={200}
        disabled={isSubmitting}
      />

      <RecurrenceRuleFields
        value={form}
        onChange={setForm}
        disabled={isSubmitting}
        idPrefix="standalone-recurrence"
        todayIso={todayIso}
      />

      {localError || validationError ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-danger)]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{localError ?? validationError}</span>
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting || form.title.trim().length === 0}>
          <Repeat className="h-4 w-4" aria-hidden="true" />
          <span>{isSubmitting ? "در حال ساخت گروه..." : "ایجاد گروه تکرار"}</span>
        </Button>
      </div>
    </form>
  );
}

export interface ActivityRecurrenceInspectorSectionProps {
  readonly activity: ActivityRecord;
  readonly timezone?: string;
  readonly isMutating: boolean;
  readonly onNeedRefresh: () => void | Promise<void>;
  readonly onSelectReplacementActivity?: (activityId: string) => void;
}

export function ActivityRecurrenceInspectorSection({
  activity,
  isMutating,
  onNeedRefresh,
  onSelectReplacementActivity,
}: ActivityRecurrenceInspectorSectionProps) {
  const { toast } = useToast();
  const [groupDetails, setGroupDetails] =
    React.useState<RecurringGroupWithDetailsRecord | null>(null);
  const [resolvedKey, setResolvedKey] = React.useState<string | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [isEditingFollowing, setIsEditingFollowing] = React.useState(false);
  const [editForm, setEditForm] = React.useState<RecurrenceFormState | null>(
    null,
  );
  const [editError, setEditError] = React.useState<string | null>(null);
  const [confirmAction, setConfirmAction] = React.useState<
    "cancel_following" | "stop_group" | null
  >(null);
  const [nowMs, setNowMs] = React.useState<number>(() => Date.now());

  const recurringGroupId = activity.recurringGroupId;
  const isDeleted = activity.deletedAt !== null;
  const loadKey = `${activity.id}:${activity.serverRevision}:${recurringGroupId ?? ""}`;
  const isLoading = recurringGroupId !== null && resolvedKey !== loadKey;

  const fetchGroupDetails = React.useCallback(async () => {
    if (!recurringGroupId) return null;
    return apiClient.recurrenceGroups.get(recurringGroupId);
  }, [recurringGroupId]);

  React.useEffect(() => {
    if (!recurringGroupId) {
      return;
    }

    let cancelled = false;
    void fetchGroupDetails()
      .then((details) => {
        if (cancelled || !details) return;
        setNowMs(Date.now());
        setGroupDetails(details);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const msg = translateRecurrenceApiError(error);
        setLoadError(msg.description);
      })
      .finally(() => {
        if (!cancelled) {
          setResolvedKey(loadKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fetchGroupDetails, loadKey, recurringGroupId]);

  if (!recurringGroupId) {
    return null;
  }

  const group = groupDetails?.group ?? null;
  const versionTimezone = groupDetails?.ruleVersions.find(
    (version) => version.ruleVersion === activity.generatedByRuleVersion,
  )?.ruleJson.timezone;
  const occurrenceTimezone =
    typeof versionTimezone === "string" && isValidIanaTimeZone(versionTimezone)
      ? versionTimezone
      : group?.timezone ?? DEFAULT_TIMEZONE;
  const overriddenFields = activity.overriddenFields.filter(
    (field) => field !== "recurrenceRulePruned",
  );
  const isGroupActive = group?.state === "active";
  const isAnyBusy = isMutating || busyAction !== null;
  const occurrenceAnchorMs = new Date(
    activity.scheduledAt ?? activity.createdAt,
  ).getTime();
  const isPastOccurrence = occurrenceAnchorMs < nowMs;

  const handleOpenEditFollowing = () => {
    if (!group) return;
    setEditForm(parseRecurrenceFormFromGroup(group, activity));
    setEditError(null);
    setConfirmAction(null);
    setIsEditingFollowing(true);
  };

  const handleSubmitEditFollowing = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!group || !editForm || isAnyBusy || isDeleted) return;

    const validationError = validateRecurrenceFormState(editForm);
    if (validationError) {
      setEditError(validationError);
      return;
    }
    setEditError(null);
    setBusyAction("edit_following");

    try {
      const payload = buildEditRecurringFollowingInput(editForm, {
        baseServerRevision: group.serverRevision,
        fromActivityId: activity.id,
        anchorScheduledAt: activity.scheduledAt ?? activity.createdAt,
        groupStartsAt: group.startsAt,
      });

      const updated = await apiClient.recurrenceGroups.editFollowing(
        group.id,
        payload,
      );
      setGroupDetails(updated);
      setIsEditingFollowing(false);

      await onNeedRefresh();

      const stillExists = updated.occurrences.some(
        (item) => item.id === activity.id && item.deletedAt === null,
      );
      if (!stillExists && updated.occurrences.length > 0) {
        const anchorMs = new Date(
          activity.scheduledAt ?? activity.createdAt,
        ).getTime();
        const replacement =
          updated.occurrences.find(
            (item) =>
              new Date(item.scheduledAt ?? item.createdAt).getTime() >= anchorMs,
          ) ?? updated.occurrences[0];
        if (replacement) {
          onSelectReplacementActivity?.(replacement.id);
        }
      }

      toast({
        title: "الگوی نوبت‌های آینده به‌روزرسانی شد",
        description: `نسخه قانون تکرار به ${formatNumberFa(updated.group.ruleVersion)} ارتقا یافت.`,
        variant: "success",
      });
    } catch (error) {
      const msg = translateRecurrenceApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        void fetchGroupDetails().then((fresh) => {
          if (fresh) setGroupDetails(fresh);
        });
        void onNeedRefresh();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelFollowing = async () => {
    if (!group || isAnyBusy || isDeleted) return;
    setBusyAction("cancel_following");
    try {
      const result = await apiClient.recurrenceGroups.cancelFollowing(group.id, {
        fromActivityId: activity.id,
        baseServerRevision: group.serverRevision,
      });
      setConfirmAction(null);
      const refreshed = await fetchGroupDetails();
      if (refreshed) {
        setGroupDetails(refreshed);
      } else {
        setGroupDetails((prev) =>
          prev ? { ...prev, group: result.group } : prev,
        );
      }
      await onNeedRefresh();
      toast({
        title: "این نوبت و نوبت‌های آینده لغو شدند",
        description: `${formatNumberFa(result.cancelledActivities.length)} نوبت باز در وضعیت لغوشده قرار گرفت.`,
        variant: "info",
      });
    } catch (error) {
      const msg = translateRecurrenceApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        void onNeedRefresh();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleStopGroup = async () => {
    if (!group || isAnyBusy || isDeleted) return;
    setBusyAction("stop_group");
    try {
      const result = await apiClient.recurrenceGroups.stop(group.id, {
        baseServerRevision: group.serverRevision,
      });
      setConfirmAction(null);
      const refreshed = await fetchGroupDetails();
      if (refreshed) {
        setGroupDetails(refreshed);
      } else {
        setGroupDetails((prev) =>
          prev ? { ...prev, group: result.group } : prev,
        );
      }
      await onNeedRefresh();
      toast({
        title: "گروه تکرار متوقف شد",
        description: `${formatNumberFa(result.cancelledActivities.length)} نوبت آینده لغو شد و نوبت جدیدی ساخته نمی‌شود.`,
        variant: "info",
      });
    } catch (error) {
      const msg = translateRecurrenceApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        void onNeedRefresh();
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section
      aria-label="وضعیت تکرار فعالیت"
      className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3.5 text-start"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Repeat
            className="h-3.5 w-3.5 text-[var(--accent-sprout)]"
            aria-hidden="true"
          />
          <span>سری تکرارشونده</span>
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          {activity.isDetached ? (
            <Badge variant="sand" className="gap-1">
              <Unlink className="h-3 w-3" aria-hidden="true" />
              <span>جداشده</span>
            </Badge>
          ) : (
            <Badge variant="moss">متصل به الگو</Badge>
          )}

          {activity.generatedByRuleVersion !== null ? (
            <Badge variant="outline" className="tabular-nums">
              نسخه قانون {formatNumberFa(activity.generatedByRuleVersion)}
            </Badge>
          ) : null}

          {group ? (
            <Badge variant={getGroupStateBadgeVariant(group.state)}>
              {RECURRING_GROUP_STATE_LABELS[group.state]}
            </Badge>
          ) : null}
        </div>
      </div>

      {/* Occurrence metadata */}
      <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs">
        {activity.occurrenceKey ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">کلید نوبت:</span>
            <code
              dir="ltr"
              className="tabular-nums rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-primary)]"
            >
              {activity.occurrenceKey}
            </code>
          </div>
        ) : null}

        {activity.scheduledAt ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">زمان نوبت:</span>
            <span className="tabular-nums font-medium text-[var(--text-primary)]">
              {formatJalaliDate(
                activity.scheduledAt,
                occurrenceTimezone,
                {
                  style: "medium",
                  includeTime: !activity.isAllDay,
                },
              )}
              {activity.isAllDay ? " (تمام‌روز)" : ""}
            </span>
          </div>
        ) : null}

        {overriddenFields.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1 pt-1">
            <span className="text-[11px] text-[var(--text-secondary)]">
              فیلدهای ویرایش‌شده روی همین نوبت:
            </span>
            {overriddenFields.map((field) => (
              <Badge key={field} variant="outline" className="text-[10px]">
                {RECURRENCE_OVERRIDDEN_FIELD_LABELS[field] ?? field}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>

      {/* Group details */}
      {isLoading ? (
        <p className="text-xs text-[var(--text-muted)]">
          در حال دریافت جزئیات گروه تکرار...
        </p>
      ) : loadError ? (
        <p className="flex items-center gap-1.5 text-xs text-[var(--text-danger)]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{loadError}</span>
        </p>
      ) : group ? (
        <div className="space-y-2.5">
          <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs">
            <p className="font-medium text-[var(--text-primary)] tabular-nums">
              {formatRecurrenceRuleSummaryFa(group)}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3 w-3" aria-hidden="true" />
                <span>{CALENDAR_SYSTEM_LABELS[group.calendarSystem]}</span>
              </span>
              <span>·</span>
              <span>{OVERFLOW_POLICY_LABELS[group.monthDayOverflowPolicy]}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1" dir="ltr">
                <Globe className="h-3 w-3" aria-hidden="true" />
                <span>{group.timezone}</span>
              </span>
            </div>
          </div>

          {/* Explicit "This occurrence only" clarification */}
          <div className="flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--tint-moss)]/35 p-2.5 text-[11px] leading-relaxed text-[var(--text-primary)]">
            <Info
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]"
              aria-hidden="true"
            />
            <span>
              <strong>فقط همین نوبت:</strong> تغییر عنوان، وضعیت انجام، یا
              زمان‌بندی در بخش‌های زیرِ پنل فقط همین نوبت را ویرایش می‌کند و آن
              را به‌صورت خودکار به وضعیت «جداشده» درمی‌آورد.
            </span>
          </div>

          {/* Actions for active groups */}
          {!isDeleted ? (
            <div className="space-y-2">
              {isGroupActive && isPastOccurrence ? (
                <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--pill-sand-bg)]/50 p-2.5 text-[11px] leading-relaxed text-[var(--pill-sand-text)]">
                  این نوبت در گذشته قرار دارد و تاریخچهٔ سری محافظت می‌شود؛ تغییر
                  آن فقط به‌صورت تکی («فقط همین نوبت») انجام می‌شود.
                </p>
              ) : null}
              {isGroupActive ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={isEditingFollowing ? "moss" : "outline"}
                    disabled={isAnyBusy || isPastOccurrence}
                    title={
                      isPastOccurrence
                        ? "برای نوبت‌های گذشته فقط ویرایش تکی مجاز است"
                        : undefined
                    }
                    onClick={() => {
                      if (isEditingFollowing) {
                        setIsEditingFollowing(false);
                      } else {
                        handleOpenEditFollowing();
                      }
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ویرایش این نوبت و آینده</span>
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isAnyBusy || isPastOccurrence}
                    title={
                      isPastOccurrence
                        ? "برای نوبت‌های گذشته فقط لغو تکی مجاز است"
                        : undefined
                    }
                    onClick={() => {
                      setIsEditingFollowing(false);
                      setConfirmAction((prev) =>
                        prev === "cancel_following"
                          ? null
                          : "cancel_following",
                      );
                    }}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>لغو این نوبت و آینده</span>
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    disabled={isAnyBusy}
                    onClick={() => {
                      setIsEditingFollowing(false);
                      setConfirmAction((prev) =>
                        prev === "stop_group" ? null : "stop_group",
                      );
                    }}
                  >
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>توقف گروه</span>
                  </Button>
                </div>
              ) : (
                <p className="text-[11px] text-[var(--text-secondary)]">
                  این گروه در وضعیت «{RECURRING_GROUP_STATE_LABELS[group.state]}»
                  قرار دارد و نوبت جدیدی تولید نمی‌کند.
                </p>
              )}

              {/* Inline confirmation for cancelFollowing / stopGroup */}
              {confirmAction !== null ? (
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                  <p className="text-[var(--text-primary)]">
                    {confirmAction === "cancel_following"
                      ? "این نوبت و تمام نوبت‌های بازِ متصل در آینده لغو می‌شوند (نوبت‌های جداشده دست‌نخورده می‌مانند)."
                      : "گروه تکرار به‌طور کامل متوقف می‌شود و تمام نوبت‌های باز آینده لغو می‌شوند."}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      disabled={isAnyBusy}
                      onClick={() =>
                        void (confirmAction === "cancel_following"
                          ? handleCancelFollowing()
                          : handleStopGroup())
                      }
                    >
                      <span>
                        {busyAction !== null
                          ? "در حال اجرا..."
                          : confirmAction === "cancel_following"
                            ? "تأیید لغو این نوبت و آینده"
                            : "تأیید توقف گروه"}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isAnyBusy}
                      onClick={() => setConfirmAction(null)}
                    >
                      <span>انصراف</span>
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Inline "This and following" Edit Form */}
              {isEditingFollowing && editForm ? (
                <form
                  onSubmit={handleSubmitEditFollowing}
                  className="space-y-3 rounded-xl border border-[var(--accent-sprout)]/45 bg-[var(--bg-surface)] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <SlidersHorizontal
                        className="h-3.5 w-3.5 text-[var(--accent-sprout)]"
                        aria-hidden="true"
                      />
                      <span>ویرایش این نوبت و آینده (نسخه جدید قانون)</span>
                    </span>
                    <button
                      type="button"
                      aria-label="بستن فرم ویرایش سری"
                      onClick={() => setIsEditingFollowing(false)}
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`edit-following-title-${group.id}`}
                      className="block text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      عنوان نوبت‌های آینده
                    </label>
                    <Input
                      id={`edit-following-title-${group.id}`}
                      value={editForm.title}
                      onChange={(event) =>
                        setEditForm({ ...editForm, title: event.target.value })
                      }
                      dir={inputDir(editForm.title, "fa")}
                      maxLength={200}
                      disabled={isAnyBusy}
                      className="h-9 text-xs"
                    />
                  </div>

                  <RecurrenceRuleFields
                    value={editForm}
                    onChange={setEditForm}
                    disabled={isAnyBusy}
                    idPrefix={`edit-following-${group.id}`}
                    allowDateChange={false}
                  />

                  {editError ? (
                    <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-danger)]">
                      <AlertCircle
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{editError}</span>
                    </p>
                  ) : null}

                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isAnyBusy}
                      onClick={() => setIsEditingFollowing(false)}
                    >
                      <span>انصراف</span>
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={isAnyBusy || editForm.title.trim().length === 0}
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {busyAction === "edit_following"
                          ? "در حال ذخیره..."
                          : "اعمال به این نوبت و آینده"}
                      </span>
                    </Button>
                  </div>
                </form>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export interface RecurringGroupsStripProps {
  readonly groups: readonly RecurringActivityGroupRecord[];
  readonly busyGroupId: string | null;
  readonly onGenerateGroup: (group: RecurringActivityGroupRecord) => Promise<void>;
  readonly onStopGroup: (group: RecurringActivityGroupRecord) => Promise<void>;
}

export function RecurringGroupsStrip({
  groups,
  busyGroupId,
  onGenerateGroup,
  onStopGroup,
}: RecurringGroupsStripProps) {
  const [isExpanded, setIsExpanded] = React.useState(false);

  if (groups.length === 0) {
    return null;
  }

  const activeCount = groups.filter((group) => group.state === "active").length;

  return (
    <section
      aria-label="مدیریت گروه‌های تکرار"
      className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-start"
    >
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((prev) => !prev)}
        className="forest-transition flex w-full cursor-pointer items-center justify-between gap-3 rounded-[18px] px-4 py-3 text-start hover:bg-[var(--bg-subtle)]/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--pill-sky-bg)] text-[var(--pill-sky-text)]">
            <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            گروه‌های تکرار
          </span>
          <Badge variant="moss" className="tabular-nums">
            {formatNumberFa(activeCount)} فعال
          </Badge>
          {groups.length > activeCount ? (
            <Badge variant="outline" className="tabular-nums">
              کل: {formatNumberFa(groups.length)}
            </Badge>
          ) : null}
        </div>

        <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
          <span>{isExpanded ? "بستن" : "مدیریت و تولید نوبت"}</span>
          {isExpanded ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
      </button>

      {isExpanded ? (
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] p-4">
          {groups.map((group) => {
            const isBusy = busyGroupId === group.id;
            const isActive = group.state === "active";
            const typeMeta = ACTIVITY_TYPE_META[group.activityType];

            return (
              <div
                key={group.id}
                className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {group.title ?? "گروه بدون عنوان"}
                    </span>
                    <Badge variant={typeMeta.badgeVariant}>
                      {typeMeta.label}
                    </Badge>
                    <Badge variant={getGroupStateBadgeVariant(group.state)}>
                      {RECURRING_GROUP_STATE_LABELS[group.state]}
                    </Badge>
                    <Badge variant="outline" className="tabular-nums">
                      نسخه {formatNumberFa(group.ruleVersion)}
                    </Badge>
                  </div>

                  <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                    {formatRecurrenceRuleSummaryFa(group)}
                  </p>

                  {group.generationUntil ? (
                    <p className="flex items-center gap-1.5 tabular-nums text-[11px] text-[var(--text-muted)]">
                      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>
                        تولیدشده تا{" "}
                        {formatJalaliDate(
                          group.generationUntil,
                          group.timezone,
                          { style: "medium" },
                        )}
                      </span>
                    </p>
                  ) : null}
                </div>

                {isActive ? (
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="moss"
                      disabled={isBusy}
                      onClick={() => void onGenerateGroup(group)}
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isBusy ? "در حال پردازش..." : "تولید نوبت‌های آینده"}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => void onStopGroup(group)}
                    >
                      <CalendarClock
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      <span>توقف گروه</span>
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
