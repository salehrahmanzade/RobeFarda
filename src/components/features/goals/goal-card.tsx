"use client";

import * as React from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Flag,
  Layers,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { apiClient } from "@/components/lib/api-client";
import type {
  GoalWithProgressRecord,
  LifeAreaRecord,
  MilestoneWithProgressRecord,
  RoadmapWithProgressRecord,
  VisionRecord,
} from "@/components/lib/api-client";
import type {
  MilestoneCompletionModeDto,
  ProgressModeDto,
} from "@/shared/contracts";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useToast,
} from "@/components/ui";
import { inputDir } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import {
  formatJalaliShort,
  formatNumberFa,
  formatPercentFa,
  getGoalsApiErrorMessage,
  getLifeAreaPillVariant,
  getProgressIndicatorClass,
  GOAL_STATUS_BADGE_VARIANT,
  GOAL_STATUS_LABELS,
  type GoalInspectorSelection,
  MILESTONE_COMPLETION_MODE_LABELS,
  MILESTONE_STATUS_LABELS,
  PROGRESS_MODE_LABELS,
} from "./goals-types";

export interface GoalCardProps {
  readonly goal: GoalWithProgressRecord;
  readonly roadmaps: readonly RoadmapWithProgressRecord[];
  readonly milestonesByRoadmapId: Readonly<
    Record<string, readonly MilestoneWithProgressRecord[]>
  >;
  readonly linkedLifeAreas: readonly LifeAreaRecord[];
  readonly linkedVisions: readonly VisionRecord[];
  readonly selectedInspector: GoalInspectorSelection | null;
  readonly onInspect: (selection: GoalInspectorSelection) => void;
  readonly onRefresh: () => Promise<void>;
}

