"use client";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  Flag,
  Link2,
  Plus,
  RotateCcw,
  Save,
  Target,
  Trash2,
  Unlink,
} from "lucide-react";
import { apiClient } from "@/components/lib/api-client";
import type {
  ActivityRecord,
  GoalWithProgressRecord,
  HabitOverviewRecord,
  MilestoneWithProgressRecord,
  ProjectWithProgressRecord,
  RelationLinkRecord,
  RoadmapWithProgressRecord,
} from "@/components/lib/api-client";
import type {
  ActivityTypeDto,
  GoalStatusDto,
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
  ACTIVITY_TYPE_LABELS,
  formatNumberFa,
  formatPercentFa,
  getProgressIndicatorClass,
  getProjectsApiErrorMessage,
  PROGRESS_MODE_LABELS,
  PROJECT_STATUS_LABELS,
  type ProjectEntityRelations,
} from "./projects-types";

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

export interface ProjectInspectorPanelProps {
  readonly project: ProjectWithProgressRecord;
  readonly relations: ProjectEntityRelations;
  readonly goals: readonly GoalWithProgressRecord[];
  readonly roadmaps: readonly RoadmapWithProgressRecord[];
  readonly milestones: readonly MilestoneWithProgressRecord[];
  readonly activities: readonly ActivityRecord[];
  readonly habitOverviewById?: Readonly<Record<string, HabitOverviewRecord>>;
  readonly onRefresh: (focusProjectId?: string) => Promise<void>;
}

