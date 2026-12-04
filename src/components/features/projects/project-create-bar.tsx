"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, FolderKanban, Plus } from "lucide-react";
import { apiClient } from "@/components/lib/api-client";
import type {
  GoalStatusDto,
  ProgressModeDto,
} from "@/shared/contracts";
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  useToast,
} from "@/components/ui";
import { inputDir } from "@/shared/date-time";
import {
  getProjectsApiErrorMessage,
  PROGRESS_MODE_LABELS,
  PROJECT_STATUS_LABELS,
} from "./projects-types";

export interface ProjectCreateBarProps {
  readonly onCreated: (projectId: string) => Promise<void>;
}

export function ProjectCreateBar({ onCreated }: ProjectCreateBarProps) {
  const { toast } = useToast();
  const [title, setTitle] = React.useState("");
  const [showOptions, setShowOptions] = React.useState(false);
  const [description, setDescription] = React.useState("");
  const [status, setStatus] = React.useState<GoalStatusDto>("active");
  const [progressMode, setProgressMode] =
    React.useState<ProgressModeDto>("automatic");
  const [manualProgress, setManualProgress] = React.useState("0");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    const parsedManual =
      progressMode === "manual" ? Number(manualProgress) : undefined;
    if (
      progressMode === "manual" &&
      (parsedManual === undefined ||
        !Number.isFinite(parsedManual) ||
        parsedManual < 0 ||
        parsedManual > 100)
    ) {
      toast({
        variant: "error",
        title: "درصد پیشرفت دستی نامعتبر است",
        description: "باید عددی بین ۰ تا ۱۰۰ باشد.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await apiClient.projects.create({
        title: trimmedTitle,
        description: description.trim() ? description.trim() : null,
        status,
        progressMode,
        manualProgress: progressMode === "manual" ? parsedManual : null,
      });

      setTitle("");
      setDescription("");
      setStatus("active");
      setProgressMode("automatic");
      setManualProgress("0");
      setShowOptions(false);

      await onCreated(created.id);
      toast({
        variant: "success",
        title: "پروژه مستقل ایجاد شد",
        description: `«${created.title}» آماده برنامه‌ریزی و اتصال است.`,
      });
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <FolderKanban
            className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--accent-sprout)]"
            aria-hidden="true"
          />
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            dir={inputDir(title)}
            placeholder="افزودن پروژه جدید... (مثلاً: بازطراحی صفحه فرود یا اسباب‌کشی)"
            disabled={isSubmitting}
            className="ps-10"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => setShowOptions((prev) => !prev)}
            className="gap-1.5"
          >
            {showOptions ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>جزئیات اختیاری</span>
          </Button>

          <Button
            type="submit"
            disabled={isSubmitting || title.trim().length === 0}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? "در حال ایجاد..." : "افزودن پروژه"}</span>
          </Button>
        </div>
      </div>

      {showOptions ? (
        <div className="mt-3.5 grid gap-3 border-t border-[var(--border-subtle)] pt-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              توضیحات پروژه (اختیاری)
            </label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              dir={inputDir(description)}
              placeholder="محدوده، خروجی مورد انتظار یا یادداشت کوتاه..."
              className="min-h-[76px]"
              disabled={isSubmitting}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              وضعیت اولیه
            </label>
            <Select
              value={status}
              onValueChange={(val) => setStatus(val as GoalStatusDto)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">
                  {PROJECT_STATUS_LABELS.active}
                </SelectItem>
                <SelectItem value="on_hold">
                  {PROJECT_STATUS_LABELS.on_hold}
                </SelectItem>
                <SelectItem value="completed">
                  {PROJECT_STATUS_LABELS.completed}
                </SelectItem>
                <SelectItem value="cancelled">
                  {PROJECT_STATUS_LABELS.cancelled}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                روش محاسبه پیشرفت
              </label>
              <Select
                value={progressMode}
                onValueChange={(val) =>
                  setProgressMode(val as ProgressModeDto)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="automatic">
                    {PROGRESS_MODE_LABELS.automatic}
                  </SelectItem>
                  <SelectItem value="weighted_automatic">
                    {PROGRESS_MODE_LABELS.weighted_automatic}
                  </SelectItem>
                  <SelectItem value="manual">
                    {PROGRESS_MODE_LABELS.manual}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {progressMode === "manual" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  پیشرفت دستی (۰ تا ۱۰۰٪)
                </label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={manualProgress}
                  onChange={(e) => setManualProgress(e.target.value)}
                  dir="ltr"
                  className="tabular-nums"
                  disabled={isSubmitting}
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </form>
  );
}