export function GoalCard({
  goal,
  roadmaps,
  milestonesByRoadmapId,
  linkedLifeAreas,
  linkedVisions,
  selectedInspector,
  onInspect,
  onRefresh,
}: GoalCardProps) {
  const { toast } = useToast();
  const [expanded, setExpanded] = React.useState(false);
  const [showArchivedChildren, setShowArchivedChildren] = React.useState(false);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  // Quick add roadmap state
  const [showAddRoadmap, setShowAddRoadmap] = React.useState(false);
  const [newRoadmapTitle, setNewRoadmapTitle] = React.useState("");
  const [newRoadmapMode, setNewRoadmapMode] =
    React.useState<ProgressModeDto>("automatic");
  const [newRoadmapWeight, setNewRoadmapWeight] = React.useState("");

  // Quick add milestone state (per roadmapId)
  const [addingMilestoneForRoadmapId, setAddingMilestoneForRoadmapId] =
    React.useState<string | null>(null);
  const [newMilestoneTitle, setNewMilestoneTitle] = React.useState("");
  const [newMilestoneMode, setNewMilestoneMode] =
    React.useState<MilestoneCompletionModeDto>("automatic");
  const [newMilestoneManualWeight, setNewMilestoneManualWeight] =
    React.useState("50");
  const [newMilestoneManualProgress, setNewMilestoneManualProgress] =
    React.useState("0");
  const [newMilestoneWeight, setNewMilestoneWeight] = React.useState("");

  const isGoalSelected =
    selectedInspector?.kind === "goal" && selectedInspector.id === goal.id;
  const isGoalDeleted = goal.deletedAt !== null;
  const isGoalArchived = goal.archivedAt !== null;

  const activeRoadmaps = roadmaps.filter(
    (r) => r.deletedAt === null && r.archivedAt === null,
  );
  const hiddenRoadmaps = roadmaps.filter(
    (r) => r.deletedAt !== null || r.archivedAt !== null,
  );
  const visibleRoadmaps = showArchivedChildren ? roadmaps : activeRoadmaps;

  const activeMilestonesCount = activeRoadmaps.reduce((acc, roadmap) => {
    const list = milestonesByRoadmapId[roadmap.id] ?? [];
    return (
      acc +
      list.filter((m) => m.deletedAt === null && m.archivedAt === null).length
    );
  }, 0);

  const createdJalali = formatJalaliShort(goal.createdAt);

  async function handleGoalLifecycle(
    action: "archive" | "unarchive" | "delete" | "restore",
  ) {
    setBusyKey(`goal:${goal.id}`);
    try {
      if (action === "archive") {
        await apiClient.goals.archive(goal.id, {
          baseServerRevision: goal.serverRevision,
        });
        toast({ variant: "info", title: "هدف آرشیو شد" });
      } else if (action === "unarchive") {
        await apiClient.goals.unarchive(goal.id, {
          baseServerRevision: goal.serverRevision,
        });
        toast({ variant: "success", title: "هدف از آرشیو خارج شد" });
      } else if (action === "delete") {
        await apiClient.goals.delete(goal.id, {
          baseServerRevision: goal.serverRevision,
        });
        toast({
          variant: "info",
          title: "هدف حذف نرم شد",
          description: "فعالیت‌ها و پروژه‌های متصل دست‌نخورده باقی ماندند.",
        });
      } else {
        await apiClient.goals.restore(goal.id, {
          baseServerRevision: goal.serverRevision,
        });
        toast({ variant: "success", title: "هدف بازیابی شد" });
      }
      await onRefresh();
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateRoadmap(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = newRoadmapTitle.trim();
    if (!trimmed) return;

    const trimmedWeight = newRoadmapWeight.trim();
    const parsedWeight = trimmedWeight ? Number(trimmedWeight) : null;
    if (
      parsedWeight !== null &&
      (!Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 1000)
    ) {
      toast({
        variant: "error",
        title: "وزن نقشه راه نامعتبر است",
        description: "وزن باید عددی مثبت و حداکثر ۱۰۰۰ باشد.",
      });
      return;
    }

    setBusyKey(`create-roadmap:${goal.id}`);
    try {
      await apiClient.roadmaps.create({
        goalId: goal.id,
        title: trimmed,
        progressMode: newRoadmapMode,
        weight: parsedWeight,
      });
      setNewRoadmapTitle("");
      setNewRoadmapMode("automatic");
      setNewRoadmapWeight("");
      setShowAddRoadmap(false);
      await onRefresh();
      toast({ variant: "success", title: "نقشه راه جدید اضافه شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRoadmapLifecycle(
    roadmap: RoadmapWithProgressRecord,
    action: "archive" | "unarchive" | "delete" | "restore",
  ) {
    setBusyKey(`roadmap:${roadmap.id}`);
    try {
      if (action === "archive") {
        await apiClient.roadmaps.archive(roadmap.id, {
          baseServerRevision: roadmap.serverRevision,
        });
        toast({ variant: "info", title: "نقشه راه آرشیو شد" });
      } else if (action === "unarchive") {
        await apiClient.roadmaps.unarchive(roadmap.id, {
          baseServerRevision: roadmap.serverRevision,
        });
        toast({ variant: "success", title: "نقشه راه از آرشیو خارج شد" });
      } else if (action === "delete") {
        await apiClient.roadmaps.delete(roadmap.id, {
          baseServerRevision: roadmap.serverRevision,
        });
        toast({
          variant: "info",
          title: "نقشه راه حذف نرم شد",
          description: "فعالیت‌های متصل حفظ شدند.",
        });
      } else {
        await apiClient.roadmaps.restore(roadmap.id, {
          baseServerRevision: roadmap.serverRevision,
        });
        toast({ variant: "success", title: "نقشه راه بازیابی شد" });
      }
      await onRefresh();
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateMilestone(
    event: React.FormEvent,
    roadmapId: string,
  ) {
    event.preventDefault();
    const trimmed = newMilestoneTitle.trim();
    if (!trimmed) return;

    const trimmedWeight = newMilestoneWeight.trim();
    const parsedWeight = trimmedWeight ? Number(trimmedWeight) : null;
    if (
      parsedWeight !== null &&
      (!Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 1000)
    ) {
      toast({
        variant: "error",
        title: "وزن ایستگاه نامعتبر است",
        description: "وزن باید عددی مثبت باشد.",
      });
      return;
    }

    const parsedManualWeight =
      newMilestoneMode === "hybrid" ? Number(newMilestoneManualWeight) : null;
    if (
      newMilestoneMode === "hybrid" &&
      (parsedManualWeight === null ||
        !Number.isFinite(parsedManualWeight) ||
        parsedManualWeight < 0 ||
        parsedManualWeight > 100)
    ) {
      toast({
        variant: "error",
        title: "وزن دستی در حالت ترکیبی نامعتبر است",
        description: "وزن بخش دستی باید بین ۰ تا ۱۰۰ باشد.",
      });
      return;
    }

    const parsedManualProgress =
      newMilestoneMode === "manual" || newMilestoneMode === "hybrid"
        ? Number(newMilestoneManualProgress)
        : null;
    if (
      parsedManualProgress !== null &&
      (!Number.isFinite(parsedManualProgress) ||
        parsedManualProgress < 0 ||
        parsedManualProgress > 100)
    ) {
      toast({
        variant: "error",
        title: "درصد پیشرفت دستی نامعتبر است",
        description: "مقدار پیشرفت دستی باید بین ۰ تا ۱۰۰ باشد.",
      });
      return;
    }

    setBusyKey(`create-milestone:${roadmapId}`);
    try {
      await apiClient.milestones.create({
        roadmapId,
        title: trimmed,
        completionMode: newMilestoneMode,
        manualWeight: parsedManualWeight,
        manualProgress: parsedManualProgress,
        weight: parsedWeight,
      });
      setNewMilestoneTitle("");
      setNewMilestoneMode("automatic");
      setNewMilestoneManualWeight("50");
      setNewMilestoneManualProgress("0");
      setNewMilestoneWeight("");
      setAddingMilestoneForRoadmapId(null);
      await onRefresh();
      toast({ variant: "success", title: "ایستگاه جدید اضافه شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleMilestoneStatus(
    milestone: MilestoneWithProgressRecord,
  ) {
    const nextStatus =
      milestone.status === "completed" ? "active" : "completed";
    setBusyKey(`milestone-toggle:${milestone.id}`);
    try {
      await apiClient.milestones.update(milestone.id, {
        status: nextStatus,
        baseServerRevision: milestone.serverRevision,
      });
      await onRefresh();
      toast({
        variant: "success",
        title:
          nextStatus === "completed"
            ? "ایستگاه به عنوان تکمیل‌شده علامت خورد"
            : "ایستگاه به حالت در جریان برگشت",
      });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleMilestoneLifecycle(
    milestone: MilestoneWithProgressRecord,
    action: "archive" | "unarchive" | "delete" | "restore",
  ) {
    setBusyKey(`milestone:${milestone.id}`);
    try {
      if (action === "archive") {
        await apiClient.milestones.archive(milestone.id, {
          baseServerRevision: milestone.serverRevision,
        });
        toast({ variant: "info", title: "ایستگاه آرشیو شد" });
      } else if (action === "unarchive") {
        await apiClient.milestones.unarchive(milestone.id, {
          baseServerRevision: milestone.serverRevision,
        });
        toast({ variant: "success", title: "ایستگاه از آرشیو خارج شد" });
      } else if (action === "delete") {
        await apiClient.milestones.delete(milestone.id, {
          baseServerRevision: milestone.serverRevision,
        });
        toast({
          variant: "info",
          title: "ایستگاه حذف نرم شد",
          description: "فعالیت‌های متصل حفظ شدند.",
        });
      } else {
        await apiClient.milestones.restore(milestone.id, {
          baseServerRevision: milestone.serverRevision,
        });
        toast({ variant: "success", title: "ایستگاه بازیابی شد" });
      }
      await onRefresh();
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <Card
      variant="interactive"
      className={cn(
        "rounded-[20px]",
        isGoalSelected &&
          "border-[var(--accent-sprout)] ring-2 ring-[var(--accent-sprout)]/20",
        isGoalDeleted && "opacity-80",
      )}
    >
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 text-start">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onInspect({ kind: "goal", id: goal.id })}
                className="cursor-pointer text-start text-[17px] font-semibold leading-snug text-[var(--text-primary)] hover:text-[var(--brand-hover)] focus-visible:outline-none focus-visible:underline"
              >
                {goal.title}
              </button>
              {!isGoalDeleted && <Link className="rounded-lg px-2 py-1 text-xs text-[var(--brand-primary)] underline" href={"/knowledge?goalId=" + goal.id}>نمای سرزمین</Link>}
              <Badge variant={GOAL_STATUS_BADGE_VARIANT[goal.status]}>
                {GOAL_STATUS_LABELS[goal.status]}
              </Badge>
              <Badge variant="outline">
                {PROGRESS_MODE_LABELS[goal.progressMode]}
              </Badge>
              {isGoalDeleted ? (
                <Badge variant="clay">حذف‌شده</Badge>
              ) : isGoalArchived ? (
                <Badge variant="sand">آرشیو</Badge>
              ) : null}
            </div>

            {goal.why ? (
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {goal.why}
              </p>
            ) : null}

            {/* LifeAreas & Visions Pills */}
            {linkedLifeAreas.length > 0 || linkedVisions.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {linkedLifeAreas.map((area, idx) => (
                  <Badge key={area.id} variant={getLifeAreaPillVariant(idx)}>
                    {area.name}
                  </Badge>
                ))}
                {linkedVisions.map((vision) => (
                  <Badge
                    key={vision.id}
                    variant="lavender"
                    className="gap-1"
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>{vision.title}</span>
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isGoalDeleted ? (
              <Button
                variant="moss"
                size="sm"
                disabled={busyKey === `goal:${goal.id}`}
                onClick={() => handleGoalLifecycle("restore")}
                className="gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>بازیابی</span>
              </Button>
            ) : (
              <>
                {isGoalArchived ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyKey === `goal:${goal.id}`}
                    onClick={() => handleGoalLifecycle("unarchive")}
                    className="gap-1.5"
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>خروج از آرشیو</span>
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onInspect({ kind: "goal", id: goal.id })}
                  className="gap-1.5"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>جزئیات و اتصالات</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Live Deduplicated Progress Bar */}
        <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[var(--text-secondary)]">
              <span className="font-medium text-[var(--text-primary)]">
                پیشرفت هدف
              </span>
              {goal.progress.mode !== "manual" ? (
                <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                  ({formatNumberFa(goal.progress.completedCount)} از{" "}
                  {formatNumberFa(goal.progress.totalCount)} اقدام)
                </span>
              ) : null}
            </div>
            <span className="tabular-nums text-sm font-bold text-[var(--brand-primary)]">
              {formatPercentFa(goal.progress.progress)}
            </span>
          </div>
          <Progress
            value={goal.progress.progress}
            indicatorClassName={getProgressIndicatorClass(goal.progress.progress)}
          />
          {createdJalali ? (
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>ایجادشده در {createdJalali}</span>
              {goal.progress.mode === "automatic" ? (
                <span>محاسبه خودکار بدون تکرار فعالیت‌های مشترک</span>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Roadmaps & Milestones Toggle Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((prev) => !prev)}
            className="gap-1.5 px-2.5 text-[var(--text-primary)]"
          >
            <Layers className="h-4 w-4 text-[var(--accent-sprout)]" aria-hidden="true" />
            <span>نقشه‌های راه و ایستگاه‌ها</span>
            <Badge variant="moss" className="tabular-nums">
              {formatNumberFa(activeRoadmaps.length)} نقشه راه ·{" "}
              {formatNumberFa(activeMilestonesCount)} ایستگاه
            </Badge>
            {expanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>

          {!isGoalDeleted ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setExpanded(true);
                setShowAddRoadmap((prev) => !prev);
              }}
              className="gap-1"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>نقشه راه جدید</span>
            </Button>
          ) : null}
        </div>

        {/* Expandable Parallel Roadmaps & Milestones Panel */}
        {expanded ? (
          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
            {hiddenRoadmaps.length > 0 ? (
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>
                  {formatNumberFa(hiddenRoadmaps.length)} نقشه راه آرشیو یا حذف‌شده
                  وجود دارد.
                </span>
                <button
                  type="button"
                  onClick={() => setShowArchivedChildren((prev) => !prev)}
                  className="cursor-pointer font-medium text-[var(--accent-sprout)] hover:underline"
                >
                  {showArchivedChildren ? "پنهان کردن" : "نمایش همه"}
                </button>
              </div>
            ) : null}

            {/* Inline Add Roadmap Form */}
            {showAddRoadmap && !isGoalDeleted ? (
              <form
                onSubmit={handleCreateRoadmap}
                className="space-y-2.5 rounded-[16px] border border-dashed border-[var(--accent-sprout)]/50 bg-[var(--tint-moss)]/25 p-3"
              >
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={newRoadmapTitle}
                    onChange={(e) => setNewRoadmapTitle(e.target.value)}
                    dir={inputDir(newRoadmapTitle)}
                    placeholder="عنوان نقشه راه موازی (مثلاً: مسیر گفتار و مکالمه)..."
                    className="flex-1"
                  />
                  <Select
                    value={newRoadmapMode}
                    onValueChange={(val) =>
                      setNewRoadmapMode(val as ProgressModeDto)
                    }
                  >
                    <SelectTrigger className="sm:w-44">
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
                  <Input
                    type="number"
                    min={0.1}
                    max={1000}
                    step="any"
                    value={newRoadmapWeight}
                    onChange={(e) => setNewRoadmapWeight(e.target.value)}
                    dir="ltr"
                    placeholder="وزن (اختیاری)"
                    className="tabular-nums sm:w-28"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowAddRoadmap(false)}
                  >
                    انصراف
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={
                      busyKey === `create-roadmap:${goal.id}` ||
                      newRoadmapTitle.trim().length === 0
                    }
                  >
                    ایجاد نقشه راه
                  </Button>
                </div>
              </form>
            ) : null}

            {visibleRoadmaps.length === 0 ? (
              <div className="rounded-[16px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-4 text-center text-xs text-[var(--text-secondary)]">
                هنوز نقشه راهی برای این هدف ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleRoadmaps.map((roadmap) => {
                  const allMilestones = milestonesByRoadmapId[roadmap.id] ?? [];
                  const visibleMilestones = showArchivedChildren
                    ? allMilestones
                    : allMilestones.filter(
                        (m) => m.deletedAt === null && m.archivedAt === null,
                      );
                  const isRoadmapSelected =
                    selectedInspector?.kind === "roadmap" &&
                    selectedInspector.id === roadmap.id;
                  const isRoadmapDeleted = roadmap.deletedAt !== null;
                  const isRoadmapArchived = roadmap.archivedAt !== null;

                  return (
                    <div
                      key={roadmap.id}
                      className={cn(
                        "rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5",
                        isRoadmapSelected &&
                          "border-[var(--accent-sprout)] ring-1 ring-[var(--accent-sprout)]/35",
                        isRoadmapDeleted && "opacity-75",
                      )}
                    >
                      {/* Roadmap Header */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 text-start">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <MapPin
                              className="h-3.5 w-3.5 shrink-0 text-[var(--accent-sprout)]"
                              aria-hidden="true"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({ kind: "roadmap", id: roadmap.id })
                              }
                              className="cursor-pointer text-start text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--brand-hover)] hover:underline"
                            >
                              {roadmap.title}
                            </button>
                            <Badge variant={GOAL_STATUS_BADGE_VARIANT[roadmap.status]}>
                              {GOAL_STATUS_LABELS[roadmap.status]}
                            </Badge>
                            <Badge variant="outline">
                              {PROGRESS_MODE_LABELS[roadmap.progressMode]}
                            </Badge>
                            {roadmap.weight !== null ? (
                              <Badge variant="sun" className="tabular-nums">
                                وزن {formatNumberFa(roadmap.weight)}
                              </Badge>
                            ) : null}
                            {isRoadmapDeleted ? (
                              <Badge variant="clay">حذف‌شده</Badge>
                            ) : isRoadmapArchived ? (
                              <Badge variant="sand">آرشیو</Badge>
                            ) : null}
                          </div>

                          <div className="mt-2 flex items-center gap-2.5">
                            <Progress
                              value={roadmap.progress.progress}
                              className="h-1.5 flex-1"
                              indicatorClassName={getProgressIndicatorClass(
                                roadmap.progress.progress,
                              )}
                            />
                            <span className="tabular-nums text-xs font-semibold text-[var(--text-primary)]">
                              {formatPercentFa(roadmap.progress.progress)}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {isRoadmapDeleted ? (
                            <Button
                              variant="moss"
                              size="sm"
                              disabled={busyKey === `roadmap:${roadmap.id}`}
                              onClick={() =>
                                handleRoadmapLifecycle(roadmap, "restore")
                              }
                              className="gap-1"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>بازیابی</span>
                            </Button>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setAddingMilestoneForRoadmapId(
                                    addingMilestoneForRoadmapId === roadmap.id
                                      ? null
                                      : roadmap.id,
                                  )
                                }
                                className="gap-1 px-2 text-xs"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>ایستگاه</span>
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title="ویرایش نقشه راه"
                                aria-label="ویرایش نقشه راه"
                                onClick={() =>
                                  onInspect({ kind: "roadmap", id: roadmap.id })
                                }
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title={
                                  isRoadmapArchived
                                    ? "خروج از آرشیو"
                                    : "آرشیو نقشه راه"
                                }
                                aria-label={
                                  isRoadmapArchived
                                    ? "خروج از آرشیو"
                                    : "آرشیو نقشه راه"
                                }
                                disabled={busyKey === `roadmap:${roadmap.id}`}
                                onClick={() =>
                                  handleRoadmapLifecycle(
                                    roadmap,
                                    isRoadmapArchived ? "unarchive" : "archive",
                                  )
                                }
                              >
                                {isRoadmapArchived ? (
                                  <ArchiveRestore
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Archive
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title="حذف نرم نقشه راه"
                                aria-label="حذف نرم نقشه راه"
                                disabled={busyKey === `roadmap:${roadmap.id}`}
                                onClick={() =>
                                  handleRoadmapLifecycle(roadmap, "delete")
                                }
                                className="text-[var(--pill-clay-text)] hover:bg-[var(--pill-clay-bg)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Add Milestone Form */}
                      {addingMilestoneForRoadmapId === roadmap.id &&
                      !isRoadmapDeleted ? (
                        <form
                          onSubmit={(e) => handleCreateMilestone(e, roadmap.id)}
                          className="mt-3 space-y-2 rounded-xl border border-dashed border-[var(--accent-sprout)]/50 bg-[var(--bg-surface)] p-2.5"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <Input
                              value={newMilestoneTitle}
                              onChange={(e) =>
                                setNewMilestoneTitle(e.target.value)
                              }
                              dir={inputDir(newMilestoneTitle)}
                              placeholder="عنوان ایستگاه (Milestone)..."
                              className="h-9 flex-1 text-xs"
                            />
                            <Select
                              value={newMilestoneMode}
                              onValueChange={(val) =>
                                setNewMilestoneMode(
                                  val as MilestoneCompletionModeDto,
                                )
                              }
                            >
                              <SelectTrigger className="h-9 text-xs sm:w-32">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="automatic">
                                  {MILESTONE_COMPLETION_MODE_LABELS.automatic}
                                </SelectItem>
                                <SelectItem value="manual">
                                  {MILESTONE_COMPLETION_MODE_LABELS.manual}
                                </SelectItem>
                                <SelectItem value="hybrid">
                                  {MILESTONE_COMPLETION_MODE_LABELS.hybrid}
                                </SelectItem>
                              </SelectContent>
                            </Select>
                            <Input
                              type="number"
                              min={0.1}
                              max={1000}
                              step="any"
                              value={newMilestoneWeight}
                              onChange={(e) =>
                                setNewMilestoneWeight(e.target.value)
                              }
                              dir="ltr"
                              placeholder="وزن"
                              className="tabular-nums h-9 text-xs sm:w-20"
                            />
                          </div>

                          {newMilestoneMode !== "automatic" ? (
                            <div className="flex flex-wrap items-center gap-2">
                              {newMilestoneMode === "hybrid" ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] text-[var(--text-secondary)]">
                                    وزن دستی (٪):
                                  </span>
                                  <Input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={newMilestoneManualWeight}
                                    onChange={(e) =>
                                      setNewMilestoneManualWeight(
                                        e.target.value,
                                      )
                                    }
                                    dir="ltr"
                                    className="tabular-nums h-8 w-20 text-xs"
                                  />
                                </div>
                              ) : null}
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] text-[var(--text-secondary)]">
                                  پیشرفت دستی (٪):
                                </span>
                                <Input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={newMilestoneManualProgress}
                                  onChange={(e) =>
                                    setNewMilestoneManualProgress(
                                      e.target.value,
                                    )
                                  }
                                  dir="ltr"
                                  className="tabular-nums h-8 w-20 text-xs"
                                />
                              </div>
                            </div>
                          ) : null}

                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setAddingMilestoneForRoadmapId(null)
                              }
                            >
                              انصراف
                            </Button>
                            <Button
                              type="submit"
                              size="sm"
                              disabled={
                                busyKey === `create-milestone:${roadmap.id}` ||
                                newMilestoneTitle.trim().length === 0
                              }
                            >
                              افزودن ایستگاه
                            </Button>
                          </div>
                        </form>
                      ) : null}

                      {/* Milestones List */}
                      {visibleMilestones.length > 0 ? (
                        <div className="mt-3 space-y-2 border-s-2 border-[var(--border-subtle)] ps-3">
                          {visibleMilestones.map((milestone) => {
                            const isMilestoneSelected =
                              selectedInspector?.kind === "milestone" &&
                              selectedInspector.id === milestone.id;
                            const isMilestoneDeleted =
                              milestone.deletedAt !== null;
                            const isMilestoneArchived =
                              milestone.archivedAt !== null;
                            const isCompleted =
                              milestone.status === "completed";

                            return (
                              <div
                                key={milestone.id}
                                className={cn(
                                  "forest-transition flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2",
                                  isMilestoneSelected &&
                                    "border-[var(--accent-sprout)] ring-1 ring-[var(--accent-sprout)]/35",
                                  isMilestoneDeleted && "opacity-70",
                                )}
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <button
                                    type="button"
                                    disabled={
                                      isMilestoneDeleted ||
                                      busyKey ===
                                        `milestone-toggle:${milestone.id}`
                                    }
                                    onClick={() =>
                                      handleToggleMilestoneStatus(milestone)
                                    }
                                    aria-label={
                                      isCompleted
                                        ? "علامت به عنوان در جریان"
                                        : "تکمیل ایستگاه"
                                    }
                                    className="cursor-pointer text-[var(--accent-sprout)] disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {isCompleted ? (
                                      <CheckCircle2
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Circle
                                        className="h-4 w-4 text-[var(--text-muted)] hover:text-[var(--accent-sprout)]"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>

                                  <div className="min-w-0 flex-1 text-start">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <Flag
                                        className="h-3 w-3 shrink-0 text-[var(--accent-sun)]"
                                        aria-hidden="true"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onInspect({
                                            kind: "milestone",
                                            id: milestone.id,
                                          })
                                        }
                                        className={cn(
                                          "cursor-pointer truncate text-xs font-medium text-[var(--text-primary)] hover:underline",
                                          isCompleted &&
                                            "line-through opacity-75",
                                        )}
                                      >
                                        {milestone.title}
                                      </button>
                                      <Badge variant="outline" className="text-[10px]">
                                        {
                                          MILESTONE_COMPLETION_MODE_LABELS[
                                            milestone.completionMode
                                          ]
                                        }
                                      </Badge>
                                      {milestone.completionMode === "hybrid" &&
                                      milestone.manualWeight !== null ? (
                                        <Badge
                                          variant="sun"
                                          className="tabular-nums text-[10px]"
                                        >
                                          دستی {formatPercentFa(milestone.manualWeight)}
                                        </Badge>
                                      ) : null}
                                      {milestone.weight !== null ? (
                                        <Badge
                                          variant="moss"
                                          className="tabular-nums text-[10px]"
                                        >
                                          وزن {formatNumberFa(milestone.weight)}
                                        </Badge>
                                      ) : null}
                                      <Badge
                                        variant={
                                          isCompleted ? "forest" : "sage"
                                        }
                                        className="text-[10px]"
                                      >
                                        {MILESTONE_STATUS_LABELS[milestone.status]}
                                      </Badge>
                                      {isMilestoneDeleted ? (
                                        <Badge variant="clay" className="text-[10px]">
                                          حذف‌شده
                                        </Badge>
                                      ) : isMilestoneArchived ? (
                                        <Badge variant="sand" className="text-[10px]">
                                          آرشیو
                                        </Badge>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <Progress
                                      value={milestone.progress.progress}
                                      className="h-1.5 w-16"
                                      indicatorClassName={getProgressIndicatorClass(
                                        milestone.progress.progress,
                                      )}
                                    />
                                    <span className="tabular-nums w-9 text-end text-[11px] font-semibold text-[var(--text-primary)]">
                                      {formatPercentFa(
                                        milestone.progress.progress,
                                      )}
                                    </span>
                                  </div>

                                  {isMilestoneDeleted ? (
                                    <Button
                                      variant="moss"
                                      size="sm"
                                      disabled={
                                        busyKey === `milestone:${milestone.id}`
                                      }
                                      onClick={() =>
                                        handleMilestoneLifecycle(
                                          milestone,
                                          "restore",
                                        )
                                      }
                                      className="h-7 gap-1 px-2 text-[11px]"
                                    >
                                      <RotateCcw
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                      <span>بازیابی</span>
                                    </Button>
                                  ) : (
                                    <div className="flex items-center gap-0.5">
                                      <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        title="جزئیات ایستگاه"
                                        aria-label="جزئیات ایستگاه"
                                        onClick={() =>
                                          onInspect({
                                            kind: "milestone",
                                            id: milestone.id,
                                          })
                                        }
                                        className="h-7 w-7"
                                      >
                                        <Pencil
                                          className="h-3 w-3"
                                          aria-hidden="true"
                                        />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        title={
                                          isMilestoneArchived
                                            ? "خروج از آرشیو"
                                            : "آرشیو ایستگاه"
                                        }
                                        aria-label={
                                          isMilestoneArchived
                                            ? "خروج از آرشیو"
                                            : "آرشیو ایستگاه"
                                        }
                                        disabled={
                                          busyKey ===
                                          `milestone:${milestone.id}`
                                        }
                                        onClick={() =>
                                          handleMilestoneLifecycle(
                                            milestone,
                                            isMilestoneArchived
                                              ? "unarchive"
                                              : "archive",
                                          )
                                        }
                                        className="h-7 w-7"
                                      >
                                        {isMilestoneArchived ? (
                                          <ArchiveRestore
                                            className="h-3 w-3"
                                            aria-hidden="true"
                                          />
                                        ) : (
                                          <Archive
                                            className="h-3 w-3"
                                            aria-hidden="true"
                                          />
                                        )}
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        title="حذف نرم ایستگاه"
                                        aria-label="حذف نرم ایستگاه"
                                        disabled={
                                          busyKey ===
                                          `milestone:${milestone.id}`
                                        }
                                        onClick={() =>
                                          handleMilestoneLifecycle(
                                            milestone,
                                            "delete",
                                          )
                                        }
                                        className="h-7 w-7 text-[var(--pill-clay-text)] hover:bg-[var(--pill-clay-bg)]"
                                      >
                                        <Trash2
                                          className="h-3 w-3"
                                          aria-hidden="true"
                                        />
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