export function ProjectInspectorPanel({
  project,
  relations,
  goals,
  roadmaps,
  milestones,
  activities,
  habitOverviewById,
  onRefresh,
}: ProjectInspectorPanelProps) {
  const { toast } = useToast();
  const [title, setTitle] = React.useState(project.title);
  const [description, setDescription] = React.useState(
    project.description ?? "",
  );
  const [status, setStatus] = React.useState<GoalStatusDto>(project.status);
  const [progressMode, setProgressMode] = React.useState<ProgressModeDto>(
    project.progressMode,
  );
  const [manualProgress, setManualProgress] = React.useState(
    project.manualProgress !== null ? String(project.manualProgress) : "0",
  );

  // Link Goal form
  const [selectedGoalId, setSelectedGoalId] =
    React.useState<string>(NONE_SENTINEL);
  const [goalWeight, setGoalWeight] = React.useState("");

  // Link Milestone form
  const [selectedMilestoneId, setSelectedMilestoneId] =
    React.useState<string>(NONE_SENTINEL);
  const [milestoneWeight, setMilestoneWeight] = React.useState("");

  // Activities forms
  const [selectedActivityId, setSelectedActivityId] =
    React.useState<string>(NONE_SENTINEL);
  const [existingActivityWeight, setExistingActivityWeight] =
    React.useState("");
  const [newActivityTitle, setNewActivityTitle] = React.useState("");
  const [newActivityType, setNewActivityType] =
    React.useState<ActivityTypeDto>("todo");
  const [newActivityWeight, setNewActivityWeight] = React.useState("");

  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const isDeleted = project.deletedAt !== null;
  const isArchived = project.archivedAt !== null;

  const goalsById = React.useMemo(
    () => new Map(goals.map((g) => [g.id, g])),
    [goals],
  );
  const roadmapsById = React.useMemo(
    () => new Map(roadmaps.map((r) => [r.id, r])),
    [roadmaps],
  );
  const milestonesById = React.useMemo(
    () => new Map(milestones.map((m) => [m.id, m])),
    [milestones],
  );
  const activitiesById = React.useMemo(
    () => new Map(activities.map((a) => [a.id, a])),
    [activities],
  );

  const linkedGoalIds = new Set(relations.goalLinks.map((l) => l.targetId));
  const linkedMilestoneIds = new Set(
    relations.milestoneLinks.map((l) => l.targetId),
  );
  const linkedActivityIds = new Set(
    relations.activityLinks.map((l) => l.sourceId),
  );

  const availableGoals = goals.filter(
    (g) => !g.deletedAt && !g.archivedAt && !linkedGoalIds.has(g.id),
  );
  const availableMilestones = milestones.filter(
    (m) => !m.deletedAt && !m.archivedAt && !linkedMilestoneIds.has(m.id),
  );
  const availableActivities = activities.filter(
    (a) => !a.deletedAt && !a.archivedAt && !linkedActivityIds.has(a.id),
  );

  function parseOptionalPositiveWeight(raw: string): number | null | "invalid" {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000) {
      return "invalid";
    }
    return parsed;
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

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
      await apiClient.projects.update(project.id, {
        title: trimmed,
        description: description.trim() ? description.trim() : null,
        status,
        progressMode,
        manualProgress: parsedManual,
        baseServerRevision: project.serverRevision,
      });
      await onRefresh(project.id);
      toast({ variant: "success", title: "تغییرات پروژه ذخیره شد" });
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(project.id);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLinkGoal() {
    if (selectedGoalId === NONE_SENTINEL) return;
    const weight = parseOptionalPositiveWeight(goalWeight);
    if (weight === "invalid") {
      toast({
        variant: "error",
        title: "وزن نامعتبر است",
        description: "وزن باید عددی مثبت و حداکثر ۱۰۰۰ باشد.",
      });
      return;
    }

    setBusyKey("link-goal");
    try {
      await apiClient.relations.link({
        relationKind: "project_goals",
        sourceId: project.id,
        targetId: selectedGoalId,
        weight,
      });
      setSelectedGoalId(NONE_SENTINEL);
      setGoalWeight("");
      await onRefresh(project.id);
      toast({ variant: "success", title: "پروژه به هدف متصل شد" });
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnlinkGoal(goalId: string) {
    setBusyKey(`unlink-goal:${goalId}`);
    try {
      await apiClient.relations.unlink({
        relationKind: "project_goals",
        sourceId: project.id,
        targetId: goalId,
      });
      await onRefresh(project.id);
      toast({ variant: "info", title: "اتصال هدف قطع شد" });
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLinkMilestone() {
    if (selectedMilestoneId === NONE_SENTINEL) return;
    const weight = parseOptionalPositiveWeight(milestoneWeight);
    if (weight === "invalid") {
      toast({
        variant: "error",
        title: "وزن نامعتبر است",
        description: "وزن باید عددی مثبت و حداکثر ۱۰۰۰ باشد.",
      });
      return;
    }

    setBusyKey("link-milestone");
    try {
      await apiClient.relations.link({
        relationKind: "project_milestones",
        sourceId: project.id,
        targetId: selectedMilestoneId,
        weight,
      });
      setSelectedMilestoneId(NONE_SENTINEL);
      setMilestoneWeight("");
      await onRefresh(project.id);
      toast({ variant: "success", title: "پروژه به ایستگاه متصل شد" });
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnlinkMilestone(milestoneId: string) {
    setBusyKey(`unlink-milestone:${milestoneId}`);
    try {
      await apiClient.relations.unlink({
        relationKind: "project_milestones",
        sourceId: project.id,
        targetId: milestoneId,
      });
      await onRefresh(project.id);
      toast({ variant: "info", title: "اتصال ایستگاه قطع شد" });
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLinkExistingActivity() {
    if (selectedActivityId === NONE_SENTINEL) return;
    const weight = parseOptionalPositiveWeight(existingActivityWeight);
    if (weight === "invalid") {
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
        relationKind: "activity_projects",
        sourceId: selectedActivityId,
        targetId: project.id,
        weight,
      });
      setSelectedActivityId(NONE_SENTINEL);
      setExistingActivityWeight("");
      await onRefresh(project.id);
      toast({ variant: "success", title: "فعالیت به پروژه متصل شد" });
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateAndLinkActivity(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = newActivityTitle.trim();
    if (!trimmed) return;

    const weight = parseOptionalPositiveWeight(newActivityWeight);
    if (weight === "invalid") {
      toast({
        variant: "error",
        title: "وزن نامعتبر است",
        description: "وزن باید عددی مثبت باشد.",
      });
      return;
    }

    setBusyKey("create-activity");
    try {
      const created = await apiClient.activities.create({
        title: trimmed,
        type: newActivityType,
      });
      await apiClient.relations.link({
        relationKind: "activity_projects",
        sourceId: created.id,
        targetId: project.id,
        weight,
      });
      setNewActivityTitle("");
      setNewActivityWeight("");
      await onRefresh(project.id);
      toast({
        variant: "success",
        title: "فعالیت جدید ایجاد و به پروژه متصل شد",
      });
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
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
      await onRefresh(project.id);
      if (outcome === "habit_recorded") {
        toast({ variant: "success", title: "چک‌این امروز عادت ثبت شد" });
      } else if (outcome === "habit_cleared") {
        toast({ variant: "info", title: "ثبت امروز عادت پاک شد" });
      }
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(project.id);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnlinkActivity(activityId: string) {
    setBusyKey(`unlink-act:${activityId}`);
    try {
      await apiClient.relations.unlink({
        relationKind: "activity_projects",
        sourceId: activityId,
        targetId: project.id,
      });
      await onRefresh(project.id);
      toast({ variant: "info", title: "اتصال فعالیت قطع شد" });
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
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
        await apiClient.projects.archive(project.id, {
          baseServerRevision: project.serverRevision,
        });
        toast({ variant: "info", title: "پروژه آرشیو شد" });
      } else if (action === "unarchive") {
        await apiClient.projects.unarchive(project.id, {
          baseServerRevision: project.serverRevision,
        });
        toast({ variant: "success", title: "پروژه از آرشیو خارج شد" });
      } else if (action === "delete") {
        await apiClient.projects.delete(project.id, {
          baseServerRevision: project.serverRevision,
        });
        toast({
          variant: "info",
          title: "پروژه حذف نرم شد",
          description: "فعالیت‌های متصل دست‌نخورده باقی ماندند.",
        });
      } else {
        await apiClient.projects.restore(project.id, {
          baseServerRevision: project.serverRevision,
        });
        toast({ variant: "success", title: "پروژه بازیابی شد" });
      }
      await onRefresh(project.id);
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh(project.id);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Live Progress Summary */}
      <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 p-3.5">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--text-primary)]">
            پیشرفت پروژه ({PROGRESS_MODE_LABELS[project.progressMode]})
          </span>
          <span className="tabular-nums text-sm font-bold text-[var(--brand-primary)]">
            {formatPercentFa(project.progress.progress)}
          </span>
        </div>
        <Progress
          value={project.progress.progress}
          indicatorClassName={getProgressIndicatorClass(
            project.progress.progress,
          )}
        />
        {project.progress.mode !== "manual" ? (
          <p className="mt-1.5 tabular-nums text-[11px] text-[var(--text-secondary)]">
            {formatNumberFa(project.progress.completedCount)} از{" "}
            {formatNumberFa(project.progress.totalCount)} اقدام تکمیل‌شده
          </p>
        ) : null}
      </div>

      {/* Project Properties Form */}
      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            عنوان پروژه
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
            placeholder="جزئیات و شرح پروژه..."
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

      {!isDeleted ? (
        <>
          <Separator />

          {/* Linked Goals (project_goals) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Target
                  className="h-3.5 w-3.5 text-[var(--accent-sprout)]"
                  aria-hidden="true"
                />
                <span>اهداف متصل</span>
              </p>
              <Badge variant="outline" className="tabular-nums">
                {formatNumberFa(relations.goalLinks.length)}
              </Badge>
            </div>

            {relations.goalLinks.map((link: RelationLinkRecord) => {
              const goal = goalsById.get(link.targetId);
              return (
                <div
                  key={`pg:${link.targetId}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1 text-start">
                    <p className="truncate font-medium text-[var(--text-primary)]">
                      {goal?.title ?? "هدف"}
                    </p>
                    {link.weight !== null ? (
                      <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                        وزن در هدف: {formatNumberFa(link.weight)}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="قطع اتصال از هدف"
                    aria-label="قطع اتصال از هدف"
                    disabled={busyKey === `unlink-goal:${link.targetId}`}
                    onClick={() => handleUnlinkGoal(link.targetId)}
                  >
                    <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              );
            })}

            <div className="flex items-center gap-1.5">
              <Select value={selectedGoalId} onValueChange={setSelectedGoalId}>
                <SelectTrigger className="h-9 flex-1 text-xs">
                  <SelectValue placeholder="انتخاب هدف..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_SENTINEL}>انتخاب هدف...</SelectItem>
                  {availableGoals.map((goal) => (
                    <SelectItem key={goal.id} value={goal.id}>
                      {goal.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                min={0.1}
                max={1000}
                step="any"
                value={goalWeight}
                onChange={(e) => setGoalWeight(e.target.value)}
                dir="ltr"
                placeholder="وزن"
                className="tabular-nums h-9 w-16 text-xs"
              />
              <Button
                variant="outline"
                size="sm"
                disabled={
                  selectedGoalId === NONE_SENTINEL || busyKey === "link-goal"
                }
                onClick={handleLinkGoal}
                className="gap-1"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>اتصال</span>
              </Button>
            </div>
          </div>

          <Separator />

          {/* Linked Milestones (project_milestones) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Flag
                  className="h-3.5 w-3.5 text-[var(--accent-sun)]"
                  aria-hidden="true"
                />
                <span>ایستگاه‌های متصل</span>
              </p>
              <Badge variant="outline" className="tabular-nums">
                {formatNumberFa(relations.milestoneLinks.length)}
              </Badge>
            </div>

            {relations.milestoneLinks.map((link: RelationLinkRecord) => {
              const milestone = milestonesById.get(link.targetId);
              const parentRoadmap = milestone
                ? roadmapsById.get(milestone.roadmapId)
                : undefined;
              return (
                <div
                  key={`pm:${link.targetId}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1 text-start">
                    <p className="truncate font-medium text-[var(--text-primary)]">
                      {milestone?.title ?? "ایستگاه"}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                      {parentRoadmap ? (
                        <span className="truncate">{parentRoadmap.title}</span>
                      ) : null}
                      {link.weight !== null ? (
                        <span className="tabular-nums">
                          وزن: {formatNumberFa(link.weight)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="قطع اتصال از ایستگاه"
                    aria-label="قطع اتصال از ایستگاه"
                    disabled={busyKey === `unlink-milestone:${link.targetId}`}
                    onClick={() => handleUnlinkMilestone(link.targetId)}
                  >
                    <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              );
            })}

            <div className="flex items-center gap-1.5">
              <Select
                value={selectedMilestoneId}
                onValueChange={setSelectedMilestoneId}
              >
                <SelectTrigger className="h-9 flex-1 text-xs">
                  <SelectValue placeholder="انتخاب ایستگاه..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_SENTINEL}>
                    انتخاب ایستگاه...
                  </SelectItem>
                  {availableMilestones.map((milestone) => {
                    const roadmap = roadmapsById.get(milestone.roadmapId);
                    return (
                      <SelectItem key={milestone.id} value={milestone.id}>
                        {roadmap
                          ? `${roadmap.title} › ${milestone.title}`
                          : milestone.title}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              <Input
                type="number"
                min={0.1}
                max={1000}
                step="any"
                value={milestoneWeight}
                onChange={(e) => setMilestoneWeight(e.target.value)}
                dir="ltr"
                placeholder="وزن"
                className="tabular-nums h-9 w-16 text-xs"
              />
              <Button
                variant="outline"
                size="sm"
                disabled={
                  selectedMilestoneId === NONE_SENTINEL ||
                  busyKey === "link-milestone"
                }
                onClick={handleLinkMilestone}
                className="gap-1"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>اتصال</span>
              </Button>
            </div>
          </div>

          <Separator />

          {/* Attached Activities (activity_projects) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                فعالیت‌های پروژه
              </p>
              <Badge variant="outline" className="tabular-nums">
                {formatNumberFa(relations.activityLinks.length)}
              </Badge>
            </div>

            {relations.activityLinks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                هنوز فعالیتی به این پروژه متصل نشده است.
              </p>
            ) : (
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
                      key={`ap:${activity.id}`}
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
                        <Badge
                          variant={isHabit ? "lavender" : "outline"}
                          className="text-[10px]"
                        >
                          {ACTIVITY_TYPE_LABELS[activity.type]}
                          {isHabit && habitOverview
                            ? ` · ${formatPercentFa(habitOverview.periodProgress)}`
                            : ""}
                        </Badge>
                        {link.weight !== null ? (
                          <Badge
                            variant="sun"
                            className="tabular-nums text-[10px]"
                          >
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
            )}

            {/* Create & Immediately Link New Activity */}
            <form
              onSubmit={handleCreateAndLinkActivity}
              className="space-y-2 rounded-xl border border-dashed border-[var(--accent-sprout)]/50 bg-[var(--tint-moss)]/25 p-2.5"
            >
              <Input
                value={newActivityTitle}
                onChange={(e) => setNewActivityTitle(e.target.value)}
                dir={inputDir(newActivityTitle)}
                placeholder="ایجاد فعالیت جدید و اتصال فوری به پروژه..."
                className="h-9 text-xs"
              />
              <div className="flex items-center gap-1.5">
                <Select
                  value={newActivityType}
                  onValueChange={(val) =>
                    setNewActivityType(val as ActivityTypeDto)
                  }
                >
                  <SelectTrigger className="h-8 flex-1 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todo">
                      {ACTIVITY_TYPE_LABELS.todo}
                    </SelectItem>
                    <SelectItem value="task">
                      {ACTIVITY_TYPE_LABELS.task}
                    </SelectItem>
                  </SelectContent>
                </Select>
                {progressMode === "weighted_automatic" ? (
                  <Input
                    type="number"
                    min={0.1}
                    max={1000}
                    step="any"
                    value={newActivityWeight}
                    onChange={(e) => setNewActivityWeight(e.target.value)}
                    dir="ltr"
                    placeholder="وزن"
                    className="tabular-nums h-8 w-16 text-xs"
                  />
                ) : null}
                <Button
                  type="submit"
                  variant="moss"
                  size="sm"
                  disabled={
                    busyKey === "create-activity" ||
                    newActivityTitle.trim().length === 0
                  }
                  className="h-8 gap-1 px-2.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ایجاد و اتصال</span>
                </Button>
              </div>
            </form>

            {/* Link Existing Activity */}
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
                  value={existingActivityWeight}
                  onChange={(e) => setExistingActivityWeight(e.target.value)}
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
          </div>
        </>
      ) : null}

      <Separator />

      {/* Lifecycle Actions */}
      <div className="space-y-2">
        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
          با حذف نرم یا آرشیو پروژه، فعالیت‌های متصل حذف نمی‌شوند و دست‌نخورده باقی می‌مانند.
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
              <span>بازیابی پروژه</span>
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
