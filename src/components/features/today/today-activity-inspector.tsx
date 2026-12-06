"use client";

import Link from "next/link";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  CalendarDays,
  CheckCircle2,
  FolderKanban,
  Layers,
  Link2,
  Milestone,
  Plus,
  RotateCcw,
  Save,
  Sun,
  Tag,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  type ActivityRecord,
  type ActivityStepRecord,
  type GoalWithProgressRecord,
  type HabitOverviewRecord,
  type LifeAreaRecord,
  type MilestoneWithProgressRecord,
  type ProjectWithProgressRecord,
  type RelationLinkRecord,
  type TagRecord,
  apiClient,
} from "@/components/lib/api-client";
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
import type {
  ActivityTypeDto,
  CompletionStateDto,
  RelationKindDto,
  UpdateActivityInput,
} from "@/shared/contracts";
import { DEFAULT_TIMEZONE, inputDir } from "@/shared/date-time";
import { cn } from "@/shared/utils/cn";
import { HabitCheckinPanel } from "./habit-checkin-panel";
import { ActivityRecurrenceInspectorSection } from "./recurrence-panel";
import {
  ACTIVITY_TYPE_META,
  COMPLETION_STATE_LABELS,
  PRIORITY_META,
  formatJalaliShortDate,
  formatNumberFa,
  getTomorrowIso,
  translateTodayApiError,
} from "./today-helpers";

export interface RelationCatalog {
  readonly tags: readonly TagRecord[];
  readonly lifeAreas: readonly LifeAreaRecord[];
  readonly projects: readonly ProjectWithProgressRecord[];
  readonly goals: readonly GoalWithProgressRecord[];
  readonly milestones: readonly MilestoneWithProgressRecord[];
}

type ActivityRelationKind =
  | "activity_tags"
  | "activity_life_areas"
  | "activity_projects"
  | "activity_goals"
  | "activity_milestones";

interface RelationSectionSpec {
  readonly kind: ActivityRelationKind;
  readonly label: string;
  readonly placeholder: string;
  readonly emptyHint: string;
  readonly Icon: React.ComponentType<{ className?: string }>;
}

const RELATION_SPECS: readonly RelationSectionSpec[] = [
  {
    kind: "activity_tags",
    label: "برچسب‌ها",
    placeholder: "افزودن برچسب...",
    emptyHint: "برچسب فعالی موجود نیست.",
    Icon: Tag,
  },
  {
    kind: "activity_life_areas",
    label: "حوزه‌های زندگی",
    placeholder: "افزودن حوزه زندگی...",
    emptyHint: "حوزه فعالی موجود نیست.",
    Icon: Layers,
  },
  {
    kind: "activity_projects",
    label: "پروژه‌ها",
    placeholder: "اتصال به پروژه...",
    emptyHint: "پروژه فعالی موجود نیست.",
    Icon: FolderKanban,
  },
  {
    kind: "activity_goals",
    label: "اهداف",
    placeholder: "اتصال به هدف...",
    emptyHint: "هدف فعالی موجود نیست.",
    Icon: Target,
  },
  {
    kind: "activity_milestones",
    label: "مایلستون‌ها",
    placeholder: "اتصال به مایلستون...",
    emptyHint: "مایلستون فعالی موجود نیست.",
    Icon: Milestone,
  },
];

function getRelationOptions(
  kind: ActivityRelationKind,
  catalog: RelationCatalog,
): readonly { readonly id: string; readonly label: string }[] {
  switch (kind) {
    case "activity_tags":
      return catalog.tags.map((item) => ({ id: item.id, label: item.name }));
    case "activity_life_areas":
      return catalog.lifeAreas.map((item) => ({ id: item.id, label: item.name }));
    case "activity_projects":
      return catalog.projects.map((item) => ({ id: item.id, label: item.title }));
    case "activity_goals":
      return catalog.goals.map((item) => ({ id: item.id, label: item.title }));
    case "activity_milestones":
      return catalog.milestones.map((item) => ({ id: item.id, label: item.title }));
  }
}

interface ActivityTextDraftFormProps {
  readonly activity: ActivityRecord;
  readonly isBusy: boolean;
  readonly onUpdate: (patch: Omit<UpdateActivityInput, "baseServerRevision">) => Promise<void>;
}

