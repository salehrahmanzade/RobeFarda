"use client";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  FolderKanban,
  Link2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Unlink,
} from "lucide-react";
import { apiClient } from "@/components/lib/api-client";
import type {
  ActivityRecord,
  GoalWithProgressRecord,
  HabitOverviewRecord,
  LifeAreaRecord,
  MilestoneWithProgressRecord,
  ProjectWithProgressRecord,
  RelationLinkRecord,
  RoadmapWithProgressRecord,
  VisionRecord,
} from "@/components/lib/api-client";
import type {
  GoalStatusDto,
  MilestoneCompletionModeDto,
  MilestoneStatusDto,
  ProgressModeDto,
} from "@/shared/contracts";
import {
  Badge,
  Button,
  Checkbox,
  Input,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Textarea,
  useToast,
} from "@/components/ui";
import { inputDir } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import { resolveHabitTodayMutationTarget } from "@/components/features/today/today-helpers";
import {
  formatNumberFa,
  formatPercentFa,
  getGoalsApiErrorMessage,
  getProgressIndicatorClass,
  GOAL_STATUS_LABELS,
  type GoalEntityRelations,
  MILESTONE_COMPLETION_MODE_LABELS,
  MILESTONE_STATUS_LABELS,
  type MilestoneEntityRelations,
  PROGRESS_MODE_LABELS,
} from "./goals-types";

const NONE_SENTINEL = "__none__";

async function toggleLinkedActivityCompletion(
  activity: ActivityRecord,
  habitOverview: HabitOverviewRecord | undefined,
): Promise<"habit_recorded" | "habit_cleared" | "activity_updated"> {
  if (activity.type === "habit") {
    const target = resolveHabitTodayMutationTarget(activity, habitOverview);
    if (
      target.existingTodayCheckin !== null &&
      target.liveTodayStatus === "completed"
    ) {
      await apiClient.activities.checkins.delete(
        activity.id,
        target.existingTodayCheckin.id,
        { baseServerRevision: target.existingTodayCheckin.serverRevision, expectedTodayDate: target.liveTodayIso },
      );
      return "habit_cleared";
    }
    await apiClient.activities.checkins.record(activity.id, {
      expectedTodayDate: target.liveTodayIso,
      isCompleted: true,
      clientRecordedAt: new Date().toISOString(),
      ...(target.existingTodayCheckin !== null
        ? { expectedCheckinId: target.existingTodayCheckin.id, baseServerRevision: target.existingTodayCheckin.serverRevision }
        : {}),
    });
    return "habit_recorded";
  }

  const nextState =
    activity.completionState === "completed" ? "open" : "completed";
  await apiClient.activities.update(activity.id, {
    completionState: nextState,
    baseServerRevision: activity.serverRevision,
  });
  return "activity_updated";
}

interface GoalInspectorPanelProps {
  readonly goal: GoalWithProgressRecord;
  readonly relations: GoalEntityRelations;
  readonly lifeAreas: readonly LifeAreaRecord[];
  readonly visions: readonly VisionRecord[];
  readonly projects: readonly ProjectWithProgressRecord[];
  readonly activities: readonly ActivityRecord[];
  readonly habitOverviewById?: Readonly<Record<string, HabitOverviewRecord>>;
  readonly onRefresh: (focusGoalId?: string) => Promise<void>;
}

