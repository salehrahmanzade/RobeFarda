"use client";

import * as React from "react";
import {
  ArchiveRestore,
  CheckCircle2,
  Flag,
  ListChecks,
  RotateCcw,
  SlidersHorizontal,
  Target,
} from "lucide-react";
import { apiClient } from "@/components/lib/api-client";
import type {
  ActivityRecord,
  GoalWithProgressRecord,
  MilestoneWithProgressRecord,
  ProjectWithProgressRecord,
  RelationLinkRecord,
} from "@/components/lib/api-client";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Progress,
  useToast,
} from "@/components/ui";
import { cn } from "@/shared/utils/cn";
import {
  formatJalaliShort,
  formatNumberFa,
  formatPercentFa,
  getProgressIndicatorClass,
  getProjectsApiErrorMessage,
  PROGRESS_MODE_LABELS,
  PROJECT_STATUS_BADGE_VARIANT,
  PROJECT_STATUS_LABELS,
  type ProjectEntityRelations,
} from "./projects-types";

export interface ProjectCardProps {
  readonly project: ProjectWithProgressRecord;
  readonly relations: ProjectEntityRelations;
  readonly goalsById: ReadonlyMap<string, GoalWithProgressRecord>;
  readonly milestonesById: ReadonlyMap<string, MilestoneWithProgressRecord>;
  readonly activitiesById: ReadonlyMap<string, ActivityRecord>;
  readonly isSelected: boolean;
  readonly onInspect: (projectId: string) => void;
  readonly onRefresh: () => Promise<void>;
}