function ActivityTextDraftForm({
  activity,
  isBusy,
  onUpdate,
}: ActivityTextDraftFormProps) {
  const [title, setTitle] = React.useState(activity.title);
  const [description, setDescription] = React.useState(activity.description ?? "");
  const isDeleted = activity.deletedAt !== null;

  const trimmedTitle = title.trim();
  const normalizedDescription = description.trim().length > 0 ? description : null;
  const isDirty =
    trimmedTitle !== activity.title ||
    (normalizedDescription ?? "") !== (activity.description ?? "");

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    if (trimmedTitle.length === 0 || !isDirty || isBusy || isDeleted) return;
    await onUpdate({
      title: trimmedTitle,
      description: normalizedDescription,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="space-y-1.5">
        <label
          htmlFor={`activity-title-${activity.id}`}
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          عنوان فعالیت
        </label>
        <Input
          id={`activity-title-${activity.id}`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          dir={inputDir(title, "fa")}
          maxLength={240}
          disabled={isBusy || isDeleted}
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`activity-desc-${activity.id}`}
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          توضیحات
        </label>
        <Textarea
          id={`activity-desc-${activity.id}`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          dir={inputDir(description, "fa")}
          placeholder="یادداشت، جزئیات اجرا یا معیار انجام..."
          rows={3}
          disabled={isBusy || isDeleted}
        />
      </div>

      {isDirty && !isDeleted ? (
        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            disabled={isBusy || trimmedTitle.length === 0}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ذخیره متن</span>
          </Button>
        </div>
      ) : null}
    </form>
  );
}

export interface TodayActivityInspectorProps {
  readonly activity: ActivityRecord;
  readonly todayIso: string | null;
  readonly timezone?: string;
  readonly habitOverview: HabitOverviewRecord | null;
  readonly catalog: RelationCatalog;
  readonly isMutating: boolean;
  readonly onUpdateActivity: (
    activity: ActivityRecord,
    patch: Omit<UpdateActivityInput, "baseServerRevision">,
  ) => Promise<void>;
  readonly onHabitOverviewChange: (overview: HabitOverviewRecord) => void;
  readonly onConvertType: (
    activity: ActivityRecord,
    targetType: ActivityTypeDto,
  ) => Promise<void>;
  readonly onArchiveToggle: (activity: ActivityRecord) => Promise<void>;
  readonly onSoftDelete: (activity: ActivityRecord) => Promise<void>;
  readonly onRestore: (activity: ActivityRecord) => Promise<void>;
  readonly onNeedRefresh: () => void | Promise<void>;
  readonly onSelectReplacementActivity?: (activityId: string) => void;
}

export function TodayActivityInspector({
  activity,
  todayIso,
  timezone = DEFAULT_TIMEZONE,
  habitOverview,
  catalog,
  isMutating,
  onUpdateActivity,
  onHabitOverviewChange,
  onConvertType,
  onArchiveToggle,
  onSoftDelete,
  onRestore,
  onNeedRefresh,
  onSelectReplacementActivity,
}: TodayActivityInspectorProps) {
  const { toast } = useToast();
  const [steps, setSteps] = React.useState<readonly ActivityStepRecord[]>([]);
  const [stepsLoading, setStepsLoading] = React.useState(
    activity.deletedAt === null,
  );
  const [newStepTitle, setNewStepTitle] = React.useState("");
  const [stepBusyId, setStepBusyId] = React.useState<string | null>(null);
  const [isAddingStep, setIsAddingStep] = React.useState(false);

  const [relationsMap, setRelationsMap] = React.useState<
    Record<ActivityRelationKind, readonly RelationLinkRecord[]>
  >({
    activity_tags: [],
    activity_life_areas: [],
    activity_projects: [],
    activity_goals: [],
    activity_milestones: [],
  });
  const [relationsLoading, setRelationsLoading] = React.useState(
    activity.deletedAt === null,
  );
  const [relationBusyKey, setRelationBusyKey] = React.useState<string | null>(
    null,
  );
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const isDeleted = activity.deletedAt !== null;
  const isArchived = activity.archivedAt !== null;

  const fetchStepsAndRelations = React.useCallback(async () => {
    if (activity.deletedAt !== null) {
      return {
        steps: [] as readonly ActivityStepRecord[],
        relations: {
          activity_tags: [],
          activity_life_areas: [],
          activity_projects: [],
          activity_goals: [],
          activity_milestones: [],
        } as Record<ActivityRelationKind, readonly RelationLinkRecord[]>,
      };
    }

    const [
      stepsData,
      tagLinks,
      areaLinks,
      projectLinks,
      goalLinks,
      milestoneLinks,
    ] = await Promise.all([
      apiClient.activities.steps.list(activity.id),
      apiClient.relations.list({
        relationKind: "activity_tags",
        sourceId: activity.id,
      }),
      apiClient.relations.list({
        relationKind: "activity_life_areas",
        sourceId: activity.id,
      }),
      apiClient.relations.list({
        relationKind: "activity_projects",
        sourceId: activity.id,
      }),
      apiClient.relations.list({
        relationKind: "activity_goals",
        sourceId: activity.id,
      }),
      apiClient.relations.list({
        relationKind: "activity_milestones",
        sourceId: activity.id,
      }),
    ]);

    return {
      steps: stepsData,
      relations: {
        activity_tags: tagLinks,
        activity_life_areas: areaLinks,
        activity_projects: projectLinks,
        activity_goals: goalLinks,
        activity_milestones: milestoneLinks,
      },
    };
  }, [activity.id, activity.deletedAt]);

  const loadStepsAndRelations = React.useCallback(async () => {
    setStepsLoading(true);
    setRelationsLoading(true);
    try {
      const data = await fetchStepsAndRelations();
      setSteps(data.steps);
      setRelationsMap(data.relations);
    } catch (error) {
      const msg = translateTodayApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
    } finally {
      setStepsLoading(false);
      setRelationsLoading(false);
    }
  }, [fetchStepsAndRelations, toast]);

  React.useEffect(() => {
    let cancelled = false;
    void fetchStepsAndRelations()
      .then((data) => {
        if (cancelled) return;
        setSteps(data.steps);
        setRelationsMap(data.relations);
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
          setStepsLoading(false);
          setRelationsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [fetchStepsAndRelations, toast]);

  const handleAddStep = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    const trimmed = newStepTitle.trim();
    if (trimmed.length === 0 || isAddingStep || isDeleted) return;

    setIsAddingStep(true);
    try {
      const created = await apiClient.activities.steps.create(activity.id, {
        title: trimmed,
      });
      setSteps((prev) => [...prev, created]);
      setNewStepTitle("");
    } catch (error) {
      const msg = translateTodayApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
    } finally {
      setIsAddingStep(false);
    }
  };

  const handleToggleStep = async (step: ActivityStepRecord): Promise<void> => {
    if (stepBusyId !== null || isDeleted) return;
    setStepBusyId(step.id);
    try {
      const updated = await apiClient.activities.steps.update(
        activity.id,
        step.id,
        {
          isCompleted: !step.isCompleted,
          baseServerRevision: step.serverRevision,
        },
      );
      setSteps((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (error) {
      const msg = translateTodayApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        void loadStepsAndRelations();
      }
    } finally {
      setStepBusyId(null);
    }
  };

  const handleDeleteStep = async (step: ActivityStepRecord): Promise<void> => {
    if (stepBusyId !== null || isDeleted) return;
    setStepBusyId(step.id);
    try {
      await apiClient.activities.steps.delete(activity.id, step.id, {
        baseServerRevision: step.serverRevision,
      });
      setSteps((prev) => prev.filter((item) => item.id !== step.id));
    } catch (error) {
      const msg = translateTodayApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
    } finally {
      setStepBusyId(null);
    }
  };

  const handleLinkRelation = async (
    relationKind: ActivityRelationKind,
    targetId: string,
  ): Promise<void> => {
    if (isDeleted || relationBusyKey !== null) return;
    setRelationBusyKey(`${relationKind}:${targetId}`);
    try {
      const created = await apiClient.relations.link({
        relationKind,
        sourceId: activity.id,
        targetId,
      });
      setRelationsMap((prev) => {
        const current = prev[relationKind];
        const exists = current.some((link) => link.targetId === targetId);
        return {
          ...prev,
          [relationKind]: exists
            ? current.map((link) =>
                link.targetId === targetId ? created : link,
              )
            : [...current, created],
        };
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
      setRelationBusyKey(null);
    }
  };

  const handleUnlinkRelation = async (
    relationKind: RelationKindDto,
    targetId: string,
  ): Promise<void> => {
    if (isDeleted || relationBusyKey !== null) return;
    const key = `${relationKind}:${targetId}`;
    setRelationBusyKey(key);
    try {
      await apiClient.relations.unlink({
        relationKind,
        sourceId: activity.id,
        targetId,
      });
      const typedKind = relationKind as ActivityRelationKind;
      setRelationsMap((prev) => ({
        ...prev,
        [typedKind]: prev[typedKind].filter(
          (link) => link.targetId !== targetId,
        ),
      }));
    } catch (error) {
      const msg = translateTodayApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
    } finally {
      setRelationBusyKey(null);
    }
  };

  const completedStepsCount = steps.filter((step) => step.isCompleted).length;
  const totalStepsCount = steps.length;
  const stepsPercentage =
    totalStepsCount > 0
      ? Math.round((completedStepsCount / totalStepsCount) * 100)
      : 0;

  const otherTypes = (["todo", "task", "habit"] as const).filter(
    (type) => type !== activity.type,
  );

  const isHabit = activity.type === "habit";
  const isLegacyCompletedHabit =
    isHabit && activity.completionState === "completed";

  return (
    <div className="space-y-5 text-start">
      {isHabit ? (
        <>
          <HabitCheckinPanel
            activity={activity}
            overview={habitOverview}
            isMutating={isMutating}
            onUpdateActivity={onUpdateActivity}
            onOverviewChange={onHabitOverviewChange}
            onNeedRefresh={onNeedRefresh}
          />
          <Separator />
        </>
      ) : null}

      {activity.recurringGroupId !== null ? (
        <>
          <ActivityRecurrenceInspectorSection
            activity={activity}
            timezone={timezone}
            isMutating={isMutating}
            onNeedRefresh={onNeedRefresh}
            onSelectReplacementActivity={onSelectReplacementActivity}
          />
          <Separator />
        </>
      ) : null}

      {!isDeleted && <Link href={`/focus?activityId=${activity.id}`}
        className="inline-flex rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm font-medium hover:bg-[var(--bg-subtle)]">
        تمرکز و ثبت زمان واقعی
      </Link>}

      {/* Text Properties (Title + Description) */}
      <ActivityTextDraftForm
        key={`${activity.id}-${activity.serverRevision}-${activity.title}-${activity.description ?? ""}`}
        activity={activity}
        isBusy={isMutating}
        onUpdate={(patch) => onUpdateActivity(activity, patch)}
      />

      <Separator />

      {isLegacyCompletedHabit ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--pill-sand-bg)]/60 p-3 text-xs text-[var(--pill-sand-text)]">
          <span>
            این عادت از نسخه قبلی در وضعیت «تکمیل‌شده» ثبت شده است. عادت‌ها
            همیشه فعال می‌مانند و انجام روزانه در چک‌این ثبت می‌شود.
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isMutating || isDeleted}
            onClick={() =>
              void onUpdateActivity(activity, { completionState: "open" })
            }
          >
            <span>تبدیل به وضعیت فعال</span>
          </Button>
        </div>
      ) : null}

      {/* Completion State & Priority */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            {isHabit ? "وضعیت عادت" : "وضعیت انجام"}
          </label>
          <Select
            value={
              isHabit && activity.completionState === "completed"
                ? "open"
                : activity.completionState
            }
            disabled={isMutating || isDeleted}
            onValueChange={(value) => {
              void onUpdateActivity(activity, {
                completionState: value as CompletionStateDto,
              });
            }}
          >
            <SelectTrigger aria-label="وضعیت انجام فعالیت">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {isHabit ? (
                <>
                  <SelectItem value="open">فعال</SelectItem>
                  <SelectItem value="cancelled">متوقف‌شده</SelectItem>
                </>
              ) : (
                (["open", "completed", "cancelled"] as const).map((state) => (
                  <SelectItem key={state} value={state}>
                    {COMPLETION_STATE_LABELS[state]}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            اولویت
          </label>
          <Select
            value={String(activity.priority)}
            disabled={isMutating || isDeleted}
            onValueChange={(value) => {
              void onUpdateActivity(activity, { priority: Number(value) });
            }}
          >
            <SelectTrigger aria-label="اولویت فعالیت">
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

      {/* Planned For Date (My Day) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>برنامه‌ریزی روز (My Day)</span>
          </span>
          {activity.plannedForDate ? (
            <Badge variant="moss" className="tabular-nums">
              {formatJalaliShortDate(activity.plannedForDate)}
            </Badge>
          ) : (
            <Badge variant="default">بدون تاریخ</Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {todayIso !== null ? (
            <>
              <Button
                variant={
                  activity.plannedForDate === todayIso ? "moss" : "outline"
                }
                size="sm"
                disabled={isMutating || isDeleted}
                onClick={() =>
                  void onUpdateActivity(activity, {
                    plannedForDate:
                      activity.plannedForDate === todayIso ? null : todayIso,
                  })
                }
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {activity.plannedForDate === todayIso
                    ? "در امروز من"
                    : "امروز"}
                </span>
              </Button>
              <Button
                variant={
                  activity.plannedForDate === getTomorrowIso(todayIso)
                    ? "moss"
                    : "outline"
                }
                size="sm"
                disabled={isMutating || isDeleted}
                onClick={() =>
                  void onUpdateActivity(activity, {
                    plannedForDate: getTomorrowIso(todayIso),
                  })
                }
              >
                <span>فردا</span>
              </Button>
            </>
          ) : null}

          {activity.plannedForDate !== null ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={isMutating || isDeleted}
              onClick={() =>
                void onUpdateActivity(activity, { plannedForDate: null })
              }
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>حذف تاریخ</span>
            </Button>
          ) : null}
        </div>
      </div>

      <Separator />

      {/* Explicit Type Conversion */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>نوع فعالیت (تبدیل با شناسه جدید)</span>
          </span>
          <Badge variant={ACTIVITY_TYPE_META[activity.type].badgeVariant}>
            {ACTIVITY_TYPE_META[activity.type].label}
          </Badge>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {otherTypes.map((targetType) => (
            <Button
              key={targetType}
              variant="outline"
              size="sm"
              disabled={isMutating || isDeleted}
              onClick={() => void onConvertType(activity, targetType)}
            >
              <span>تبدیل به {ACTIVITY_TYPE_META[targetType].label}</span>
            </Button>
          ))}
        </div>
      </div>

      <Separator />

      {/* Interactive Activity Steps Checklist + X/Y Status Card */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>زیرکارها (Steps)</span>
          </span>
          <span className="tabular-nums text-xs text-[var(--text-secondary)]">
            {formatNumberFa(completedStepsCount)}/{formatNumberFa(totalStepsCount)}
          </span>
        </div>

        <div className="space-y-2 rounded-xl bg-[var(--bg-canvas)] p-3">
          {!isDeleted ? (
            <form onSubmit={handleAddStep} className="flex items-center gap-2">
              <Input
                value={newStepTitle}
                onChange={(event) => setNewStepTitle(event.target.value)}
                dir={inputDir(newStepTitle, "fa")}
                placeholder="افزودن گام جدید..."
                aria-label="عنوان زیرکار جدید"
                disabled={isAddingStep}
                className="h-9 bg-[var(--bg-surface)] text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={isAddingStep || newStepTitle.trim().length === 0}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>افزودن</span>
              </Button>
            </form>
          ) : null}

          {stepsLoading ? (
            <p className="py-2 text-center text-xs text-[var(--text-muted)]">
              در حال بارگذاری گام‌ها...
            </p>
          ) : steps.length === 0 ? (
            <p className="py-2 text-center text-xs text-[var(--text-muted)]">
              هنوز گامی ثبت نشده است.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {steps.map((step) => (
                <li
                  key={step.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                    <Checkbox
                      checked={step.isCompleted}
                      disabled={stepBusyId === step.id || isDeleted}
                      onCheckedChange={() => void handleToggleStep(step)}
                      aria-label={step.title}
                    />
                    <span
                      className={cn(
                        "truncate text-xs font-medium text-[var(--text-primary)]",
                        step.isCompleted &&
                          "line-through text-[var(--text-secondary)]",
                      )}
                    >
                      {step.title}
                    </span>
                  </label>
                  {!isDeleted ? (
                    <button
                      type="button"
                      disabled={stepBusyId === step.id}
                      onClick={() => void handleDeleteStep(step)}
                      aria-label={`حذف گام ${step.title}`}
                      className="forest-transition rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--pill-clay-bg)] hover:text-[var(--pill-clay-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {/* Bottom X/Y Progress Status Card */}
          <div className="mt-2 space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-secondary)]">
                پیشرفت گام‌ها
              </span>
              <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                {formatNumberFa(completedStepsCount)}/{formatNumberFa(totalStepsCount)}{" "}
                تکمیل‌شده ({formatNumberFa(stepsPercentage)}٪)
              </span>
            </div>
            <Progress value={stepsPercentage} />
          </div>
        </div>
      </div>

      <Separator />

      {/* M:N Relations */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>اتصال‌های هم‌راستا (M:N)</span>
        </div>

        {isDeleted ? (
          <p className="text-xs text-[var(--text-muted)]">
            برای مدیریت اتصال‌ها ابتدا فعالیت را بازیابی کنید.
          </p>
        ) : relationsLoading ? (
          <p className="text-xs text-[var(--text-muted)]">
            در حال دریافت اتصال‌ها...
          </p>
        ) : (
          <div className="space-y-3">
            {RELATION_SPECS.map((spec) => {
              const Icon = spec.Icon;
              const options = getRelationOptions(spec.kind, catalog);
              const linked = relationsMap[spec.kind];
              const linkedIds = new Set(linked.map((item) => item.targetId));
              const available = options.filter(
                (option) => !linkedIds.has(option.id),
              );
              const labelById = new Map(
                options.map((option) => [option.id, option.label]),
              );

              return (
                <div
                  key={spec.kind}
                  className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                      <Icon
                        className="h-3.5 w-3.5 text-[var(--accent-sprout)]"
                        aria-hidden="true"
                      />
                      <span>{spec.label}</span>
                    </span>
                    <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                      {formatNumberFa(linked.length)}
                    </span>
                  </div>

                  {linked.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {linked.map((link) => {
                        const title =
                          labelById.get(link.targetId) ??
                          link.targetId.slice(0, 8);
                        const busy =
                          relationBusyKey === `${spec.kind}:${link.targetId}`;
                        return (
                          <Badge
                            key={link.targetId}
                            variant="moss"
                            className="gap-1 pe-1.5"
                          >
                            <span>{title}</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleUnlinkRelation(
                                  spec.kind,
                                  link.targetId,
                                )
                              }
                              aria-label={`حذف اتصال ${title}`}
                              className="rounded-full p-0.5 hover:bg-black/10"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </Badge>
                        );
                      })}
                    </div>
                  ) : null}

                  {available.length > 0 ? (
                    <Select
                      value=""
                      disabled={relationBusyKey !== null}
                      onValueChange={(targetId) => {
                        if (targetId) {
                          void handleLinkRelation(spec.kind, targetId);
                        }
                      }}
                    >
                      <SelectTrigger
                        aria-label={spec.placeholder}
                        className="h-8 text-xs"
                      >
                        <SelectValue placeholder={spec.placeholder} />
                      </SelectTrigger>
                      <SelectContent>
                        {available.map((option) => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : options.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {spec.emptyHint}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Separator />

      {/* Lifecycle Actions */}
      <div className="space-y-2 pt-1">
        {isDeleted ? (
          <Button
            variant="moss"
            className="w-full"
            disabled={isMutating}
            onClick={() => void onRestore(activity)}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>بازیابی فعالیت</span>
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={isMutating}
              onClick={() => void onArchiveToggle(activity)}
            >
              {isArchived ? (
                <>
                  <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                  <span>خروج از آرشیو</span>
                </>
              ) : (
                <>
                  <Archive className="h-4 w-4" aria-hidden="true" />
                  <span>آرشیو</span>
                </>
              )}
            </Button>

            {confirmDelete ? (
              <div className="flex flex-1 items-center gap-1.5">
                <Button
                  variant="danger"
                  size="sm"
                  className="flex-1"
                  disabled={isMutating}
                  onClick={() => {
                    setConfirmDelete(false);
                    void onSoftDelete(activity);
                  }}
                >
                  <span>تأیید حذف</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isMutating}
                  onClick={() => setConfirmDelete(false)}
                >
                  <span>انصراف</span>
                </Button>
              </div>
            ) : (
              <Button
                variant="danger"
                size="sm"
                className="flex-1"
                disabled={isMutating}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>حذف</span>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
