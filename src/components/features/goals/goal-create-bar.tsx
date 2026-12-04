"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, Plus, Target } from "lucide-react";
import { apiClient } from "@/components/lib/api-client";
import type {
  LifeAreaRecord,
  VisionRecord,
} from "@/components/lib/api-client";
import type { ProgressModeDto } from "@/shared/contracts";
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
import { getGoalsApiErrorMessage, PROGRESS_MODE_LABELS } from "./goals-types";

const NONE_SENTINEL = "__none__";

export interface GoalCreateBarProps {
  readonly lifeAreas: readonly LifeAreaRecord[];
  readonly visions: readonly VisionRecord[];
  readonly onCreated: (goalId: string) => Promise<void>;
}

export function GoalCreateBar({
  lifeAreas,
  visions,
  onCreated,
}: GoalCreateBarProps) {
  const { toast } = useToast();
  const [title, setTitle] = React.useState("");
  const [showOptions, setShowOptions] = React.useState(false);
  const [why, setWhy] = React.useState("");
  const [progressMode, setProgressMode] =
    React.useState<ProgressModeDto>("automatic");
  const [manualProgress, setManualProgress] = React.useState("0");
  const [selectedLifeAreaId, setSelectedLifeAreaId] =
    React.useState<string>(NONE_SENTINEL);
  const [selectedVisionId, setSelectedVisionId] =
    React.useState<string>(NONE_SENTINEL);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const activeLifeAreas = lifeAreas.filter((la) => !la.deletedAt && !la.archivedAt);
  const activeVisions = visions.filter((v) => !v.deletedAt && !v.archivedAt);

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
        description: "مقدار پیشرفت دستی باید عددی بین ۰ تا ۱۰۰ باشد.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await apiClient.goals.create({
        title: trimmedTitle,
        why: why.trim() ? why.trim() : null,
        progressMode,
        manualProgress: progressMode === "manual" ? parsedManual : null,
        lifeAreaId: selectedLifeAreaId === NONE_SENTINEL ? undefined : selectedLifeAreaId,
        visionId: selectedVisionId === NONE_SENTINEL ? undefined : selectedVisionId,
      });

      setTitle("");
      setWhy("");
      setProgressMode("automatic");
      setManualProgress("0");
      setSelectedLifeAreaId(NONE_SENTINEL);
      setSelectedVisionId(NONE_SENTINEL);
      setShowOptions(false);

      await onCreated(created.id);
      toast({
        variant: "success",
        title: "هدف جدید ایجاد شد",
        description: `«${created.title}» به اهداف شما اضافه شد.`,
      });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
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
          <Target
            className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--accent-sprout)]"
            aria-hidden="true"
          />
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            dir={inputDir(title)}
            placeholder="افزودن هدف جدید فقط با یک عنوان... (مثلاً: تکمیل دوره معماری نرم‌افزار)"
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
            <span>{isSubmitting ? "در حال ایجاد..." : "افزودن هدف"}</span>
          </Button>
        </div>
      </div>

      {showOptions ? (
        <div className="mt-3.5 grid gap-3 border-t border-[var(--border-subtle)] pt-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              چرایی و انگیزه (Why)
            </label>
            <Textarea
              value={why}
              onChange={(e) => setWhy(e.target.value)}
              dir={inputDir(why)}
              placeholder="چرا این هدف برای شما مهم است؟"
              className="min-h-[74px]"
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2.5">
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
                  پیشرفت اولیه (۰ تا ۱۰۰)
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

          <div className="space-y-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                حوزه زندگی
              </label>
              <Select
                value={selectedLifeAreaId}
                onValueChange={setSelectedLifeAreaId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="انتخاب حوزه..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_SENTINEL}>بدون حوزه</SelectItem>
                  {activeLifeAreas.map((la) => (
                    <SelectItem key={la.id} value={la.id}>
                      {la.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                چشم‌انداز
              </label>
              <Select
                value={selectedVisionId}
                onValueChange={setSelectedVisionId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="انتخاب چشم‌انداز..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_SENTINEL}>بدون چشم‌انداز</SelectItem>
                  {activeVisions.map((vision) => (
                    <SelectItem key={vision.id} value={vision.id}>
                      {vision.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}
