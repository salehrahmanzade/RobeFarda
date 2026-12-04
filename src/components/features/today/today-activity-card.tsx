"use client";

import * as React from "react";
import {
  ArchiveRestore,
  CalendarClock,
  CalendarDays,
  ListTodo,
  RotateCcw,
  Sprout,
  Star,
  Sun,
} from "lucide-react";
import type { ActivityRecord } from "@/components/lib/api-client";
import { Badge, Button, Checkbox } from "@/components/ui";
import { cn } from "@/shared/utils/cn";
import {
  ACTIVITY_TYPE_META,
  COMPLETION_STATE_LABELS,
  PRIORITY_META,
  formatJalaliShortDate,
} from "./today-helpers";

export interface TodayActivityCardProps {
  readonly activity: ActivityRecord;
  readonly isSelected: boolean;
  readonly todayIso: string | null;
  readonly isBusy: boolean;
  readonly onSelect: (activity: ActivityRecord) => void;
  readonly onToggleComplete: (activity: ActivityRecord) => void;
  readonly onToggleStar: (activity: ActivityRecord) => void;
  readonly onToggleMyDay: (activity: ActivityRecord) => void;
  readonly onUnarchive: (activity: ActivityRecord) => void;
  readonly onRestore: (activity: ActivityRecord) => void;
}

function ActivityTypeGlyph({
  type,
  className,
}: {
  readonly type: ActivityRecord["type"];
  readonly className?: string;
}) {
  switch (type) {
    case "task":
      return <CalendarClock className={className} aria-hidden="true" />;
    case "habit":
      return <Sprout className={className} aria-hidden="true" />;
    default:
      return <ListTodo className={className} aria-hidden="true" />;
  }
}

export function TodayActivityCard({
  activity,
  isSelected,
  todayIso,
  isBusy,
  onSelect,
  onToggleComplete,
  onToggleStar,
  onToggleMyDay,
  onUnarchive,
  onRestore,
}: TodayActivityCardProps) {
  const typeMeta = ACTIVITY_TYPE_META[activity.type];
  const priorityMeta = PRIORITY_META[activity.priority] ?? PRIORITY_META[0]!;
  const isCompleted = activity.completionState === "completed";
  const isCancelled = activity.completionState === "cancelled";
  const isArchived = activity.archivedAt !== null;
  const isDeleted = activity.deletedAt !== null;
  const isReadOnlyLifecycle = isArchived || isDeleted;
  const isInMyDay =
    todayIso !== null && activity.plannedForDate === todayIso;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(activity)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(activity);
        }
      }}
      aria-pressed={isSelected}
      className={cn(
        "forest-transition group flex cursor-pointer items-center justify-between gap-3 rounded-[16px] border bg-[var(--bg-surface)] p-3.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
        isSelected
          ? "border-[var(--accent-sprout)] bg-[var(--tint-moss)]/25"
          : "border-[var(--border-subtle)] hover:-translate-y-0.5 hover:border-[var(--accent-sprout)]/50",
        (isCompleted || isCancelled || isReadOnlyLifecycle) && "opacity-85",
      )}
    >
      {/* Start: 42x42 Tinted Icon Tile + Title & Metadata */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div
          className={cn(
            "flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl",
            typeMeta.tileBgClass,
            typeMeta.tileTextClass,
          )}
          aria-hidden="true"
        >
          <ActivityTypeGlyph type={activity.type} className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "truncate text-sm font-semibold leading-snug text-[var(--text-primary)]",
                (isCompleted || isCancelled) &&
                  "line-through text-[var(--text-secondary)]",
              )}
            >
              {activity.title}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activity.priority > 0 ? (
              <Badge variant={priorityMeta.badgeVariant}>
                اولویت {priorityMeta.label}
              </Badge>
            ) : null}

            {activity.plannedForDate ? (
              <Badge
                variant={isInMyDay ? "moss" : "outline"}
                className="tabular-nums"
              >
                <CalendarDays className="h-3 w-3" aria-hidden="true" />
                <span>
                  {isInMyDay
                    ? "امروز من"
                    : formatJalaliShortDate(activity.plannedForDate)}
                </span>
              </Badge>
            ) : null}

            {isCancelled ? (
              <Badge variant="earth">
                {COMPLETION_STATE_LABELS.cancelled}
              </Badge>
            ) : null}

            {isDeleted ? <Badge variant="clay">حذف‌شده</Badge> : null}
            {!isDeleted && isArchived ? (
              <Badge variant="sand">آرشیوشده</Badge>
            ) : null}
          </div>
        </div>
      </div>

      {/* End: Quick Actions + 22x22 Forest Completion Checkbox */}
      <div
        className="flex shrink-0 items-center gap-1.5"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        {isDeleted ? (
          <Button
            variant="moss"
            size="sm"
            disabled={isBusy}
            onClick={() => onRestore(activity)}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>بازیابی</span>
          </Button>
        ) : isArchived ? (
          <Button
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => onUnarchive(activity)}
          >
            <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
            <span>خروج از آرشیو</span>
          </Button>
        ) : (
          <>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onToggleMyDay(activity)}
              aria-label={
                isInMyDay ? "حذف از امروز من" : "افزودن به امروز من"
              }
              title={isInMyDay ? "حذف از امروز من" : "افزودن به امروز من"}
              className={cn(
                "forest-transition flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] disabled:opacity-50",
                isInMyDay
                  ? "bg-[var(--tint-moss)] text-[#1B4332] dark:text-[#52B788]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
              )}
            >
              <Sun className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => onToggleStar(activity)}
              aria-label={
                activity.isStarred ? "برداشتن ستاره" : "ستاره‌دار کردن"
              }
              title={activity.isStarred ? "برداشتن ستاره" : "ستاره‌دار کردن"}
              className={cn(
                "forest-transition flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] disabled:opacity-50",
                activity.isStarred
                  ? "text-[var(--accent-sun)] hover:bg-[var(--pill-sand-bg)]/60"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
              )}
            >
              <Star
                className={cn(
                  "h-4 w-4",
                  activity.isStarred && "fill-[var(--accent-sun)]",
                )}
                aria-hidden="true"
              />
            </button>

            <div className="ps-1">
              <Checkbox
                shape={activity.type === "habit" ? "circle" : "rounded"}
                checked={isCompleted}
                disabled={isBusy}
                onCheckedChange={() => onToggleComplete(activity)}
                aria-label={
                  isCompleted
                    ? `باز کردن مجدد ${activity.title}`
                    : `تکمیل ${activity.title}`
                }
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
