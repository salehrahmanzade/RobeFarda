"use client";

import * as React from "react";
import {
  CalendarClock,
  ListTodo,
  RefreshCw,
  Sprout,
} from "lucide-react";
import { WorkspacePageHeader, useInspector } from "@/components/layout";
import {
  type ActivityRecord,
  type HabitOverviewRecord,
  type RecurringActivityGroupRecord,
  apiClient,
} from "@/components/lib/api-client";
import { Badge, Button, EmptyState, useToast } from "@/components/ui";
import type {
  ActivityTypeDto,
  CreateRecurringGroupInput,
  UpdateActivityInput,
} from "@/shared/contracts";
import { RecurringGroupsStrip } from "./recurrence-panel";
import { TodayActivityCard } from "./today-activity-card";
import {
  type RelationCatalog,
  TodayActivityInspector,
} from "./today-activity-inspector";
import {
  ACTIVITY_TYPE_META,
  type TodayTabKey,
  formatNumberFa,
  getActivityTabCounts,
  getTodayProgressStats,
  isActiveActivity,
  isActivityInMyDay,
  resolveHabitTodayMutationTarget,
  translateTodayApiError,
  useTodayIso,
} from "./today-helpers";
import { TodayHero } from "./today-hero";
import { TodayQuickCapture } from "./today-quick-capture";

const GROUP_ORDER: readonly {
  readonly type: ActivityTypeDto;
  readonly Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { type: "task", Icon: CalendarClock },
  { type: "todo", Icon: ListTodo },
  { type: "habit", Icon: Sprout },
];