export function ProjectCard({
  project,
  relations,
  goalsById,
  milestonesById,
  activitiesById,
  isSelected,
  onInspect,
  onRefresh,
}: ProjectCardProps) {
  const { toast } = useToast();
  const [busyAction, setBusyAction] = React.useState(false);

  const isDeleted = project.deletedAt !== null;
  const isArchived = project.archivedAt !== null;

  const attachedActivities = relations.activityLinks
    .map((link) => activitiesById.get(link.sourceId))
    .filter((item): item is ActivityRecord => item !== undefined);

  const completedActivitiesCount = attachedActivities.filter(
    (a) => a.completionState === "completed",
  ).length;
  const activeActivitiesCount = attachedActivities.filter(
    (a) => a.completionState !== "cancelled",
  ).length;

  const createdJalali = formatJalaliShort(project.createdAt);

  async function handleQuickLifecycle(action: "restore" | "unarchive") {
    setBusyAction(true);
    try {
      if (action === "restore") {
        await apiClient.projects.restore(project.id, {
          baseServerRevision: project.serverRevision,
        });
        toast({ variant: "success", title: "پروژه بازیابی شد" });
      } else {
        await apiClient.projects.unarchive(project.id, {
          baseServerRevision: project.serverRevision,
        });
        toast({ variant: "success", title: "پروژه از آرشیو خارج شد" });
      }
      await onRefresh();
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
      toast({ variant: "error", title: msg.title, description: msg.description });
      await onRefresh();
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <Card
      variant="interactive"
      className={cn(
        "rounded-[20px]",
        isSelected &&
          "border-[var(--accent-sprout)] ring-2 ring-[var(--accent-sprout)]/20",
        isDeleted && "opacity-80",
      )}
    >
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 text-start">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onInspect(project.id)}
                className="cursor-pointer text-start text-[17px] font-semibold leading-snug text-[var(--text-primary)] hover:text-[var(--brand-hover)] focus-visible:outline-none focus-visible:underline"
              >
                {project.title}
              </button>
              <Badge variant={PROJECT_STATUS_BADGE_VARIANT[project.status]}>
                {PROJECT_STATUS_LABELS[project.status]}
              </Badge>
              <Badge variant="outline">
                {PROGRESS_MODE_LABELS[project.progressMode]}
              </Badge>
              {isDeleted ? (
                <Badge variant="clay">حذف‌شده</Badge>
              ) : isArchived ? (
                <Badge variant="sand">آرشیو</Badge>
              ) : null}
            </div>

            {project.description ? (
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {project.description}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isDeleted ? (
              <Button
                variant="moss"
                size="sm"
                disabled={busyAction}
                onClick={() => handleQuickLifecycle("restore")}
                className="gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>بازیابی</span>
              </Button>
            ) : (
              <>
                {isArchived ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyAction}
                    onClick={() => handleQuickLifecycle("unarchive")}
                    className="gap-1.5"
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>خروج از آرشیو</span>
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onInspect(project.id)}
                  className="gap-1.5"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>مدیریت پروژه</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3.5">
        {/* Live Backend Progress Bar */}
        <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium text-[var(--text-primary)]">
                پیشرفت پروژه
              </span>
              {project.progress.mode !== "manual" ? (
                <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                  ({formatNumberFa(project.progress.completedCount)} از{" "}
                  {formatNumberFa(project.progress.totalCount)} اقدام)
                </span>
              ) : null}
            </div>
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
          {createdJalali ? (
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              ایجادشده در {createdJalali}
            </p>
          ) : null}
        </div>

        {/* Linked Goals & Milestones Badges */}
        {relations.goalLinks.length > 0 || relations.milestoneLinks.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {relations.goalLinks.map((link: RelationLinkRecord) => {
              const goal = goalsById.get(link.targetId);
              return (
                <Badge
                  key={`g:${link.targetId}`}
                  variant="sage"
                  className="gap-1"
                >
                  <Target className="h-3 w-3" aria-hidden="true" />
                  <span>{goal?.title ?? "هدف"}</span>
                  {link.weight !== null ? (
                    <span className="tabular-nums opacity-80">
                      ({formatNumberFa(link.weight)})
                    </span>
                  ) : null}
                </Badge>
              );
            })}
            {relations.milestoneLinks.map((link: RelationLinkRecord) => {
              const milestone = milestonesById.get(link.targetId);
              return (
                <Badge
                  key={`m:${link.targetId}`}
                  variant="sun"
                  className="gap-1"
                >
                  <Flag className="h-3 w-3" aria-hidden="true" />
                  <span>{milestone?.title ?? "ایستگاه"}</span>
                  {link.weight !== null ? (
                    <span className="tabular-nums opacity-80">
                      ({formatNumberFa(link.weight)})
                    </span>
                  ) : null}
                </Badge>
              );
            })}
          </div>
        ) : (
          <p className="text-[11px] text-[var(--text-muted)]">
            پروژه مستقل (هنوز به هدف یا ایستگاهی متصل نشده است)
          </p>
        )}

        {/* Linked Activities Summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
          <div className="flex items-center gap-2 text-[var(--text-secondary)]">
            <ListChecks
              className="h-4 w-4 shrink-0 text-[var(--accent-sprout)]"
              aria-hidden="true"
            />
            {attachedActivities.length === 0 ? (
              <span>هنوز فعالیتی متصل نشده است</span>
            ) : (
              <span className="tabular-nums font-medium text-[var(--text-primary)]">
                {formatNumberFa(completedActivitiesCount)} از{" "}
                {formatNumberFa(activeActivitiesCount)} فعالیت تکمیل‌شده
              </span>
            )}
          </div>

          {attachedActivities.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {attachedActivities.slice(0, 2).map((act) => (
                <span
                  key={act.id}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]",
                    act.completionState === "completed" &&
                      "line-through opacity-70",
                  )}
                >
                  {act.completionState === "completed" ? (
                    <CheckCircle2
                      className="h-3 w-3 text-[var(--accent-sprout)]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="max-w-[140px] truncate">{act.title}</span>
                </span>
              ))}
              {attachedActivities.length > 2 ? (
                <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                  +{formatNumberFa(attachedActivities.length - 2)} مورد دیگر
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
