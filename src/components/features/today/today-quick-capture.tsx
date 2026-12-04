"use client";

import * as React from "react";
import { CalendarClock, ListTodo, Plus, Sprout } from "lucide-react";
import { Button, Input } from "@/components/ui";
import type { ActivityTypeDto } from "@/shared/contracts";
import { inputDir } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import { ACTIVITY_TYPE_META, type TodayTabKey } from "./today-helpers";

export interface TodayQuickCaptureProps {
  readonly activeTab: TodayTabKey;
  readonly isSubmitting: boolean;
  readonly onCreate: (input: {
    readonly title: string;
    readonly type: ActivityTypeDto;
  }) => Promise<boolean>;
}

const TYPE_OPTIONS: readonly {
  readonly type: ActivityTypeDto;
  readonly Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { type: "todo", Icon: ListTodo },
  { type: "task", Icon: CalendarClock },
  { type: "habit", Icon: Sprout },
];

export function TodayQuickCapture({
  activeTab,
  isSubmitting,
  onCreate,
}: TodayQuickCaptureProps) {
  const [title, setTitle] = React.useState("");
  const [activityType, setActivityType] =
    React.useState<ActivityTypeDto>("todo");

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    const trimmed = title.trim();
    if (trimmed.length === 0 || isSubmitting) {
      return;
    }
    const created = await onCreate({ title: trimmed, type: activityType });
    if (created) {
      setTitle("");
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            dir={inputDir(title, "fa")}
            placeholder={
              activeTab === "my_day"
                ? "ثبت سریع برای امروز (مثلاً: تماس با تیم، مطالعه ۳۰ دقیقه)..."
                : "ثبت سریع فعالیت جدید..."
            }
            aria-label="عنوان فعالیت جدید"
            maxLength={240}
            disabled={isSubmitting}
            className="h-11 bg-[var(--bg-subtle)]/55"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="نوع فعالیت"
            className="inline-flex items-center gap-1 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1"
          >
            {TYPE_OPTIONS.map(({ type, Icon }) => {
              const selected = activityType === type;
              const meta = ACTIVITY_TYPE_META[type];
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={isSubmitting}
                  onClick={() => setActivityType(type)}
                  className={cn(
                    "forest-transition inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
                    selected
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>

          <Button
            type="submit"
            disabled={isSubmitting || title.trim().length === 0}
            className="h-10 px-4"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? "در حال ثبت..." : "افزودن"}</span>
          </Button>
        </div>
      </div>

      {activeTab === "my_day" ? (
        <p className="mt-2 text-start text-[11px] text-[var(--text-secondary)]">
          فعالیت جدید به‌صورت خودکار برای <span className="font-medium text-[var(--brand-primary)]">امروز من</span> برنامه‌ریزی می‌شود.
        </p>
      ) : null}
    </form>
  );
}