export function TodayWorkspace({ timezone }: { readonly timezone: string }) {
  const { toast } = useToast();
  const { openInspector, updateInspector, closeInspector, isOpen } =
    useInspector();
  const todayIso = useTodayIso(timezone);

  const [activities, setActivities] = React.useState<readonly ActivityRecord[]>(
    [],
  );
  const [habitOverviewById, setHabitOverviewById] = React.useState<
    Readonly<Record<string, HabitOverviewRecord>>
  >({});
  const [recurringGroups, setRecurringGroups] = React.useState<
    readonly RecurringActivityGroupRecord[]
  >([]);
  const [catalog, setCatalog] = React.useState<RelationCatalog>({
    tags: [],
    lifeAreas: [],
    projects: [],
    goals: [],
    milestones: [],
  });
  const [activeTab, setActiveTab] = React.useState<TodayTabKey>("my_day");
  const [selectedActivityId, setSelectedActivityId] = React.useState<
    string | null
  >(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isCreating, setIsCreating] = React.useState(false);
  const [busyActivityId, setBusyActivityId] = React.useState<string | null>(
    null,
  );
  const [busyGroupId, setBusyGroupId] = React.useState<string | null>(null);
  const isBackgroundRefreshingRef = React.useRef(false);

  const fetchWorkspaceData = React.useCallback(async () => {
    const [
      todayItems,
      openItems,
      inactiveItems,
      habitOverviews,
      groupList,
      tagList,
      lifeAreaList,
      projectList,
      goalList,
      milestoneList,
    ] = await Promise.all([
      todayIso ? apiClient.activities.list({ plannedForDate: todayIso }) : [],
      apiClient.activities.list({ completionState: "open" }),
      activeTab === "archived_deleted" ? apiClient.activities.list({ inactiveOnly: true }) : [],
      apiClient.habits.overview({ days: 14 }),
      apiClient.recurrenceGroups.list({ includeDeleted: false }),
      apiClient.tags.list({ includeDeleted: false }),
      apiClient.lifeAreas.list({
        includeArchived: false,
        includeDeleted: false,
      }),
      apiClient.projects.list({
        includeArchived: false,
        includeDeleted: false,
      }),
      apiClient.goals.list({
        includeArchived: false,
        includeDeleted: false,
      }),
      apiClient.milestones.list({
        includeArchived: false,
        includeDeleted: false,
      }),
    ]);

    const nextOverviewById: Record<string, HabitOverviewRecord> = {};
    for (const overview of habitOverviews) {
      nextOverviewById[overview.habit.id] = overview;
    }

    return {
      activityList: [...new Map(
        [
          ...todayItems,
          ...openItems,
          ...habitOverviews.map((overview) => overview.habit),
          ...inactiveItems,
        ].map((item) => [item.id, item]),
      ).values()].sort((left, right) =>
        left.sortKey < right.sortKey ? -1 : left.sortKey > right.sortKey ? 1 : left.id.localeCompare(right.id),
      ),
      habitOverviewById: nextOverviewById,
      recurringGroups: groupList,
      catalog: {
        tags: tagList,
        lifeAreas: lifeAreaList,
        projects: projectList,
        goals: goalList,
        milestones: milestoneList,
      } satisfies RelationCatalog,
    };
  }, [activeTab, todayIso]);

  const loadWorkspaceData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchWorkspaceData();
      setActivities(data.activityList);
      setHabitOverviewById(data.habitOverviewById);
      setRecurringGroups(data.recurringGroups);
      setCatalog(data.catalog);
    } catch (error) {
      const msg = translateTodayApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
    } finally {
      setIsLoading(false);
    }
  }, [fetchWorkspaceData, toast]);

  React.useEffect(() => {
    let cancelled = false;
    void fetchWorkspaceData()
      .then((data) => {
        if (cancelled) return;
        setActivities(data.activityList);
        setHabitOverviewById(data.habitOverviewById);
        setRecurringGroups(data.recurringGroups);
        setCatalog(data.catalog);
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
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchWorkspaceData, toast]);

  React.useEffect(() => {
    return () => {
      closeInspector();
    };
  }, [closeInspector]);

  const upsertActivity = React.useCallback((updated: ActivityRecord) => {
    setActivities((prev) => {
      const exists = prev.some((item) => item.id === updated.id);
      return exists
        ? prev.map((item) => (item.id === updated.id ? updated : item))
        : [...prev, updated];
    });
  }, []);

  const upsertHabitOverview = React.useCallback(
    (overview: HabitOverviewRecord) => {
      setHabitOverviewById((prev) => ({
        ...prev,
        [overview.habit.id]: overview,
      }));
    },
    [],
  );

  const refreshHabitOverviews = React.useCallback(async () => {
    const overviews = await apiClient.habits.overview({ days: 14 });
    const nextOverviewById: Record<string, HabitOverviewRecord> = {};
    for (const overview of overviews) {
      nextOverviewById[overview.habit.id] = overview;
    }
    setHabitOverviewById(nextOverviewById);
  }, []);

  const silentRefreshWorkspaceData = React.useCallback(async () => {
    if (isBackgroundRefreshingRef.current) return;
    isBackgroundRefreshingRef.current = true;
    try {
      const data = await fetchWorkspaceData();
      setActivities(data.activityList);
      setHabitOverviewById(data.habitOverviewById);
      setRecurringGroups(data.recurringGroups);
      setCatalog(data.catalog);
    } catch {
      // Ignore silent background refresh failures; explicit actions surface errors.
    } finally {
      isBackgroundRefreshingRef.current = false;
    }
  }, [fetchWorkspaceData]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const handleFocus = () => {
      void silentRefreshWorkspaceData();
    };
    const handleVisibilityChange = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        void silentRefreshWorkspaceData();
      }
    };
    window.addEventListener("focus", handleFocus);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    return () => {
      window.removeEventListener("focus", handleFocus);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    };
  }, [silentRefreshWorkspaceData]);

  const handleApiFailure = React.useCallback(
    (error: unknown) => {
      const msg = translateTodayApiError(error);
      toast({
        title: msg.title,
        description: msg.description,
        variant: "error",
      });
      if (msg.shouldRefresh) {
        void loadWorkspaceData();
      }
    },
    [loadWorkspaceData, toast],
  );

  const handleCreateActivity = React.useCallback(
    async (input: {
      readonly title: string;
      readonly type: ActivityTypeDto;
    }): Promise<boolean> => {
      setIsCreating(true);
      try {
        const created = await apiClient.activities.create({
          title: input.title,
          type: input.type,
          plannedForDate:
            input.type !== "habit" && activeTab === "my_day" ? todayIso : null,
        });
        setActivities((prev) => [...prev, created]);
        if (created.type === "habit") {
          await refreshHabitOverviews();
        }
        if (activeTab === "archived_deleted") {
          setActiveTab("all_open");
        }
        toast({
          title: "فعالیت ثبت شد",
          description: `${ACTIVITY_TYPE_META[created.type].label} «${created.title}» اضافه شد.`,
          variant: "success",
        });
        return true;
      } catch (error) {
        handleApiFailure(error);
        return false;
      } finally {
        setIsCreating(false);
      }
    },
    [activeTab, handleApiFailure, refreshHabitOverviews, toast, todayIso],
  );

  const handleCreateRecurringGroup = React.useCallback(
    async (input: CreateRecurringGroupInput): Promise<boolean> => {
      setIsCreating(true);
      try {
        const result = await apiClient.recurrenceGroups.create(input);
        setRecurringGroups((prev) => [
          result.group,
          ...prev.filter((item) => item.id !== result.group.id),
        ]);
        setActivities((prev) => {
          const merged = new Map(prev.map((item) => [item.id, item]));
          for (const occ of result.occurrences) {
            merged.set(occ.id, occ);
          }
          return [...merged.values()].sort((left, right) =>
            left.sortKey < right.sortKey
              ? -1
              : left.sortKey > right.sortKey
                ? 1
                : left.id.localeCompare(right.id),
          );
        });
        if (activeTab !== "all_open") {
          setActiveTab("all_open");
        }
        toast({
          title: "گروه تکرار ایجاد شد",
          description:
            result.occurrences.length > 0
              ? `${formatNumberFa(result.occurrences.length)} نوبت آینده ایجاد شد و در «همه کارهای باز» قابل مشاهده است.`
              : "گروه تکرار با موفقیت ثبت شد.",
          variant: "success",
        });
        return true;
      } catch (error) {
        handleApiFailure(error);
        return false;
      } finally {
        setIsCreating(false);
      }
    },
    [activeTab, handleApiFailure, toast],
  );

  const handleGenerateRecurringGroup = React.useCallback(
    async (group: RecurringActivityGroupRecord) => {
      setBusyGroupId(group.id);
      try {
        const result = await apiClient.recurrenceGroups.generate(group.id, {
          horizonDays: 60,
        });
        const data = await fetchWorkspaceData();
        setActivities(data.activityList);
        setHabitOverviewById(data.habitOverviewById);
        setRecurringGroups(data.recurringGroups);
        setCatalog(data.catalog);
        toast({
          title:
            result.createdOccurrences.length > 0
              ? "نوبت‌های آینده تولید شدند"
              : "نوبت جدیدی برای این بازه وجود نداشت",
          description:
            result.createdOccurrences.length > 0
              ? `${formatNumberFa(result.createdOccurrences.length)} نوبت جدید به فهرست اضافه شد.`
              : "تمام نوبت‌های بازه ۶۰ روز آینده از قبل ساخته شده‌اند.",
          variant: result.createdOccurrences.length > 0 ? "success" : "info",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyGroupId(null);
      }
    },
    [fetchWorkspaceData, handleApiFailure, toast],
  );

  const handleStopRecurringGroup = React.useCallback(
    async (group: RecurringActivityGroupRecord) => {
      setBusyGroupId(group.id);
      try {
        const result = await apiClient.recurrenceGroups.stop(group.id, {
          baseServerRevision: group.serverRevision,
        });
        const data = await fetchWorkspaceData();
        setActivities(data.activityList);
        setHabitOverviewById(data.habitOverviewById);
        setRecurringGroups(data.recurringGroups);
        setCatalog(data.catalog);
        toast({
          title: "گروه تکرار متوقف شد",
          description: `${formatNumberFa(result.cancelledActivities.length)} نوبت باز آینده لغو شد.`,
          variant: "info",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyGroupId(null);
      }
    },
    [fetchWorkspaceData, handleApiFailure, toast],
  );

  const handleUpdateActivity = React.useCallback(
    async (
      activity: ActivityRecord,
      patch: Omit<UpdateActivityInput, "baseServerRevision">,
    ) => {
      setBusyActivityId(activity.id);
      try {
        const updated = await apiClient.activities.update(activity.id, {
          ...patch,
          baseServerRevision: activity.serverRevision,
        });
        upsertActivity(updated);
        if (updated.type === "habit") {
          await refreshHabitOverviews();
        }
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyActivityId(null);
      }
    },
    [handleApiFailure, refreshHabitOverviews, upsertActivity],
  );

  const handleToggleComplete = React.useCallback(
    (activity: ActivityRecord) => {
      if (activity.type === "habit") return;
      const nextState =
        activity.completionState === "completed" ? "open" : "completed";
      void handleUpdateActivity(activity, { completionState: nextState });
    },
    [handleUpdateActivity],
  );

  const handleHabitCheckin = React.useCallback(
    async (activity: ActivityRecord, isCompleted: boolean) => {
      if (activity.type !== "habit") return;
      const existingOverview = habitOverviewById[activity.id] ?? null;
      const target = resolveHabitTodayMutationTarget(
        activity,
        existingOverview,
        new Date(),
        timezone,
      );
      setBusyActivityId(activity.id);
      try {
        const result = await apiClient.activities.checkins.record(activity.id, {
          expectedTodayDate: target.liveTodayIso,
          isCompleted,
          clientRecordedAt: new Date().toISOString(),
          ...(target.existingTodayCheckin !== null
            ? {
                expectedCheckinId: target.existingTodayCheckin.id,
                baseServerRevision: target.existingTodayCheckin.serverRevision,
              }
            : {}),
        });
        upsertHabitOverview(result.overview);
        toast({
          title: isCompleted
            ? "چک‌این امروز ثبت شد"
            : "عدم انجام امروز ثبت شد",
          variant: isCompleted ? "success" : "info",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyActivityId(null);
      }
    },
    [habitOverviewById, handleApiFailure, timezone, toast, upsertHabitOverview],
  );

  const handleHabitClearToday = React.useCallback(
    async (activity: ActivityRecord) => {
      if (activity.type !== "habit") return;
      const existingOverview = habitOverviewById[activity.id] ?? null;
      const target = resolveHabitTodayMutationTarget(
        activity,
        existingOverview,
        new Date(),
        timezone,
      );
      if (target.existingTodayCheckin === null) {
        try {
          await refreshHabitOverviews();
        } catch (error) {
          handleApiFailure(error);
        }
        return;
      }

      setBusyActivityId(activity.id);
      try {
        await apiClient.activities.checkins.delete(
          activity.id,
          target.existingTodayCheckin.id,
          { baseServerRevision: target.existingTodayCheckin.serverRevision, expectedTodayDate: target.liveTodayIso },
        );
        const refreshed = await apiClient.activities.checkins.list(activity.id);
        upsertHabitOverview(refreshed.overview);
        toast({
          title: "ثبت امروز عادت پاک شد",
          variant: "info",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyActivityId(null);
      }
    },
    [
      habitOverviewById,
      handleApiFailure,
      refreshHabitOverviews,
      timezone,
      toast,
      upsertHabitOverview,
    ],
  );

  const handleToggleStar = React.useCallback(
    (activity: ActivityRecord) => {
      void handleUpdateActivity(activity, { isStarred: !activity.isStarred });
    },
    [handleUpdateActivity],
  );

  const handleToggleMyDay = React.useCallback(
    (activity: ActivityRecord) => {
      if (todayIso === null) return;
      const isInMyDay = activity.plannedForDate === todayIso;
      void handleUpdateActivity(activity, {
        plannedForDate: isInMyDay ? null : todayIso,
      });
    },
    [handleUpdateActivity, todayIso],
  );

  const handleConvertType = React.useCallback(
    async (activity: ActivityRecord, targetType: ActivityTypeDto) => {
      setBusyActivityId(activity.id);
      try {
        const result = await apiClient.activities.convertType(activity.id, {
          targetType,
          baseServerRevision: activity.serverRevision,
        });
        setActivities((prev) => [
          ...prev.map((item) =>
            item.id === result.previousActivity.id
              ? result.previousActivity
              : item,
          ),
          result.createdActivity,
        ]);
        if (
          activity.type === "habit" ||
          result.createdActivity.type === "habit"
        ) {
          await refreshHabitOverviews();
        }
        setSelectedActivityId(result.createdActivity.id);
        toast({
          title: "نوع فعالیت تبدیل شد",
          description: `رکورد جدید از نوع ${ACTIVITY_TYPE_META[result.createdActivity.type].label} ایجاد شد.`,
          variant: "success",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyActivityId(null);
      }
    },
    [handleApiFailure, refreshHabitOverviews, toast],
  );

  const handleArchiveToggle = React.useCallback(
    async (activity: ActivityRecord) => {
      setBusyActivityId(activity.id);
      try {
        const updated =
          activity.archivedAt !== null
            ? await apiClient.activities.unarchive(activity.id, {
                baseServerRevision: activity.serverRevision,
              })
            : await apiClient.activities.archive(activity.id, {
                baseServerRevision: activity.serverRevision,
              });
        upsertActivity(updated);
        if (updated.type === "habit") {
          await refreshHabitOverviews();
        }
        toast({
          title:
            updated.archivedAt !== null
              ? "فعالیت آرشیو شد"
              : "فعالیت از آرشیو خارج شد",
          variant: "info",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyActivityId(null);
      }
    },
    [handleApiFailure, refreshHabitOverviews, toast, upsertActivity],
  );

  const handleSoftDelete = React.useCallback(
    async (activity: ActivityRecord) => {
      setBusyActivityId(activity.id);
      try {
        const deleted = await apiClient.activities.delete(activity.id, {
          baseServerRevision: activity.serverRevision,
        });
        upsertActivity(deleted);
        if (deleted.type === "habit") {
          await refreshHabitOverviews();
        }
        if (activeTab !== "archived_deleted") {
          setSelectedActivityId(null);
          closeInspector();
        }
        toast({
          title: "فعالیت به سطل حذف منتقل شد",
          description: "از تب «آرشیو و حذف‌شده» قابل بازیابی است.",
          variant: "info",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyActivityId(null);
      }
    },
    [
      activeTab,
      closeInspector,
      handleApiFailure,
      refreshHabitOverviews,
      toast,
      upsertActivity,
    ],
  );

  const handleRestore = React.useCallback(
    async (activity: ActivityRecord) => {
      setBusyActivityId(activity.id);
      try {
        const restored = await apiClient.activities.restore(activity.id, {
          baseServerRevision: activity.serverRevision,
        });
        upsertActivity(restored);
        if (restored.type === "habit") {
          await refreshHabitOverviews();
        }
        toast({
          title: "فعالیت بازیابی شد",
          description: `«${restored.title}» به فهرست فعال بازگشت.`,
          variant: "success",
        });
      } catch (error) {
        handleApiFailure(error);
      } finally {
        setBusyActivityId(null);
      }
    },
    [handleApiFailure, refreshHabitOverviews, toast, upsertActivity],
  );

  const selectedActivity = React.useMemo(
    () =>
      selectedActivityId
        ? (activities.find((item) => item.id === selectedActivityId) ?? null)
        : null,
    [activities, selectedActivityId],
  );

  const buildInspectorPayload = React.useCallback(
    (activity: ActivityRecord) => {
      const typeMeta = ACTIVITY_TYPE_META[activity.type];
      return {
        id: activity.id,
        title: activity.title,
        subtitle: `نسخه ${formatNumberFa(activity.serverRevision)}`,
        badge: (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={typeMeta.badgeVariant}>{typeMeta.label}</Badge>
            {activity.deletedAt !== null ? (
              <Badge variant="clay">حذف‌شده</Badge>
            ) : activity.archivedAt !== null ? (
              <Badge variant="sand">آرشیوشده</Badge>
            ) : null}
          </div>
        ),
        content: (
          <TodayActivityInspector
            key={activity.id}
            activity={activity}
            todayIso={todayIso}
            timezone={timezone}
            habitOverview={habitOverviewById[activity.id] ?? null}
            catalog={catalog}
            isMutating={busyActivityId === activity.id}
            onUpdateActivity={handleUpdateActivity}
            onHabitOverviewChange={upsertHabitOverview}
            onConvertType={handleConvertType}
            onArchiveToggle={handleArchiveToggle}
            onSoftDelete={handleSoftDelete}
            onRestore={handleRestore}
            onNeedRefresh={loadWorkspaceData}
            onSelectReplacementActivity={setSelectedActivityId}
          />
        ),
      };
    },
    [
      busyActivityId,
      catalog,
      habitOverviewById,
      handleArchiveToggle,
      handleConvertType,
      handleRestore,
      handleSoftDelete,
      handleUpdateActivity,
      loadWorkspaceData,
      timezone,
      todayIso,
      upsertHabitOverview,
    ],
  );

  const handleSelectActivity = React.useCallback(
    (activity: ActivityRecord) => {
      setSelectedActivityId(activity.id);
      openInspector(buildInspectorPayload(activity));
    },
    [buildInspectorPayload, openInspector],
  );

  React.useEffect(() => {
    if (!selectedActivity) return;
    updateInspector(buildInspectorPayload(selectedActivity));
  }, [buildInspectorPayload, selectedActivity, updateInspector]);

  const counts = React.useMemo(
    () => getActivityTabCounts(activities, todayIso),
    [activities, todayIso],
  );

  const heroStats = React.useMemo(
    () => getTodayProgressStats(activities, todayIso, habitOverviewById),
    [activities, habitOverviewById, todayIso],
  );

  const filteredActivities = React.useMemo(() => {
    return activities.filter((item) => {
      if (activeTab === "my_day") {
        return isActivityInMyDay(item, todayIso);
      }
      if (activeTab === "all_open") {
        return isActiveActivity(item) && item.completionState === "open";
      }
      return !isActiveActivity(item);
    });
  }, [activeTab, activities, todayIso]);

  const groupedActivities = React.useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      ...group,
      meta: ACTIVITY_TYPE_META[group.type],
      items: filteredActivities.filter((item) => item.type === group.type),
    })).filter((group) => group.items.length > 0);
  }, [filteredActivities]);

  return (
    <div className="space-y-5">
      <WorkspacePageHeader
        title="برنامه امروز"
        subtitle="اقدام‌های روزانه در مسیر اهداف شما"
        actions={
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={() => void loadWorkspaceData()}
          >
            <RefreshCw
              className={isLoading ? "h-4 w-4 animate-spin" : "h-4 w-4"}
              aria-hidden="true"
            />
            <span>به‌روزرسانی</span>
          </Button>
        }
      />

      <TodayHero
        timezone={timezone}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        todayIso={todayIso}
        completedCount={heroStats.completedCount}
        totalCount={heroStats.totalCount}
        cancelledCount={heroStats.cancelledCount}
        percentage={heroStats.percentage}
        counts={counts}
      />

      <TodayQuickCapture
        activeTab={activeTab}
        timezone={timezone}
        todayIso={todayIso}
        isSubmitting={isCreating}
        onCreate={handleCreateActivity}
        onCreateRecurring={handleCreateRecurringGroup}
      />

      <RecurringGroupsStrip
        groups={recurringGroups}
        busyGroupId={busyGroupId}
        onGenerateGroup={handleGenerateRecurringGroup}
        onStopGroup={handleStopRecurringGroup}
      />

      {isLoading && activities.length === 0 ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-18 animate-pulse rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      ) : groupedActivities.length === 0 ? (
        <EmptyState
          title={
            activeTab === "my_day"
              ? "هنوز اقدامی برای امروز برنامه‌ریزی نشده است"
              : activeTab === "all_open"
                ? "هیچ کار بازی در حال حاضر ندارید"
                : "مورد آرشیو یا حذف‌شده‌ای وجود ندارد"
          }
          description={
            activeTab === "my_day"
              ? "از کادر بالا یک اقدام سریع اضافه کنید یا از تب «همه کارهای باز» موارد مهم را به امروز بیفزایید."
              : activeTab === "all_open"
                ? "با ثبت کار زمان‌دار، اقدام سریع یا عادت جدید از کادر بالا، مسیر خود را بسازید."
                : "فعالیت‌هایی که آرشیو یا حذف شوند در این بخش برای بازنگری و بازیابی نمایش داده می‌شوند."
          }
          action={
            activeTab === "my_day" && counts.all_open > 0 ? (
              <Button
                variant="moss"
                size="sm"
                onClick={() => setActiveTab("all_open")}
              >
                <span>مشاهده کارهای باز ({formatNumberFa(counts.all_open)})</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {groupedActivities.map((group) => {
            const Icon = group.Icon;
            return (
              <section key={group.type} className="space-y-2.5">
                <header className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-xl ${group.meta.tileBgClass} ${group.meta.tileTextClass}`}
                      aria-hidden="true"
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      {group.meta.pluralLabel}
                    </h3>
                  </div>
                  <Badge variant={group.meta.badgeVariant} className="tabular-nums">
                    {formatNumberFa(group.items.length)} مورد
                  </Badge>
                </header>

                <div className="space-y-2.5">
                  {group.items.map((activity) => (
                    <TodayActivityCard
                      key={activity.id}
                      activity={activity}
                      habitOverview={habitOverviewById[activity.id] ?? null}
                      isSelected={
                        isOpen && selectedActivityId === activity.id
                      }
                      todayIso={todayIso}
                      timezone={timezone}
                      isBusy={busyActivityId === activity.id}
                      onSelect={handleSelectActivity}
                      onToggleComplete={handleToggleComplete}
                      onHabitCheckin={(item, completed) =>
                        void handleHabitCheckin(item, completed)
                      }
                      onHabitClearToday={(item) =>
                        void handleHabitClearToday(item)
                      }
                      onToggleStar={handleToggleStar}
                      onToggleMyDay={handleToggleMyDay}
                      onUnarchive={handleArchiveToggle}
                      onRestore={handleRestore}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