export function GoalInspectorPanel({
  goal,
  relations,
  lifeAreas,
  visions,
  projects,
  activities,
  habitOverviewById,
  onRefresh,
}: GoalInspectorPanelProps) {
  const { toast } = useToast();
  const [title, setTitle] = React.useState(goal.title);
  const [why, setWhy] = React.useState(goal.why ?? "");
  const [description, setDescription] = React.useState(goal.description ?? "");
  const [status, setStatus] = React.useState<GoalStatusDto>(goal.status);
  const [progressMode, setProgressMode] = React.useState<ProgressModeDto>(
    goal.progressMode,
  );
  const [manualProgress, setManualProgress] = React.useState(
    goal.manualProgress !== null ? String(goal.manualProgress) : "0",
  );

  const [selectedProjectId, setSelectedProjectId] =
    React.useState<string>(NONE_SENTINEL);
  const [projectWeight, setProjectWeight] = React.useState("");
  const [selectedActivityId, setSelectedActivityId] =
    React.useState<string>(NONE_SENTINEL);
  const [activityWeight, setActivityWeight] = React.useState("");
  const [newActivityTitle, setNewActivityTitle] = React.useState("");
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const isDeleted = goal.deletedAt !== null;
  const isArchived = goal.archivedAt !== null;

  const activeLifeAreas = lifeAreas.filter((la) => !la.deletedAt && !la.archivedAt);
  const activeVisions = visions.filter((v) => !v.deletedAt && !v.archivedAt);
  const activeProjects = projects.filter((p) => !p.deletedAt && !p.archivedAt);
  const activeActivities = activities.filter(
    (a) => !a.deletedAt && !a.archivedAt,
  );

  const projectsById = React.useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );
  const activitiesById = React.useMemo(
    () => new Map(activities.map((a) => [a.id, a])),
    [activities],
  );

  const linkedProjectIds = new Set(
    relations.projectLinks.map((link) => link.sourceId),
  );
  const linkedActivityIds = new Set(
    relations.activityLinks.map((link) => link.sourceId),
  );

  const availableProjects = activeProjects.filter(
    (p) => !linkedProjectIds.has(p.id),
  );
  const availableActivities = activeActivities.filter(
    (a) => !linkedActivityIds.has(a.id),
  );

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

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

    setBusyKey("save");
    try {
      await apiClient.goals.update(goal.id, {
        title: trimmed,
        why: why.trim() ? why.trim() : null,
        description: description.trim() ? description.trim() : null,
        status,
        progressMode,
        manualProgress: progressMode === "manual" ? parsedManual : null,
        baseServerRevision: goal.serverRevision,
      });
      await onRefresh(goal.id);
      toast({ variant: "success", title: "تغییرات هدف ذخیره شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(goal.id);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleLifeArea(lifeAreaId: string) {
    const isLinked = relations.lifeAreaIds.includes(lifeAreaId);
    setBusyKey(`la:${lifeAreaId}`);
    try {
      if (isLinked) {
        await apiClient.relations.unlink({
          relationKind: "goal_life_areas",
          sourceId: goal.id,
          targetId: lifeAreaId,
        });
      } else {
        await apiClient.relations.link({
          relationKind: "goal_life_areas",
          sourceId: goal.id,
          targetId: lifeAreaId,
        });
      }
      await onRefresh(goal.id);
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleVision(visionId: string) {
    const isLinked = relations.visionIds.includes(visionId);
    setBusyKey(`vision:${visionId}`);
    try {
      if (isLinked) {
        await apiClient.relations.unlink({
          relationKind: "goal_visions",
          sourceId: goal.id,
          targetId: visionId,
        });
      } else {
        await apiClient.relations.link({
          relationKind: "goal_visions",
          sourceId: goal.id,
          targetId: visionId,
        });
      }
      await onRefresh(goal.id);
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLinkProject() {
    if (selectedProjectId === NONE_SENTINEL) return;
    const trimmedWeight = projectWeight.trim();
    const parsedWeight = trimmedWeight ? Number(trimmedWeight) : null;
    if (
      parsedWeight !== null &&
      (!Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 1000)
    ) {
      toast({
        variant: "error",
        title: "وزن نامعتبر است",
        description: "وزن باید عددی مثبت باشد.",
      });
      return;
    }

    setBusyKey("link-project");
    try {
      await apiClient.relations.link({
        relationKind: "project_goals",
        sourceId: selectedProjectId,
        targetId: goal.id,
        weight: parsedWeight,
      });
      setSelectedProjectId(NONE_SENTINEL);
      setProjectWeight("");
      await onRefresh(goal.id);
      toast({ variant: "success", title: "پروژه به هدف متصل شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnlinkProject(projectId: string) {
    setBusyKey(`unlink-project:${projectId}`);
    try {
      await apiClient.relations.unlink({
        relationKind: "project_goals",
        sourceId: projectId,
        targetId: goal.id,
      });
      await onRefresh(goal.id);
      toast({ variant: "info", title: "اتصال پروژه قطع شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLinkExistingActivity() {
    if (selectedActivityId === NONE_SENTINEL) return;
    const trimmedWeight = activityWeight.trim();
    const parsedWeight = trimmedWeight ? Number(trimmedWeight) : null;
    if (
      parsedWeight !== null &&
      (!Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 1000)
    ) {
      toast({
        variant: "error",
        title: "وزن نامعتبر است",
        description: "وزن باید عددی مثبت باشد.",
      });
      return;
    }

    setBusyKey("link-activity");
    try {
      await apiClient.relations.link({
        relationKind: "activity_goals",
        sourceId: selectedActivityId,
        targetId: goal.id,
        weight: parsedWeight,
      });
      setSelectedActivityId(NONE_SENTINEL);
      setActivityWeight("");
      await onRefresh(goal.id);
      toast({ variant: "success", title: "فعالیت به هدف متصل شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateAndLinkActivity(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = newActivityTitle.trim();
    if (!trimmed) return;

    setBusyKey("create-activity");
    try {
      const created = await apiClient.activities.create({
        title: trimmed,
        type: "todo",
      });
      await apiClient.relations.link({
        relationKind: "activity_goals",
        sourceId: created.id,
        targetId: goal.id,
      });
      setNewActivityTitle("");
      await onRefresh(goal.id);
      toast({ variant: "success", title: "فعالیت جدید ایجاد و متصل شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleActivityCompletion(activity: ActivityRecord) {
    setBusyKey(`toggle-act:${activity.id}`);
    try {
      const outcome = await toggleLinkedActivityCompletion(
        activity,
        habitOverviewById?.[activity.id],
      );
      await onRefresh(goal.id);
      if (outcome === "habit_recorded") {
        toast({ variant: "success", title: "چک‌این امروز عادت ثبت شد" });
      } else if (outcome === "habit_cleared") {
        toast({ variant: "info", title: "ثبت امروز عادت پاک شد" });
      }
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(goal.id);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnlinkActivity(activityId: string) {
    setBusyKey(`unlink-act:${activityId}`);
    try {
      await apiClient.relations.unlink({
        relationKind: "activity_goals",
        sourceId: activityId,
        targetId: goal.id,
      });
      await onRefresh(goal.id);
      toast({ variant: "info", title: "اتصال فعالیت قطع شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLifecycle(
    action: "archive" | "unarchive" | "delete" | "restore",
  ) {
    setBusyKey(`lifecycle:${action}`);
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
          description: "فعالیت‌های متصل دست‌نخورده باقی ماندند.",
        });
      } else {
        await apiClient.goals.restore(goal.id, {
          baseServerRevision: goal.serverRevision,
        });
        toast({ variant: "success", title: "هدف بازیابی شد" });
      }
      await onRefresh(goal.id);
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(goal.id);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Live Progress Card */}
      <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 p-3.5">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--text-primary)]">
            پیشرفت لحظه‌ای ({PROGRESS_MODE_LABELS[goal.progressMode]})
          </span>
          <span className="tabular-nums text-sm font-bold text-[var(--brand-primary)]">
            {formatPercentFa(goal.progress.progress)}
          </span>
        </div>
        <Progress
          value={goal.progress.progress}
          indicatorClassName={getProgressIndicatorClass(goal.progress.progress)}
        />
        {goal.progress.mode !== "manual" ? (
          <p className="mt-1.5 tabular-nums text-[11px] text-[var(--text-secondary)]">
            {formatNumberFa(goal.progress.completedCount)} از{" "}
            {formatNumberFa(goal.progress.totalCount)} مورد تکمیل‌شده (بدون تکرار)
          </p>
        ) : null}
      </div>

      {/* Properties Form */}
      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            عنوان هدف
          </label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            dir={inputDir(title)}
            disabled={isDeleted}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            چرایی و انگیزه (Why)
          </label>
          <Textarea
            value={why}
            onChange={(e) => setWhy(e.target.value)}
            dir={inputDir(why)}
            placeholder="چرا به این هدف اهمیت می‌دهید؟"
            className="min-h-[68px]"
            disabled={isDeleted}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            توضیحات تکمیلی
          </label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            dir={inputDir(description)}
            placeholder="جزئیات، معیارهای موفقیت..."
            className="min-h-[68px]"
            disabled={isDeleted}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              وضعیت
            </label>
            <Select
              value={status}
              onValueChange={(val) => setStatus(val as GoalStatusDto)}
              disabled={isDeleted}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">{GOAL_STATUS_LABELS.active}</SelectItem>
                <SelectItem value="on_hold">{GOAL_STATUS_LABELS.on_hold}</SelectItem>
                <SelectItem value="completed">
                  {GOAL_STATUS_LABELS.completed}
                </SelectItem>
                <SelectItem value="cancelled">
                  {GOAL_STATUS_LABELS.cancelled}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              حالت پیشرفت
            </label>
            <Select
              value={progressMode}
              onValueChange={(val) => setProgressMode(val as ProgressModeDto)}
              disabled={isDeleted}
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
              disabled={isDeleted}
            />
          </div>
        ) : null}

        {!isDeleted ? (
          <Button
            type="submit"
            disabled={busyKey === "save" || title.trim().length === 0}
            className="w-full gap-1.5"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{busyKey === "save" ? "در حال ذخیره..." : "ذخیره تغییرات"}</span>
          </Button>
        ) : null}
      </form>

      <Separator />

      {/* LifeAreas & Visions Relations */}
      {!isDeleted ? (
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
              حوزه‌های زندگی متصل
            </p>
            {activeLifeAreas.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                حوزه زندگی فعالی یافت نشد.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {activeLifeAreas.map((area) => {
                  const linked = relations.lifeAreaIds.includes(area.id);
                  return (
                    <button
                      key={area.id}
                      type="button"
                      disabled={busyKey === `la:${area.id}`}
                      onClick={() => handleToggleLifeArea(area.id)}
                      className={cn(
                        "forest-transition cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium",
                        linked
                          ? "border-[var(--accent-sprout)] bg-[var(--tint-moss)] text-[#102A1E] dark:text-[#ECF5F0]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      {linked ? "✓ " : "+ "}
                      {area.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
              چشم‌اندازهای متصل
            </p>
            {activeVisions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                چشم‌انداز فعالی ثبت نشده است.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {activeVisions.map((vision) => {
                  const linked = relations.visionIds.includes(vision.id);
                  return (
                    <button
                      key={vision.id}
                      type="button"
                      disabled={busyKey === `vision:${vision.id}`}
                      onClick={() => handleToggleVision(vision.id)}
                      className={cn(
                        "forest-transition inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium",
                        linked
                          ? "border-[var(--pill-lavender-bar)] bg-[var(--pill-lavender-bg)] text-[var(--pill-lavender-text)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      <span>{vision.title}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <Separator />

          {/* Linked Projects (project_goals) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <FolderKanban className="h-3.5 w-3.5 text-[var(--accent-sprout)]" aria-hidden="true" />
                <span>پروژه‌های متصل</span>
              </p>
              <Badge variant="outline" className="tabular-nums">
                {formatNumberFa(relations.projectLinks.length)}
              </Badge>
            </div>

            {relations.projectLinks.length > 0 ? (
              <div className="space-y-1.5">
                {relations.projectLinks.map((link: RelationLinkRecord) => {
                  const project = projectsById.get(link.sourceId);
                  return (
                    <div
                      key={`${link.sourceId}:${link.targetId}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1 text-start">
                        <p className="truncate font-medium text-[var(--text-primary)]">
                          {project?.title ?? "پروژه"}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                          {project ? (
                            <span className="tabular-nums">
                              پیشرفت: {formatPercentFa(project.progress.progress)}
                            </span>
                          ) : null}
                          {link.weight !== null ? (
                            <span className="tabular-nums text-[var(--accent-earth)]">
                              وزن: {formatNumberFa(link.weight)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="قطع اتصال پروژه"
                        aria-label="قطع اتصال پروژه"
                        disabled={busyKey === `unlink-project:${link.sourceId}`}
                        onClick={() => handleUnlinkProject(link.sourceId)}
                      >
                        <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : null}

            <div className="flex items-center gap-1.5">
              <Select
                value={selectedProjectId}
                onValueChange={setSelectedProjectId}
              >
                <SelectTrigger className="h-9 flex-1 text-xs">
                  <SelectValue placeholder="انتخاب پروژه..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_SENTINEL}>انتخاب پروژه...</SelectItem>
                  {availableProjects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {progressMode === "weighted_automatic" ? (
                <Input
                  type="number"
                  min={0.1}
                  max={1000}
                  step="any"
                  value={projectWeight}
                  onChange={(e) => setProjectWeight(e.target.value)}
                  dir="ltr"
                  placeholder="وزن"
                  className="tabular-nums h-9 w-16 text-xs"
                />
              ) : null}
              <Button
                variant="outline"
                size="sm"
                disabled={
                  selectedProjectId === NONE_SENTINEL ||
                  busyKey === "link-project"
                }
                onClick={handleLinkProject}
                className="gap-1"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>اتصال</span>
              </Button>
            </div>
          </div>

          <Separator />

          {/* Linked Activities (activity_goals) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                فعالیت‌های مستقیم هدف
              </p>
              <Badge variant="outline" className="tabular-nums">
                {formatNumberFa(relations.activityLinks.length)}
              </Badge>
            </div>

            {relations.activityLinks.length > 0 ? (
              <div className="space-y-1.5">
                {relations.activityLinks.map((link: RelationLinkRecord) => {
                  const activity = activitiesById.get(link.sourceId);
                  if (!activity) return null;
                  const isHabit = activity.type === "habit";
                  const habitOverview = isHabit
                    ? habitOverviewById?.[activity.id]
                    : undefined;
                  const habitTarget = isHabit
                    ? resolveHabitTodayMutationTarget(activity, habitOverview)
                    : null;
                  const isDone = isHabit
                    ? habitTarget?.liveTodayStatus === "completed"
                    : activity.completionState === "completed";
                  return (
                    <div
                      key={`${link.sourceId}:${link.targetId}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <Checkbox
                          shape="circle"
                          checked={isDone}
                          disabled={busyKey === `toggle-act:${activity.id}`}
                          onCheckedChange={() =>
                            handleToggleActivityCompletion(activity)
                          }
                          aria-label={
                            isHabit
                              ? `ثبت امروز عادت ${activity.title}`
                              : `تغییر وضعیت ${activity.title}`
                          }
                        />
                        <span
                          className={cn(
                            "truncate text-[var(--text-primary)]",
                            !isHabit && isDone && "line-through opacity-65",
                          )}
                        >
                          {activity.title}
                        </span>
                        {isHabit ? (
                          <Badge variant="lavender" className="text-[10px]">
                            عادت
                            {habitOverview
                              ? ` · ${formatPercentFa(habitOverview.periodProgress)}`
                              : ""}
                          </Badge>
                        ) : null}
                        {link.weight !== null ? (
                          <Badge variant="sun" className="tabular-nums text-[10px]">
                            وزن {formatNumberFa(link.weight)}
                          </Badge>
                        ) : null}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="قطع اتصال فعالیت"
                        aria-label="قطع اتصال فعالیت"
                        disabled={busyKey === `unlink-act:${activity.id}`}
                        onClick={() => handleUnlinkActivity(activity.id)}
                      >
                        <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : null}

            <div className="flex items-center gap-1.5">
              <Select
                value={selectedActivityId}
                onValueChange={setSelectedActivityId}
              >
                <SelectTrigger className="h-9 flex-1 text-xs">
                  <SelectValue placeholder="اتصال فعالیت موجود..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_SENTINEL}>
                    اتصال فعالیت موجود...
                  </SelectItem>
                  {availableActivities.map((activity) => (
                    <SelectItem key={activity.id} value={activity.id}>
                      {activity.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {progressMode === "weighted_automatic" ? (
                <Input
                  type="number"
                  min={0.1}
                  max={1000}
                  step="any"
                  value={activityWeight}
                  onChange={(e) => setActivityWeight(e.target.value)}
                  dir="ltr"
                  placeholder="وزن"
                  className="tabular-nums h-9 w-16 text-xs"
                />
              ) : null}
              <Button
                variant="outline"
                size="sm"
                disabled={
                  selectedActivityId === NONE_SENTINEL ||
                  busyKey === "link-activity"
                }
                onClick={handleLinkExistingActivity}
              >
                اتصال
              </Button>
            </div>

            <form
              onSubmit={handleCreateAndLinkActivity}
              className="flex items-center gap-1.5"
            >
              <Input
                value={newActivityTitle}
                onChange={(e) => setNewActivityTitle(e.target.value)}
                dir={inputDir(newActivityTitle)}
                placeholder="ساخت فعالیت جدید و اتصال به هدف..."
                className="h-9 flex-1 text-xs"
              />
              <Button
                type="submit"
                variant="moss"
                size="sm"
                disabled={
                  busyKey === "create-activity" ||
                  newActivityTitle.trim().length === 0
                }
                className="gap-1"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>افزودن</span>
              </Button>
            </form>
          </div>
        </div>
      ) : null}

      <Separator />

      {/* Lifecycle Actions */}
      <div className="space-y-2">
        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
          با حذف نرم یا آرشیو هدف، فعالیت‌ها و پروژه‌های متصل دست‌نخورده باقی می‌مانند.
        </p>
        <div className="flex flex-wrap gap-2">
          {isDeleted ? (
            <Button
              variant="moss"
              size="sm"
              className="flex-1 gap-1.5"
              disabled={busyKey === "lifecycle:restore"}
              onClick={() => handleLifecycle("restore")}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>بازیابی هدف</span>
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                className="flex-1 gap-1.5"
                disabled={
                  busyKey === "lifecycle:archive" ||
                  busyKey === "lifecycle:unarchive"
                }
                onClick={() =>
                  handleLifecycle(isArchived ? "unarchive" : "archive")
                }
              >
                {isArchived ? (
                  <>
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>خروج از آرشیو</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>آرشیو</span>
                  </>
                )}
              </Button>
              <Button
                variant="danger"
                size="sm"
                className="flex-1 gap-1.5"
                disabled={busyKey === "lifecycle:delete"}
                onClick={() => handleLifecycle("delete")}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>حذف نرم</span>
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface RoadmapInspectorPanelProps {
  readonly roadmap: RoadmapWithProgressRecord;
  readonly onRefresh: (focusGoalId?: string) => Promise<void>;
}

export function RoadmapInspectorPanel({
  roadmap,
  onRefresh,
}: RoadmapInspectorPanelProps) {
  const { toast } = useToast();
  const [title, setTitle] = React.useState(roadmap.title);
  const [description, setDescription] = React.useState(
    roadmap.description ?? "",
  );
  const [status, setStatus] = React.useState<GoalStatusDto>(roadmap.status);
  const [progressMode, setProgressMode] = React.useState<ProgressModeDto>(
    roadmap.progressMode,
  );
  const [manualProgress, setManualProgress] = React.useState(
    roadmap.manualProgress !== null ? String(roadmap.manualProgress) : "0",
  );
  const [weight, setWeight] = React.useState(
    roadmap.weight !== null ? String(roadmap.weight) : "",
  );
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const isDeleted = roadmap.deletedAt !== null;
  const isArchived = roadmap.archivedAt !== null;

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    const parsedWeight = weight.trim() ? Number(weight.trim()) : null;
    if (
      parsedWeight !== null &&
      (!Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 1000)
    ) {
      toast({
        variant: "error",
        title: "وزن نامعتبر است",
        description: "وزن نقشه راه باید عددی مثبت باشد.",
      });
      return;
    }

    const parsedManual =
      progressMode === "manual" ? Number(manualProgress) : null;
    if (
      parsedManual !== null &&
      (!Number.isFinite(parsedManual) || parsedManual < 0 || parsedManual > 100)
    ) {
      toast({
        variant: "error",
        title: "درصد پیشرفت دستی نامعتبر است",
        description: "باید بین ۰ تا ۱۰۰ باشد.",
      });
      return;
    }

    setBusyKey("save");
    try {
      await apiClient.roadmaps.update(roadmap.id, {
        title: trimmed,
        description: description.trim() ? description.trim() : null,
        status,
        progressMode,
        manualProgress: parsedManual,
        weight: parsedWeight,
        baseServerRevision: roadmap.serverRevision,
      });
      await onRefresh(roadmap.goalId);
      toast({ variant: "success", title: "نقشه راه به‌روزرسانی شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(roadmap.goalId);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLifecycle(
    action: "archive" | "unarchive" | "delete" | "restore",
  ) {
    setBusyKey(`lifecycle:${action}`);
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
      await onRefresh(roadmap.goalId);
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(roadmap.goalId);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 p-3.5">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--text-primary)]">
            پیشرفت نقشه راه
          </span>
          <span className="tabular-nums text-sm font-bold text-[var(--brand-primary)]">
            {formatPercentFa(roadmap.progress.progress)}
          </span>
        </div>
        <Progress
          value={roadmap.progress.progress}
          indicatorClassName={getProgressIndicatorClass(
            roadmap.progress.progress,
          )}
        />
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            عنوان نقشه راه
          </label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            dir={inputDir(title)}
            disabled={isDeleted}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            توضیحات
          </label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            dir={inputDir(description)}
            className="min-h-[72px]"
            disabled={isDeleted}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              وضعیت
            </label>
            <Select
              value={status}
              onValueChange={(val) => setStatus(val as GoalStatusDto)}
              disabled={isDeleted}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">{GOAL_STATUS_LABELS.active}</SelectItem>
                <SelectItem value="on_hold">{GOAL_STATUS_LABELS.on_hold}</SelectItem>
                <SelectItem value="completed">
                  {GOAL_STATUS_LABELS.completed}
                </SelectItem>
                <SelectItem value="cancelled">
                  {GOAL_STATUS_LABELS.cancelled}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              وزن در هدف (اختیاری)
            </label>
            <Input
              type="number"
              min={0.1}
              max={1000}
              step="any"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              dir="ltr"
              placeholder="مثلاً 50"
              className="tabular-nums"
              disabled={isDeleted}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              حالت پیشرفت
            </label>
            <Select
              value={progressMode}
              onValueChange={(val) => setProgressMode(val as ProgressModeDto)}
              disabled={isDeleted}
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
                پیشرفت دستی (٪)
              </label>
              <Input
                type="number"
                min={0}
                max={100}
                value={manualProgress}
                onChange={(e) => setManualProgress(e.target.value)}
                dir="ltr"
                className="tabular-nums"
                disabled={isDeleted}
              />
            </div>
          ) : null}
        </div>

        {!isDeleted ? (
          <Button
            type="submit"
            disabled={busyKey === "save" || title.trim().length === 0}
            className="w-full gap-1.5"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{busyKey === "save" ? "در حال ذخیره..." : "ذخیره تغییرات"}</span>
          </Button>
        ) : null}
      </form>

      <Separator />

      <div className="space-y-2">
        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
          با حذف نرم نقشه راه، فعالیت‌های متصل حذف نمی‌شوند.
        </p>
        <div className="flex flex-wrap gap-2">
          {isDeleted ? (
            <Button
              variant="moss"
              size="sm"
              className="flex-1 gap-1.5"
              disabled={busyKey === "lifecycle:restore"}
              onClick={() => handleLifecycle("restore")}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>بازیابی نقشه راه</span>
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                className="flex-1 gap-1.5"
                disabled={
                  busyKey === "lifecycle:archive" ||
                  busyKey === "lifecycle:unarchive"
                }
                onClick={() =>
                  handleLifecycle(isArchived ? "unarchive" : "archive")
                }
              >
                {isArchived ? (
                  <>
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>خروج از آرشیو</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>آرشیو</span>
                  </>
                )}
              </Button>
              <Button
                variant="danger"
                size="sm"
                className="flex-1 gap-1.5"
                disabled={busyKey === "lifecycle:delete"}
                onClick={() => handleLifecycle("delete")}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>حذف نرم</span>
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface MilestoneInspectorPanelProps {
  readonly milestone: MilestoneWithProgressRecord;
  readonly goalId: string | undefined;
  readonly relations: MilestoneEntityRelations;
  readonly projects: readonly ProjectWithProgressRecord[];
  readonly activities: readonly ActivityRecord[];
  readonly habitOverviewById?: Readonly<Record<string, HabitOverviewRecord>>;
  readonly onRefresh: (focusGoalId?: string) => Promise<void>;
}

export function MilestoneInspectorPanel({
  milestone,
  goalId,
  relations,
  projects,
  activities,
  habitOverviewById,
  onRefresh,
}: MilestoneInspectorPanelProps) {
  const { toast } = useToast();
  const [title, setTitle] = React.useState(milestone.title);
  const [description, setDescription] = React.useState(
    milestone.description ?? "",
  );
  const [status, setStatus] = React.useState<MilestoneStatusDto>(
    milestone.status,
  );
  const [completionMode, setCompletionMode] =
    React.useState<MilestoneCompletionModeDto>(milestone.completionMode);
  const [manualWeight, setManualWeight] = React.useState(
    milestone.manualWeight !== null ? String(milestone.manualWeight) : "50",
  );
  const [manualProgress, setManualProgress] = React.useState(
    milestone.manualProgress !== null ? String(milestone.manualProgress) : "0",
  );
  const [weight, setWeight] = React.useState(
    milestone.weight !== null ? String(milestone.weight) : "",
  );

  const [selectedProjectId, setSelectedProjectId] =
    React.useState<string>(NONE_SENTINEL);
  const [selectedActivityId, setSelectedActivityId] =
    React.useState<string>(NONE_SENTINEL);
  const [newActivityTitle, setNewActivityTitle] = React.useState("");
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const isDeleted = milestone.deletedAt !== null;
  const isArchived = milestone.archivedAt !== null;

  const activeProjects = projects.filter((p) => !p.deletedAt && !p.archivedAt);
  const activeActivities = activities.filter(
    (a) => !a.deletedAt && !a.archivedAt,
  );

  const projectsById = React.useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );
  const activitiesById = React.useMemo(
    () => new Map(activities.map((a) => [a.id, a])),
    [activities],
  );

  const linkedProjectIds = new Set(
    relations.projectLinks.map((link) => link.sourceId),
  );
  const linkedActivityIds = new Set(
    relations.activityLinks.map((link) => link.sourceId),
  );

  const availableProjects = activeProjects.filter(
    (p) => !linkedProjectIds.has(p.id),
  );
  const availableActivities = activeActivities.filter(
    (a) => !linkedActivityIds.has(a.id),
  );

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    const parsedWeight = weight.trim() ? Number(weight.trim()) : null;
    if (
      parsedWeight !== null &&
      (!Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 1000)
    ) {
      toast({
        variant: "error",
        title: "وزن نامعتبر است",
        description: "وزن ایستگاه باید عددی مثبت باشد.",
      });
      return;
    }

    const parsedManualWeight =
      completionMode === "hybrid" ? Number(manualWeight) : null;
    if (
      completionMode === "hybrid" &&
      (parsedManualWeight === null ||
        !Number.isFinite(parsedManualWeight) ||
        parsedManualWeight < 0 ||
        parsedManualWeight > 100)
    ) {
      toast({
        variant: "error",
        title: "وزن بخش دستی نامعتبر است",
        description: "باید بین ۰ تا ۱۰۰ باشد.",
      });
      return;
    }

    const parsedManualProgress =
      completionMode === "manual" || completionMode === "hybrid"
        ? Number(manualProgress)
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
        description: "باید بین ۰ تا ۱۰۰ باشد.",
      });
      return;
    }

    setBusyKey("save");
    try {
      await apiClient.milestones.update(milestone.id, {
        title: trimmed,
        description: description.trim() ? description.trim() : null,
        status,
        completionMode,
        manualWeight: parsedManualWeight,
        manualProgress: parsedManualProgress,
        weight: parsedWeight,
        baseServerRevision: milestone.serverRevision,
      });
      await onRefresh(goalId);
      toast({ variant: "success", title: "ایستگاه به‌روزرسانی شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(goalId);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLinkProject() {
    if (selectedProjectId === NONE_SENTINEL) return;
    setBusyKey("link-project");
    try {
      await apiClient.relations.link({
        relationKind: "project_milestones",
        sourceId: selectedProjectId,
        targetId: milestone.id,
      });
      setSelectedProjectId(NONE_SENTINEL);
      await onRefresh(goalId);
      toast({ variant: "success", title: "پروژه به ایستگاه متصل شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnlinkProject(projectId: string) {
    setBusyKey(`unlink-project:${projectId}`);
    try {
      await apiClient.relations.unlink({
        relationKind: "project_milestones",
        sourceId: projectId,
        targetId: milestone.id,
      });
      await onRefresh(goalId);
      toast({ variant: "info", title: "اتصال پروژه قطع شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLinkExistingActivity() {
    if (selectedActivityId === NONE_SENTINEL) return;
    setBusyKey("link-activity");
    try {
      await apiClient.relations.link({
        relationKind: "activity_milestones",
        sourceId: selectedActivityId,
        targetId: milestone.id,
      });
      setSelectedActivityId(NONE_SENTINEL);
      await onRefresh(goalId);
      toast({ variant: "success", title: "فعالیت به ایستگاه متصل شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateAndLinkActivity(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = newActivityTitle.trim();
    if (!trimmed) return;

    setBusyKey("create-activity");
    try {
      const created = await apiClient.activities.create({
        title: trimmed,
        type: "todo",
      });
      await apiClient.relations.link({
        relationKind: "activity_milestones",
        sourceId: created.id,
        targetId: milestone.id,
      });
      setNewActivityTitle("");
      await onRefresh(goalId);
      toast({ variant: "success", title: "فعالیت جدید ایجاد و به ایستگاه متصل شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleActivityCompletion(activity: ActivityRecord) {
    setBusyKey(`toggle-act:${activity.id}`);
    try {
      const outcome = await toggleLinkedActivityCompletion(
        activity,
        habitOverviewById?.[activity.id],
      );
      await onRefresh(goalId);
      if (outcome === "habit_recorded") {
        toast({ variant: "success", title: "چک‌این امروز عادت ثبت شد" });
      } else if (outcome === "habit_cleared") {
        toast({ variant: "info", title: "ثبت امروز عادت پاک شد" });
      }
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(goalId);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnlinkActivity(activityId: string) {
    setBusyKey(`unlink-act:${activityId}`);
    try {
      await apiClient.relations.unlink({
        relationKind: "activity_milestones",
        sourceId: activityId,
        targetId: milestone.id,
      });
      await onRefresh(goalId);
      toast({ variant: "info", title: "اتصال فعالیت قطع شد" });
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLifecycle(
    action: "archive" | "unarchive" | "delete" | "restore",
  ) {
    setBusyKey(`lifecycle:${action}`);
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
      await onRefresh(goalId);
    } catch (err) {
      const msg = getGoalsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(goalId);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 p-3.5">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--text-primary)]">
            پیشرفت ایستگاه ({MILESTONE_COMPLETION_MODE_LABELS[milestone.completionMode]})
          </span>
          <span className="tabular-nums text-sm font-bold text-[var(--brand-primary)]">
            {formatPercentFa(milestone.progress.progress)}
          </span>
        </div>
        <Progress
          value={milestone.progress.progress}
          indicatorClassName={getProgressIndicatorClass(
            milestone.progress.progress,
          )}
        />
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            عنوان ایستگاه
          </label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            dir={inputDir(title)}
            disabled={isDeleted}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            توضیحات
          </label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            dir={inputDir(description)}
            className="min-h-[68px]"
            disabled={isDeleted}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              وضعیت
            </label>
            <Select
              value={status}
              onValueChange={(val) => setStatus(val as MilestoneStatusDto)}
              disabled={isDeleted}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">
                  {MILESTONE_STATUS_LABELS.active}
                </SelectItem>
                <SelectItem value="completed">
                  {MILESTONE_STATUS_LABELS.completed}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              روش تکمیل
            </label>
            <Select
              value={completionMode}
              onValueChange={(val) =>
                setCompletionMode(val as MilestoneCompletionModeDto)
              }
              disabled={isDeleted}
            >
              <SelectTrigger>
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
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              وزن در نقشه راه
            </label>
            <Input
              type="number"
              min={0.1}
              max={1000}
              step="any"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              dir="ltr"
              placeholder="اختیاری"
              className="tabular-nums"
              disabled={isDeleted}
            />
          </div>

          {completionMode === "hybrid" ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                وزن بخش دستی (٪)
              </label>
              <Input
                type="number"
                min={0}
                max={100}
                value={manualWeight}
                onChange={(e) => setManualWeight(e.target.value)}
                dir="ltr"
                className="tabular-nums"
                disabled={isDeleted}
              />
            </div>
          ) : null}
        </div>

        {completionMode === "manual" || completionMode === "hybrid" ? (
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
              disabled={isDeleted}
            />
          </div>
        ) : null}

        {!isDeleted ? (
          <Button
            type="submit"
            disabled={busyKey === "save" || title.trim().length === 0}
            className="w-full gap-1.5"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{busyKey === "save" ? "در حال ذخیره..." : "ذخیره تغییرات"}</span>
          </Button>
        ) : null}
      </form>

      {!isDeleted ? (
        <>
          <Separator />

          {/* Linked Projects */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                پروژه‌های متصل به ایستگاه
              </p>
              <Badge variant="outline" className="tabular-nums">
                {formatNumberFa(relations.projectLinks.length)}
              </Badge>
            </div>

            {relations.projectLinks.map((link) => {
              const project = projectsById.get(link.sourceId);
              return (
                <div
                  key={`${link.sourceId}:${link.targetId}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-2.5 py-2 text-xs"
                >
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {project?.title ?? "پروژه"}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="قطع اتصال پروژه"
                    aria-label="قطع اتصال پروژه"
                    disabled={busyKey === `unlink-project:${link.sourceId}`}
                    onClick={() => handleUnlinkProject(link.sourceId)}
                  >
                    <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              );
            })}

            <div className="flex items-center gap-1.5">
              <Select
                value={selectedProjectId}
                onValueChange={setSelectedProjectId}
              >
                <SelectTrigger className="h-9 flex-1 text-xs">
                  <SelectValue placeholder="انتخاب پروژه..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_SENTINEL}>انتخاب پروژه...</SelectItem>
                  {availableProjects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="sm"
                disabled={
                  selectedProjectId === NONE_SENTINEL ||
                  busyKey === "link-project"
                }
                onClick={handleLinkProject}
              >
                اتصال
              </Button>
            </div>
          </div>

          <Separator />

          {/* Linked Activities */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                فعالیت‌های متصل به ایستگاه
              </p>
              <Badge variant="outline" className="tabular-nums">
                {formatNumberFa(relations.activityLinks.length)}
              </Badge>
            </div>

            {relations.activityLinks.map((link) => {
              const activity = activitiesById.get(link.sourceId);
              if (!activity) return null;
              const isHabit = activity.type === "habit";
              const habitOverview = isHabit
                ? habitOverviewById?.[activity.id]
                : undefined;
              const habitTarget = isHabit
                ? resolveHabitTodayMutationTarget(activity, habitOverview)
                : null;
              const isDone = isHabit
                ? habitTarget?.liveTodayStatus === "completed"
                : activity.completionState === "completed";
              return (
                <div
                  key={`${link.sourceId}:${link.targetId}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <Checkbox
                      shape="circle"
                      checked={isDone}
                      disabled={busyKey === `toggle-act:${activity.id}`}
                      onCheckedChange={() =>
                        handleToggleActivityCompletion(activity)
                      }
                      aria-label={
                        isHabit
                          ? `ثبت امروز عادت ${activity.title}`
                          : `تغییر وضعیت ${activity.title}`
                      }
                    />
                    <span
                      className={cn(
                        "truncate text-[var(--text-primary)]",
                        !isHabit && isDone && "line-through opacity-65",
                      )}
                    >
                      {activity.title}
                    </span>
                    {isHabit ? (
                      <Badge variant="lavender" className="text-[10px]">
                        عادت
                        {habitOverview
                          ? ` · ${formatPercentFa(habitOverview.periodProgress)}`
                          : ""}
                      </Badge>
                    ) : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="قطع اتصال فعالیت"
                    aria-label="قطع اتصال فعالیت"
                    disabled={busyKey === `unlink-act:${activity.id}`}
                    onClick={() => handleUnlinkActivity(activity.id)}
                  >
                    <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              );
            })}

            <div className="flex items-center gap-1.5">
              <Select
                value={selectedActivityId}
                onValueChange={setSelectedActivityId}
              >
                <SelectTrigger className="h-9 flex-1 text-xs">
                  <SelectValue placeholder="اتصال فعالیت موجود..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_SENTINEL}>
                    اتصال فعالیت موجود...
                  </SelectItem>
                  {availableActivities.map((activity) => (
                    <SelectItem key={activity.id} value={activity.id}>
                      {activity.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="sm"
                disabled={
                  selectedActivityId === NONE_SENTINEL ||
                  busyKey === "link-activity"
                }
                onClick={handleLinkExistingActivity}
              >
                اتصال
              </Button>
            </div>

            <form
              onSubmit={handleCreateAndLinkActivity}
              className="flex items-center gap-1.5"
            >
              <Input
                value={newActivityTitle}
                onChange={(e) => setNewActivityTitle(e.target.value)}
                dir={inputDir(newActivityTitle)}
                placeholder="ساخت فعالیت جدید برای این ایستگاه..."
                className="h-9 flex-1 text-xs"
              />
              <Button
                type="submit"
                variant="moss"
                size="sm"
                disabled={
                  busyKey === "create-activity" ||
                  newActivityTitle.trim().length === 0
                }
                className="gap-1"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>افزودن</span>
              </Button>
            </form>
          </div>
        </>
      ) : null}

      <Separator />

      <div className="space-y-2">
        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
          با حذف نرم ایستگاه، فعالیت‌ها و پروژه‌های متصل دست‌نخورده باقی می‌مانند.
        </p>
        <div className="flex flex-wrap gap-2">
          {isDeleted ? (
            <Button
              variant="moss"
              size="sm"
              className="flex-1 gap-1.5"
              disabled={busyKey === "lifecycle:restore"}
              onClick={() => handleLifecycle("restore")}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>بازیابی ایستگاه</span>
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                className="flex-1 gap-1.5"
                disabled={
                  busyKey === "lifecycle:archive" ||
                  busyKey === "lifecycle:unarchive"
                }
                onClick={() =>
                  handleLifecycle(isArchived ? "unarchive" : "archive")
                }
              >
                {isArchived ? (
                  <>
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>خروج از آرشیو</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>آرشیو</span>
                  </>
                )}
              </Button>
              <Button
                variant="danger"
                size="sm"
                className="flex-1 gap-1.5"
                disabled={busyKey === "lifecycle:delete"}
                onClick={() => handleLifecycle("delete")}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>حذف نرم</span>
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
