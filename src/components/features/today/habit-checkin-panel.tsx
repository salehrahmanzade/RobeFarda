"use client";

import * as React from "react";
import {
  Calendar,
  CalendarDays,
  Check,
  Clock,
  Flame,
  Globe,
  History,
  Save,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import {
  type ActivityRecord,
  type HabitCheckinRecord,
  type HabitDaySummaryRecord,
  type HabitOverviewRecord,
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
import {
  type HabitDayStatusDto,
  MAX_HABIT_RECORDED_VALUE,
  type RecordHabitCheckinInput,
  type UpdateActivityInput,
} from "@/shared/contracts";
import {
  compareIsoDates,
  formatJalaliDate,
  inputDir,
  isValidIsoDate,
} from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import { HabitTargetEditor } from "./habit-target-editor";
import { HabitPeriodReport } from "./habit-period-report";
import {
  getBackfillFormStateForDate,
  validateHabitRecordedValueInput,
} from "./habit-backfill-form";
import {
  HABIT_DAY_STATUS_LABELS,
  HABIT_TIMEZONE_PRESETS,
  HABIT_WEEKDAY_PILLS,
  type HabitScheduleFrequencyMode,
  PROFILE_DEFAULT_TIMEZONE_SENTINEL,
  formatNumberFa,
  parseHabitScheduleRule,
  resolveEffectiveHabitTimezone,
  resolveHabitTodayMutationTarget,
  translateTodayApiError,
  useTodayIso,
} from "./today-helpers";

export interface HabitCheckinPanelProps {
  readonly activity: ActivityRecord;
  readonly overview: HabitOverviewRecord | null;
  readonly isMutating: boolean;
  readonly onUpdateActivity: (
    activity: ActivityRecord,
    patch: Omit<UpdateActivityInput, "baseServerRevision">,
  ) => Promise<void>;
  readonly onOverviewChange: (overview: HabitOverviewRecord) => void;
  readonly onNeedRefresh: () => void;
}

function getTodayStatusBadgeVariant(
  status: HabitDayStatusDto,
): "sage" | "clay" | "default" {
  if (status === "completed") return "sage";
  if (status === "missed") return "clay";
  return "default";
}

const DAY_TILE_STYLES: Readonly<Record<HabitDayStatusDto, string>> = {
  completed: "border-[#40916C] bg-[#40916C] text-white hover:bg-[#2d6a4f]",
  missed: "border-[#BC6C25] bg-[#BC6C25] text-white hover:opacity-90",
  pending:
    "border-dashed border-[var(--text-muted)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-sprout)]",
  future:
    "cursor-not-allowed border-transparent bg-[var(--bg-subtle)]/50 text-[var(--text-muted)] opacity-55",
  unscheduled:
    "border-[var(--border-subtle)]/70 bg-[var(--bg-subtle)]/35 text-[var(--text-muted)] hover:border-[var(--accent-sprout)]/60",
};

function getDayTileClasses(
  status: HabitDayStatusDto,
  isSelected: boolean,
): string {
  const base = DAY_TILE_STYLES[status];
  if (!isSelected || status === "future") {
    return base;
  }
  return cn(
    base,
    "ring-2 ring-[var(--accent-sprout)] ring-offset-1 ring-offset-[var(--bg-surface)]",
  );
}

export function HabitCheckinPanel({
  activity,
  overview,
  isMutating,
  onUpdateActivity,
  onOverviewChange,
  onNeedRefresh,
}: HabitCheckinPanelProps) {
  const { toast } = useToast();
  const [localOverview, setLocalOverview] =
    React.useState<HabitOverviewRecord | null>(null);
  const [checkins, setCheckins] = React.useState<readonly HabitCheckinRecord[]>(
    [],
  );
  const [isLoading, setIsLoading] = React.useState(activity.deletedAt === null);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);

  const [selectedBackfillDate, setSelectedBackfillDate] = React.useState<
    string | null
  >(null);
  const [backfillIsCompleted, setBackfillIsCompleted] = React.useState(true);
  const [backfillValue, setBackfillValue] = React.useState("");
  const [backfillNote, setBackfillNote] = React.useState("");
  const [selectedBackfillCheckin, setSelectedBackfillCheckin] =
    React.useState<HabitCheckinRecord | null>(null);
  const [showAllLogs, setShowAllLogs] = React.useState(false);

  const savedSchedule = React.useMemo(
    () => parseHabitScheduleRule(activity.habitScheduleRule),
    [activity.habitScheduleRule],
  );
  const scheduleRevisionKey = `${activity.id}:${activity.serverRevision}`;
  const [scheduleDraft, setScheduleDraft] = React.useState<{
    readonly revisionKey: string;
    readonly mode: HabitScheduleFrequencyMode;
    readonly weekdays: readonly number[];
  } | null>(null);

  const activeScheduleDraft =
    scheduleDraft !== null && scheduleDraft.revisionKey === scheduleRevisionKey
      ? scheduleDraft
      : null;
  const scheduleMode = activeScheduleDraft?.mode ?? savedSchedule.mode;
  const scheduleWeekdays =
    activeScheduleDraft?.weekdays ?? savedSchedule.weekdays;

  const isDeleted = activity.deletedAt !== null;
  const isArchived = activity.archivedAt !== null;
  const isCancelled = activity.completionState === "cancelled";
  const isCheckinLocked = isDeleted || isArchived || isCancelled;
  const isAnyBusy = isMutating || busyAction !== null;

  const fetchHabitHistory = React.useCallback(async () => {
    if (activity.deletedAt !== null) {
      return null;
    }
    return apiClient.activities.checkins.list(activity.id);
  }, [activity.deletedAt, activity.id]);

  const overviewSyncKey = `${overview?.effectiveTimezone ?? ""}:${overview?.todayIso ?? ""}:${overview?.todayStatus ?? ""}:${overview?.todayCheckin?.id ?? ""}:${overview?.todayCheckin?.serverRevision ?? ""}`;

  React.useEffect(() => {
    let cancelled = false;
    void fetchHabitHistory()
      .then((result) => {
        if (cancelled) return;
        if (!result) {
          setCheckins([]);
          return;
        }
        setCheckins(result.checkins);
        setLocalOverview(result.overview);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const msg = translateTodayApiError(error);
        toast({
          title: msg.title,
          description: msg.description,
          variant: "error",
        });
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    activity.habitTimezone,
    activity.serverRevision,
    fetchHabitHistory,
    overviewSyncKey,
    toast,
  ]);

  const activeOverview = overview ?? localOverview;
  const effectiveTimezone = resolveEffectiveHabitTimezone(
    activity,
    activeOverview,
  );
  const liveTodayIso = useTodayIso(effectiveTimezone);
  const todayTarget = resolveHabitTodayMutationTarget(
    activity,
    activeOverview,
    new Date(),
    effectiveTimezone,
  );
  const effectiveTodayIso = liveTodayIso ?? todayTarget.liveTodayIso;
  const displayTodayStatus = todayTarget.liveTodayStatus ?? "pending";
  const existingTodayCheckin = todayTarget.existingTodayCheckin;

  const lastStaleRefreshKeyRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (
      !activeOverview ||
      !todayTarget.hasStaleOverview ||
      isDeleted ||
      isLoading
    ) {
      return;
    }
    const staleKey = `${activity.id}:${activeOverview.todayIso}->${todayTarget.liveTodayIso}`;
    if (lastStaleRefreshKeyRef.current === staleKey) {
      return;
    }
    lastStaleRefreshKeyRef.current = staleKey;
    let cancelled = false;
    void fetchHabitHistory()
      .then((refreshed) => {
        if (cancelled || !refreshed) return;
        setCheckins(refreshed.checkins);
        setLocalOverview(refreshed.overview);
        onOverviewChange(refreshed.overview);
      })
      .catch(() => {
        // Silent stale-overview sync; explicit actions surface errors.
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeOverview,
    activity.id,
    fetchHabitHistory,
    isDeleted,
    isLoading,
    onOverviewChange,
    todayTarget.hasStaleOverview,
    todayTarget.liveTodayIso,
  ]);

  const backfillDate = selectedBackfillDate ?? "";

  const checkinsByDate = React.useMemo(() => {
    const map = new Map<string, HabitCheckinRecord>();
    for (const entry of checkins) {
      if (entry.deletedAt === null) {
        map.set(entry.occurrenceDate, entry);
      }
    }
    return map;
  }, [checkins]);

  const sortedCheckins = React.useMemo(() => {
    return [...checkins]
      .filter((entry) => entry.deletedAt === null)
      .sort((a, b) => {
        const dateCmp = compareIsoDates(b.occurrenceDate, a.occurrenceDate);
        if (dateCmp !== 0) return dateCmp;
        return b.recordedAt.localeCompare(a.recordedAt);
      });
  }, [checkins]);

  const visibleLogs = showAllLogs
    ? sortedCheckins
    : sortedCheckins.slice(0, 8);

  const timezoneOptions = React.useMemo(() => {
    if (
      activity.habitTimezone &&
      !HABIT_TIMEZONE_PRESETS.some(
        (preset) => preset.value === activity.habitTimezone,
      )
    ) {
      return [
        ...HABIT_TIMEZONE_PRESETS,
        { value: activity.habitTimezone, label: activity.habitTimezone },
      ];
    }
    return HABIT_TIMEZONE_PRESETS;
  }, [activity.habitTimezone]);

  const selectBackfillDate = async (nextDate: string) => {
    let existing = checkinsByDate.get(nextDate) ?? null;
    if (!existing && isValidIsoDate(nextDate) && compareIsoDates(nextDate, effectiveTodayIso) <= 0) {
      setBusyAction("backfill-date");
      try {
        const result = await apiClient.activities.checkins.list(activity.id, {
          fromDate: nextDate,
          toDate: nextDate,
        });
        existing = result.checkins[0] ?? null;
      } catch (error) {
        const msg = translateTodayApiError(error);
        toast({ title: msg.title, description: msg.description, variant: "error" });
        return;
      } finally {
        setBusyAction(null);
      }
    }
    const nextState = getBackfillFormStateForDate(
      [],
      nextDate,
      existing ? new Map([[nextDate, existing]]) : undefined,
    );
    setSelectedBackfillDate(nextState.occurrenceDate);
    setSelectedBackfillCheckin(existing);
    setBackfillIsCompleted(nextState.isCompleted);
    setBackfillValue(nextState.recordedValue);
    setBackfillNote(nextState.note);
  };

  const handleSelectStripDay = (day: HabitDaySummaryRecord) => {
    if (!activeOverview) return;
    if (compareIsoDates(day.occurrenceDate, effectiveTodayIso) > 0) {
      return;
    }
    if (!isAnyBusy) void selectBackfillDate(day.occurrenceDate);
  };

  const handleRecordToday = async (isCompleted: boolean): Promise<void> => {
    if (!activeOverview || isCheckinLocked || isAnyBusy) return;
    const currentTarget = resolveHabitTodayMutationTarget(
      activity,
      activeOverview,
      new Date(),
      effectiveTimezone,
    );
    setBusyAction(isCompleted ? "today-complete" : "today-miss");
    try {
      const payload: RecordHabitCheckinInput = {
        expectedTodayDate: currentTarget.liveTodayIso,
        isCompleted,
        clientRecordedAt: new Date().toISOString(),
        ...(currentTarget.existingTodayCheckin !== null
          ? {
              expectedCheckinId: currentTarget.existingTodayCheckin.id,
              baseServerRevision:
                currentTarget.existingTodayCheckin.serverRevision,
            }
          : {}),
      };
      const result = await apiClient.activities.checkins.record(
        activity.id,
        payload,
      );
      setLocalOverview(result.overview);
      onOverviewChange(result.overview);
      const refreshed = await fetchHabitHistory();
      if (refreshed) {
        setCheckins(refreshed.checkins);
        setLocalOverview(refreshed.overview);
        onOverviewChange(refreshed.overview);
      }
      toast({
        title: isCompleted
          ? "چک‌این امروز ثبت شد"
          : "عدم انجام امروز ثبت شد",
        variant: isCompleted ? "success" : "info",
      });
    } catch (error) {
      const msg = translateTodayApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        onNeedRefresh();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteCheckin = async (
    checkin: HabitCheckinRecord,
    actionKey: string,
    expectedTodayDate?: string,
  ): Promise<void> => {
    if (isDeleted || isAnyBusy) return;
    setBusyAction(actionKey);
    try {
      await apiClient.activities.checkins.delete(activity.id, checkin.id, {
        baseServerRevision: checkin.serverRevision,
        expectedTodayDate,
      });
      const refreshed = await fetchHabitHistory();
      if (refreshed) {
        setCheckins(refreshed.checkins);
        setLocalOverview(refreshed.overview);
        onOverviewChange(refreshed.overview);
      }
      toast({
        title: "ثبت چک‌این پاک شد",
        variant: "info",
      });
    } catch (error) {
      const msg = translateTodayApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        onNeedRefresh();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackfillSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    if (!activeOverview || isCheckinLocked || isAnyBusy) return;

    const currentTarget = resolveHabitTodayMutationTarget(
      activity,
      activeOverview,
      new Date(),
      effectiveTimezone,
    );

    if (!isValidIsoDate(backfillDate)) {
      toast({
        title: "تاریخ رویداد نامعتبر است",
        description: "لطفاً یک تاریخ معتبر انتخاب کنید.",
        variant: "error",
      });
      return;
    }

    if (compareIsoDates(backfillDate, currentTarget.liveTodayIso) > 0) {
      toast({
        title: "ثبت برای تاریخ آینده مجاز نیست",
        description:
          "امکان ثبت چک‌این برای روزهای آینده وجود ندارد؛ حداکثر تا تاریخ امروز مجاز است.",
        variant: "error",
      });
      return;
    }

    const valueValidation = validateHabitRecordedValueInput(backfillValue);
    if (!valueValidation.ok) {
      toast({
        title: "مقدار ثبت‌شده نامعتبر است",
        description: valueValidation.error,
        variant: "error",
      });
      return;
    }

    const existingForDate = selectedBackfillCheckin;
    setBusyAction("backfill");
    try {
      const payload: RecordHabitCheckinInput = {
        occurrenceDate: backfillDate,
        isCompleted: backfillIsCompleted,
        recordedValue: valueValidation.value,
        note: backfillNote.trim().length > 0 ? backfillNote.trim() : null,
        clientRecordedAt: new Date().toISOString(),
        ...(existingForDate
          ? {
              expectedCheckinId: existingForDate.id,
              baseServerRevision: existingForDate.serverRevision,
            }
          : {}),
      };
      const result = await apiClient.activities.checkins.record(
        activity.id,
        payload,
      );
      setSelectedBackfillDate(backfillDate);
      setSelectedBackfillCheckin(result.checkin);
      setLocalOverview(result.overview);
      onOverviewChange(result.overview);
      const refreshed = await fetchHabitHistory();
      if (refreshed) {
        setCheckins(refreshed.checkins);
        setLocalOverview(refreshed.overview);
        onOverviewChange(refreshed.overview);
      }
      toast({
        title: existingForDate
          ? "ثبت تاریخ انتخاب‌شده به‌روزرسانی شد"
          : "چک‌این تاریخ انتخاب‌شده ثبت شد",
        description: formatJalaliDate(
          backfillDate,
          currentTarget.effectiveTimezone,
          { style: "long" },
        ),
        variant: "success",
      });
    } catch (error) {
      const msg = translateTodayApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        onNeedRefresh();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleTimezoneChange = async (value: string): Promise<void> => {
    if (isDeleted || isAnyBusy) return;
    const nextTimezone =
      value === PROFILE_DEFAULT_TIMEZONE_SENTINEL ? null : value;
    setBusyAction("timezone");
    try {
      await onUpdateActivity(activity, { habitTimezone: nextTimezone });
      const refreshed = await fetchHabitHistory();
      if (refreshed) {
        setCheckins(refreshed.checkins);
        setLocalOverview(refreshed.overview);
        const refreshedMap = new Map<string, HabitCheckinRecord>();
        for (const entry of refreshed.checkins) {
          if (entry.deletedAt === null) {
            refreshedMap.set(entry.occurrenceDate, entry);
          }
        }
        const nextBackfill = getBackfillFormStateForDate(
          refreshed.overview.days,
          refreshed.overview.todayIso,
          refreshedMap,
        );
        setSelectedBackfillDate(nextBackfill.occurrenceDate);
        setSelectedBackfillCheckin(refreshed.overview.todayCheckin);
        setBackfillIsCompleted(nextBackfill.isCompleted);
        setBackfillValue(nextBackfill.recordedValue);
        setBackfillNote(nextBackfill.note);
        onOverviewChange(refreshed.overview);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const saveScheduleRule = async (
    nextRule:
      | { readonly frequency: "daily" }
      | { readonly frequency: "weekly"; readonly weekdays: readonly number[] },
  ): Promise<void> => {
    if (isDeleted || isAnyBusy) return;
    setBusyAction("schedule");
    try {
      await onUpdateActivity(activity, {
        habitScheduleRule: nextRule,
      });
      const refreshed = await fetchHabitHistory();
      if (refreshed) {
        setCheckins(refreshed.checkins);
        setLocalOverview(refreshed.overview);
        onOverviewChange(refreshed.overview);
        if (refreshed.overview.habit.serverRevision > activity.serverRevision) {
          setScheduleDraft(null);
          toast({
            title: "برنامه تکرار عادت به‌روزرسانی شد",
            variant: "success",
          });
        } else {
          setScheduleDraft(null);
        }
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleScheduleModeChange = (nextMode: HabitScheduleFrequencyMode) => {
    if (isDeleted || isAnyBusy) return;
    if (nextMode === "daily") {
      setScheduleDraft({
        revisionKey: scheduleRevisionKey,
        mode: "daily",
        weekdays: [],
      });
      if (savedSchedule.mode !== "daily") {
        void saveScheduleRule({ frequency: "daily" });
      }
      return;
    }
    setScheduleDraft({
      revisionKey: scheduleRevisionKey,
      mode: "weekly",
      weekdays:
        savedSchedule.mode === "weekly" ? savedSchedule.weekdays : [],
    });
  };

  const handleToggleScheduleWeekday = (dayOfWeek: number) => {
    if (isDeleted || isAnyBusy) return;
    const nextSet = new Set(scheduleWeekdays);
    if (nextSet.has(dayOfWeek)) {
      nextSet.delete(dayOfWeek);
    } else {
      nextSet.add(dayOfWeek);
    }
    const ordered = HABIT_WEEKDAY_PILLS.map((pill) => pill.dayOfWeek).filter(
      (dow) => nextSet.has(dow),
    );
    setScheduleDraft({
      revisionKey: scheduleRevisionKey,
      mode: "weekly",
      weekdays: ordered,
    });
  };

  const isScheduleDirty =
    scheduleMode === "weekly" &&
    (savedSchedule.mode !== "weekly" ||
      scheduleWeekdays.length !== savedSchedule.weekdays.length ||
      scheduleWeekdays.some((dow, index) => dow !== savedSchedule.weekdays[index]));

  const existingBackfillCheckin = selectedBackfillCheckin;

  const backfillJalaliPreview =
    activeOverview && isValidIsoDate(backfillDate)
      ? formatJalaliDate(backfillDate, effectiveTimezone, {
          style: "long",
        })
      : null;

  return (
    <div className="space-y-4">
      {activity.deletedAt === null && <HabitTargetEditor key={`${activity.id}/${activity.serverRevision}`}
        activity={activity} timezone={effectiveTimezone} selectedDate={backfillDate || effectiveTodayIso}
        readOnly={isMutating || activity.archivedAt !== null} onSaved={onNeedRefresh} />}
      {activity.deletedAt === null && isValidIsoDate(backfillDate || effectiveTodayIso) &&
        <HabitPeriodReport id={activity.id} timezone={effectiveTimezone} date={backfillDate || effectiveTodayIso}
          overview={activeOverview} />}
      {/* Today Check-in Controls */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              ثبت روزانه عادت (Check-in)
            </span>
            {activeOverview ? (
              <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                امروز:{" "}
                {formatJalaliDate(effectiveTodayIso, effectiveTimezone, {
                  style: "long",
                })}{" "}
                ({effectiveTimezone})
              </p>
            ) : null}
          </div>

          {activeOverview ? (
            <Badge variant={getTodayStatusBadgeVariant(displayTodayStatus)}>
              {HABIT_DAY_STATUS_LABELS[displayTodayStatus]}
            </Badge>
          ) : null}
        </div>

        {activity.habitTargetValue !== null ? (
          <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
            هدف روزانه:{" "}
            <span className="font-medium text-[var(--text-primary)]">
              {formatNumberFa(activity.habitTargetValue)}
              {activity.habitTargetUnit ? ` ${activity.habitTargetUnit}` : ""}
            </span>
          </p>
        ) : null}

        {isCheckinLocked ? (
          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
            {isDeleted
              ? "برای ثبت چک‌این ابتدا عادت را بازیابی کنید."
              : isArchived
                ? "این عادت آرشیو شده است؛ برای ثبت چک‌این از آرشیو خارج کنید."
                : "این عادت متوقف شده است؛ برای ثبت چک‌این وضعیت را به «فعال» برگردانید."}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={displayTodayStatus === "completed" ? "default" : "outline"}
            disabled={isCheckinLocked || isAnyBusy || !activeOverview}
            onClick={() => void handleRecordToday(true)}
            className={cn(
              "flex-1",
              displayTodayStatus === "completed" &&
                "bg-[#40916C] text-white hover:bg-[#2d6a4f]",
            )}
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>انجام شد (Completed)</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant={displayTodayStatus === "missed" ? "default" : "outline"}
            disabled={isCheckinLocked || isAnyBusy || !activeOverview}
            onClick={() => void handleRecordToday(false)}
            className={cn(
              "flex-1",
              displayTodayStatus === "missed" &&
                "bg-[#BC6C25] text-white hover:opacity-90",
            )}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>انجام نشد (Missed)</span>
          </Button>

          {existingTodayCheckin !== null ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isDeleted || isAnyBusy}
              onClick={() => {
                const currentTarget = resolveHabitTodayMutationTarget(
                  activity,
                  activeOverview,
                  new Date(),
                  effectiveTimezone,
                );
                if (currentTarget.existingTodayCheckin === null) {
                  void fetchHabitHistory().then((refreshed) => {
                    if (!refreshed) return;
                    setCheckins(refreshed.checkins);
                    setLocalOverview(refreshed.overview);
                    onOverviewChange(refreshed.overview);
                  });
                  return;
                }
                void handleDeleteCheckin(
                  currentTarget.existingTodayCheckin,
                  "today-clear",
                  currentTarget.liveTodayIso,
                );
              }}
              className="w-full text-xs text-[var(--text-secondary)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>پاک کردن ثبت امروز</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Streak & 30-Day Period Progress + 14-Day Jalali Strip */}
      {activeOverview ? (
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[var(--bg-canvas)] px-2 py-2">
              <div className="flex items-center justify-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Flame
                  className="h-3.5 w-3.5 text-[#BC6C25]"
                  aria-hidden="true"
                />
                <span>استریک فعلی</span>
              </div>
              <p className="mt-0.5 tabular-nums text-sm font-bold text-[var(--text-primary)]">
                🔥 {formatNumberFa(activeOverview.currentStreak)} روز
              </p>
            </div>

            <div className="rounded-xl bg-[var(--bg-canvas)] px-2 py-2">
              <div className="flex items-center justify-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Trophy
                  className="h-3.5 w-3.5 text-[var(--accent-sun)]"
                  aria-hidden="true"
                />
                <span>بهترین استریک</span>
              </div>
              <p className="mt-0.5 tabular-nums text-sm font-bold text-[var(--text-primary)]">
                {formatNumberFa(activeOverview.bestStreak)} روز
              </p>
            </div>

            <div className="rounded-xl bg-[var(--bg-canvas)] px-2 py-2">
              <div className="text-[11px] text-[var(--text-secondary)]">
                پیشرفت ۳۰ روزه
              </div>
              <p className="mt-0.5 tabular-nums text-sm font-bold text-[#40916C]">
                {formatNumberFa(Math.round(activeOverview.periodProgress))}٪
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span>نوار ۱۴ روز گذشته (برای ویرایش/ثبت گذشته کلیک کنید)</span>
              <span className="tabular-nums">
                {formatNumberFa(activeOverview.completedCount)}/
                {formatNumberFa(activeOverview.days.length)}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {activeOverview.days.map((day) => {
                const isFuture =
                  compareIsoDates(day.occurrenceDate, effectiveTodayIso) > 0;
                const isSelectedDay = backfillDate === day.occurrenceDate;
                const fullJalaliLabel = formatJalaliDate(
                  day.occurrenceDate,
                  activeOverview.effectiveTimezone,
                  { style: "full" },
                );
                const shortJalali = formatJalaliDate(
                  day.occurrenceDate,
                  activeOverview.effectiveTimezone,
                  { style: "numeric", includeYear: false },
                );
                const statusLabel = HABIT_DAY_STATUS_LABELS[day.status];

                return (
                  <button
                    key={day.occurrenceDate}
                    type="button"
                    disabled={isFuture}
                    onClick={() => handleSelectStripDay(day)}
                    title={`${fullJalaliLabel} — ${statusLabel}`}
                    aria-label={`${fullJalaliLabel} — ${statusLabel}`}
                    aria-pressed={isSelectedDay}
                    className={cn(
                      "forest-transition flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 text-[10px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
                      getDayTileClasses(day.status, isSelectedDay),
                    )}
                  >
                    <span className="tabular-nums leading-none">
                      {shortJalali}
                    </span>
                    <span className="leading-none" aria-hidden="true">
                      {day.status === "completed" ? (
                        <Check className="h-3 w-3" />
                      ) : day.status === "missed" ? (
                        <X className="h-3 w-3" />
                      ) : day.status === "pending" ? (
                        "•"
                      ) : day.status === "unscheduled" ? (
                        "—"
                      ) : (
                        "·"
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Backfill Form (occurrenceDate != recordedAt) */}
      {activeOverview ? (
        <form
          onSubmit={handleBackfillSubmit}
          className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <History className="h-3.5 w-3.5 text-[var(--accent-sprout)]" aria-hidden="true" />
              <span>ثبت یا ویرایش روزهای گذشته (Backfill)</span>
            </span>
            {existingBackfillCheckin ? (
              <Badge variant="outline" className="text-[10px]">
                دارای ثبت قبلی
              </Badge>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`habit-backfill-date-${activity.id}`}
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              تاریخ رویداد (occurrence_date)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id={`habit-backfill-date-${activity.id}`}
                type="date"
                max={effectiveTodayIso}
                value={backfillDate}
                onChange={(event) => void selectBackfillDate(event.target.value)}
                dir="ltr"
                disabled={isCheckinLocked || isAnyBusy}
                className="h-9 w-auto flex-1 bg-[var(--bg-surface)] text-xs tabular-nums"
              />
              {backfillJalaliPreview ? (
                <Badge variant="moss" className="tabular-nums text-[11px]">
                  <Calendar className="h-3 w-3" aria-hidden="true" />
                  <span>{backfillJalaliPreview}</span>
                </Badge>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isCheckinLocked || isAnyBusy}
              onClick={() => setBackfillIsCompleted(true)}
              className={cn(
                "forest-transition flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-medium",
                backfillIsCompleted
                  ? "border-[#40916C] bg-[#40916C] text-white"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>انجام شد</span>
            </button>
            <button
              type="button"
              disabled={isCheckinLocked || isAnyBusy}
              onClick={() => setBackfillIsCompleted(false)}
              className={cn(
                "forest-transition flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-medium",
                !backfillIsCompleted
                  ? "border-[#BC6C25] bg-[#BC6C25] text-white"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>انجام نشد</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor={`habit-backfill-value-${activity.id}`}
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                مقدار ثبت‌شده
                {activity.habitTargetUnit
                  ? ` (${activity.habitTargetUnit})`
                  : " (اختیاری)"}
              </label>
              <Input
                id={`habit-backfill-value-${activity.id}`}
                type="number"
                min={0}
                max={MAX_HABIT_RECORDED_VALUE}
                step="any"
                value={backfillValue}
                onChange={(event) => setBackfillValue(event.target.value)}
                dir="ltr"
                placeholder={
                  activity.habitTargetValue !== null
                    ? String(activity.habitTargetValue)
                    : "مثلاً 30"
                }
                disabled={isCheckinLocked || isAnyBusy}
                className="h-9 bg-[var(--bg-surface)] text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor={`habit-backfill-note-${activity.id}`}
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                یادداشت (اختیاری)
              </label>
              <Input
                id={`habit-backfill-note-${activity.id}`}
                value={backfillNote}
                onChange={(event) => setBackfillNote(event.target.value)}
                dir={inputDir(backfillNote, "fa")}
                placeholder="توضیح کوتاه برای این روز..."
                disabled={isCheckinLocked || isAnyBusy}
                className="h-9 bg-[var(--bg-surface)] text-xs"
              />
            </div>
          </div>

          <Button
            type="submit"
            size="sm"
            disabled={
              isCheckinLocked || isAnyBusy || !isValidIsoDate(backfillDate)
            }
            className="w-full"
          >
            <span>
              {existingBackfillCheckin
                ? "به‌روزرسانی چک‌این این تاریخ"
                : "ثبت چک‌این برای این تاریخ"}
            </span>
          </Button>
        </form>
      ) : null}

      {/* Habit Settings: Schedule Rule & Timezone */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
        <div className="space-y-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>برنامه تکرار عادت</span>
          </span>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={isDeleted || isAnyBusy}
              onClick={() => handleScheduleModeChange("daily")}
              aria-pressed={scheduleMode === "daily"}
              className={cn(
                "forest-transition flex h-9 cursor-pointer items-center justify-center rounded-xl border px-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] disabled:cursor-not-allowed disabled:opacity-50",
                scheduleMode === "daily"
                  ? "border-[#40916C] bg-[#40916C] text-white"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              همه روزهای هفته
            </button>
            <button
              type="button"
              disabled={isDeleted || isAnyBusy}
              onClick={() => handleScheduleModeChange("weekly")}
              aria-pressed={scheduleMode === "weekly"}
              className={cn(
                "forest-transition flex h-9 cursor-pointer items-center justify-center rounded-xl border px-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] disabled:cursor-not-allowed disabled:opacity-50",
                scheduleMode === "weekly"
                  ? "border-[#40916C] bg-[#40916C] text-white"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              روزهای انتخابی هفته
            </button>
          </div>

          {scheduleMode === "weekly" ? (
            <div className="space-y-2 pt-0.5">
              <div
                className="grid grid-cols-7 gap-1"
                role="group"
                aria-label="انتخاب روزهای هفته"
              >
                {HABIT_WEEKDAY_PILLS.map((pill) => {
                  const isActiveDay = scheduleWeekdays.includes(pill.dayOfWeek);
                  return (
                    <button
                      key={pill.dayOfWeek}
                      type="button"
                      disabled={isDeleted || isAnyBusy}
                      onClick={() =>
                        handleToggleScheduleWeekday(pill.dayOfWeek)
                      }
                      aria-label={pill.fullLabel}
                      aria-pressed={isActiveDay}
                      title={pill.fullLabel}
                      className={cn(
                        "forest-transition flex h-8 cursor-pointer items-center justify-center rounded-xl border text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] disabled:cursor-not-allowed disabled:opacity-50",
                        isActiveDay
                          ? "border-[#40916C] bg-[#40916C] text-white"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-sprout)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      {pill.shortLabel}
                    </button>
                  );
                })}
              </div>

              {scheduleWeekdays.length === 0 ? (
                <p className="text-[11px] text-[var(--text-muted)]">
                  حداقل یک روز هفته را انتخاب کنید.
                </p>
              ) : null}

              {isScheduleDirty && !isDeleted ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={isAnyBusy || scheduleWeekdays.length === 0}
                  onClick={() =>
                    void saveScheduleRule({
                      frequency: "weekly",
                      weekdays: scheduleWeekdays,
                    })
                  }
                  className="w-full"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ذخیره روزهای انتخابی</span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Habit Timezone Selector */}
        <div className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>منطقه زمانی عادت (مرز روزانه)</span>
          </label>
          <Select
            value={
              activity.habitTimezone ?? PROFILE_DEFAULT_TIMEZONE_SENTINEL
            }
            disabled={isDeleted || isAnyBusy}
            onValueChange={(value) => void handleTimezoneChange(value)}
          >
            <SelectTrigger aria-label="منطقه زمانی عادت">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={PROFILE_DEFAULT_TIMEZONE_SENTINEL}>
                پیش‌فرض پروفایل
              </SelectItem>
              {timezoneOptions.map((preset) => (
                <SelectItem key={preset.value} value={preset.value}>
                  {preset.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Recent Check-ins Log distinguishing occurrenceDate vs recordedAt */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تاریخچه ثبت‌های اخیر</span>
          </span>
          <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
            {formatNumberFa(sortedCheckins.length)} مورد
          </span>
        </div>

        {isLoading ? (
          <p className="py-2 text-center text-xs text-[var(--text-muted)]">
            در حال بارگذاری تاریخچه عادت...
          </p>
        ) : sortedCheckins.length === 0 ? (
          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-3 text-center text-xs text-[var(--text-muted)]">
            هنوز چک‌اینی برای این عادت ثبت نشده است.
          </p>
        ) : (
          <div className="space-y-1.5">
            {visibleLogs.map((entry) => {
              const tz = activeOverview?.effectiveTimezone ?? "Asia/Tehran";
              const occurrenceLabel = formatJalaliDate(
                entry.occurrenceDate,
                tz,
                { style: "medium" },
              );
              const recordedAtLabel = formatJalaliDate(entry.recordedAt, tz, {
                style: "medium",
                includeTime: true,
              });
              return (
                <div
                  key={entry.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={entry.isCompleted ? "sage" : "clay"}
                        className="text-[10px]"
                      >
                        {entry.isCompleted ? "انجام شده" : "از دست رفته"}
                      </Badge>
                      <span className="tabular-nums font-medium text-[var(--text-primary)]">
                        تاریخ رویداد: {occurrenceLabel}
                      </span>
                      {entry.recordedValue !== null ? (
                        <Badge variant="outline" className="tabular-nums text-[10px]">
                          {formatNumberFa(entry.recordedValue)}
                          {activity.habitTargetUnit
                            ? ` ${activity.habitTargetUnit}`
                            : ""}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="tabular-nums text-[11px] text-[var(--text-muted)]">
                      زمان ثبت واقعی: {recordedAtLabel}
                    </p>
                    {entry.note ? (
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {entry.note}
                      </p>
                    ) : null}
                  </div>

                  {!isDeleted ? (
                    <button
                      type="button"
                      disabled={isAnyBusy}
                      onClick={() =>
                        void handleDeleteCheckin(entry, `delete:${entry.id}`)
                      }
                      aria-label={`حذف ثبت ${occurrenceLabel}`}
                      title="حذف این ثبت"
                      className="forest-transition rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--pill-clay-bg)] hover:text-[var(--pill-clay-text)] disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              );
            })}

            {sortedCheckins.length > 8 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowAllLogs((prev) => !prev)}
                className="w-full text-xs"
              >
                {showAllLogs
                  ? "نمایش کمتر"
                  : `نمایش ثبت‌های ۹۰ روز اخیر (${formatNumberFa(sortedCheckins.length)} مورد)`}
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
