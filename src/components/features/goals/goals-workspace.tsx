"use client";

import * as React from "react";
import { Eye, RefreshCw, Sparkles, Target } from "lucide-react";
import { useInspector, WorkspacePageHeader } from "@/components/layout";
import { apiClient } from "@/components/lib/api-client";
import type {
  HabitOverviewRecord,
  LifeAreaRecord,
  MilestoneWithProgressRecord,
  RoadmapWithProgressRecord,
  VisionRecord,
} from "@/components/lib/api-client";
import {
  Badge,
  Button,
  EmptyState,
  Tabs,
  TabsList,
  TabsTrigger,
  useToast,
} from "@/components/ui";
import { GoalCard } from "./goal-card";
import { GoalCreateBar } from "./goal-create-bar";
import {
  GoalInspectorPanel,
  MilestoneInspectorPanel,
  RoadmapInspectorPanel,
} from "./goal-inspector";
import {
  filterGoalsByTab,
  formatNumberFa,
  getGoalsApiErrorMessage,
  GOAL_STATUS_BADGE_VARIANT,
  GOAL_STATUS_LABELS,
  type GoalEntityRelations,
  type GoalFilterTab,
  type GoalInspectorSelection,
  type GoalsWorkspaceData,
  MILESTONE_STATUS_LABELS,
  type MilestoneEntityRelations,
} from "./goals-types";
import { VisionsBar, VisionsDialog } from "./visions-dialog";

const EMPTY_GOAL_RELATIONS: GoalEntityRelations = {
  lifeAreaIds: [],
  visionIds: [],
  projectLinks: [],
  activityLinks: [],
};

const EMPTY_MILESTONE_RELATIONS: MilestoneEntityRelations = {
  projectLinks: [],
  activityLinks: [],
};

async function fetchGoalsSnapshot() {
  const [
    goals,
    roadmaps,
    milestones,
    visions,
    lifeAreas,
    projects,
    activities,
    habitOverviews,
  ] = await Promise.all([
    apiClient.goals.list({ includeArchived: true, includeDeleted: true }),
    apiClient.roadmaps.list({
      includeArchived: true,
      includeDeleted: true,
    }),
    apiClient.milestones.list({
      includeArchived: true,
      includeDeleted: true,
    }),
    apiClient.visions.list({
      includeArchived: true,
      includeDeleted: true,
    }),
    apiClient.lifeAreas.list({
      includeArchived: false,
      includeDeleted: false,
    }),
    apiClient.projects.list({
      includeArchived: false,
      includeDeleted: false,
    }),
    apiClient.activities.list({
      includeArchived: false,
      includeDeleted: false,
    }),
    apiClient.habits.overview({ days: 14 }),
  ]);

  const habitOverviewById: Record<string, HabitOverviewRecord> = {};
  for (const overview of habitOverviews) {
    habitOverviewById[overview.habit.id] = overview;
  }

  const ids = goals.map((goal) => goal.id);
  const [lifeAreaLinks, visionLinks] = await Promise.all([
    apiClient.relations.listBatch({ relationKind: "goal_life_areas", side: "source", ids }),
    apiClient.relations.listBatch({ relationKind: "goal_visions", side: "source", ids }),
  ]);
  const groupedAreas = Map.groupBy(lifeAreaLinks, (link) => link.sourceId);
  const groupedVisions = Map.groupBy(visionLinks, (link) => link.sourceId);
  const metaEntries = goals.map((goal) => ({
    goalId: goal.id,
    lifeAreaIds: groupedAreas.get(goal.id)?.map((link) => link.targetId) ?? [],
    visionIds: groupedVisions.get(goal.id)?.map((link) => link.targetId) ?? [],
  }));

  return {
    data: {
      goals,
      roadmaps,
      milestones,
      visions,
      lifeAreas,
      projects,
      activities,
      habitOverviewById,
    } satisfies GoalsWorkspaceData,
    metaEntries,
  };
}

export function GoalsWorkspace({ initialGoalId }: { initialGoalId?: string } = {}) {
  const { toast } = useToast();
  const {
    inspector,
    openInspector,
    updateInspector,
    closeInspector,
  } = useInspector();

  const [data, setData] = React.useState<GoalsWorkspaceData>({
    goals: [],
    roadmaps: [],
    milestones: [],
    visions: [],
    lifeAreas: [],
    projects: [],
    activities: [],
    habitOverviewById: {},
  });
  const [goalRelationsById, setGoalRelationsById] = React.useState<
    Readonly<Record<string, GoalEntityRelations>>
  >({});
  const [milestoneRelationsById, setMilestoneRelationsById] = React.useState<
    Readonly<Record<string, MilestoneEntityRelations>>
  >({});

  const [isLoading, setIsLoading] = React.useState(true);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [activeTab, setActiveTab] = React.useState<GoalFilterTab>("active");
  const [selectedVisionId, setSelectedVisionId] = React.useState<string | null>(
    null,
  );
  const [visionsDialogOpen, setVisionsDialogOpen] = React.useState(false);
  const [selectedInspector, setSelectedInspector] =
    React.useState<GoalInspectorSelection | null>(null);

  const loadGoalDetailRelations = React.useCallback(async (goalId: string) => {
    const [laLinks, vLinks, pLinks, aLinks] = await Promise.all([
      apiClient.relations.list({
        relationKind: "goal_life_areas",
        sourceId: goalId,
      }),
      apiClient.relations.list({
        relationKind: "goal_visions",
        sourceId: goalId,
      }),
      apiClient.relations.list({
        relationKind: "project_goals",
        targetId: goalId,
      }),
      apiClient.relations.list({
        relationKind: "activity_goals",
        targetId: goalId,
      }),
    ]);

    setGoalRelationsById((prev) => ({
      ...prev,
      [goalId]: {
        lifeAreaIds: laLinks.map((l) => l.targetId),
        visionIds: vLinks.map((l) => l.targetId),
        projectLinks: pLinks,
        activityLinks: aLinks,
      },
    }));
  }, []);

  const loadMilestoneDetailRelations = React.useCallback(
    async (milestoneId: string) => {
      const [pLinks, aLinks] = await Promise.all([
        apiClient.relations.list({
          relationKind: "project_milestones",
          targetId: milestoneId,
        }),
        apiClient.relations.list({
          relationKind: "activity_milestones",
          targetId: milestoneId,
        }),
      ]);

      setMilestoneRelationsById((prev) => ({
        ...prev,
        [milestoneId]: {
          projectLinks: pLinks,
          activityLinks: aLinks,
        },
      }));
    },
    [],
  );

  const refreshAll = React.useCallback(
    async (focusGoalId?: string) => {
      setIsRefreshing(true);
      setLoadError(null);
      try {
        const snapshot = await fetchGoalsSnapshot();
        setData(snapshot.data);

        setGoalRelationsById((prev) => {
          const next: Record<string, GoalEntityRelations> = {};
          for (const entry of snapshot.metaEntries) {
            const existing = prev[entry.goalId];
            next[entry.goalId] = {
              lifeAreaIds: entry.lifeAreaIds,
              visionIds: entry.visionIds,
              projectLinks: existing?.projectLinks ?? [],
              activityLinks: existing?.activityLinks ?? [],
            };
          }
          return next;
        });

        const detailPromises: Promise<void>[] = [];
        if (focusGoalId) {
          detailPromises.push(loadGoalDetailRelations(focusGoalId));
        } else if (selectedInspector?.kind === "goal") {
          detailPromises.push(loadGoalDetailRelations(selectedInspector.id));
        }
        if (selectedInspector?.kind === "milestone") {
          detailPromises.push(
            loadMilestoneDetailRelations(selectedInspector.id),
          );
        }
        if (detailPromises.length > 0) {
          await Promise.all(detailPromises);
        }
      } catch (err) {
        const msg = getGoalsApiErrorMessage(err);
        setLoadError(msg.description ?? msg.title);
        toast({
          variant: "error",
          title: msg.title,
          description: msg.description,
        });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [
      loadGoalDetailRelations,
      loadMilestoneDetailRelations,
      selectedInspector,
      toast,
    ],
  );

  React.useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const snapshot = await fetchGoalsSnapshot();
        if (!active) return;
        setData(snapshot.data);
        setGoalRelationsById(() => {
          const next: Record<string, GoalEntityRelations> = {};
          for (const entry of snapshot.metaEntries) {
            next[entry.goalId] = {
              lifeAreaIds: entry.lifeAreaIds,
              visionIds: entry.visionIds,
              projectLinks: [],
              activityLinks: [],
            };
          }
          return next;
        });
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        const msg = getGoalsApiErrorMessage(err);
        setLoadError(msg.description ?? msg.title);
        toast({
          variant: "error",
          title: msg.title,
          description: msg.description,
        });
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }
    void boot();
    return () => {
      active = false;
    };
  }, [toast]);

  React.useEffect(() => {
    return () => {
      closeInspector();
    };
  }, [closeInspector]);

  const lifeAreasById = React.useMemo(
    () => new Map<string, LifeAreaRecord>(data.lifeAreas.map((la) => [la.id, la])),
    [data.lifeAreas],
  );
  const visionsById = React.useMemo(
    () => new Map<string, VisionRecord>(data.visions.map((v) => [v.id, v])),
    [data.visions],
  );
  const roadmapsById = React.useMemo(
    () =>
      new Map<string, RoadmapWithProgressRecord>(
        data.roadmaps.map((r) => [r.id, r]),
      ),
    [data.roadmaps],
  );

  const roadmapsByGoalId = React.useMemo(() => {
    const map: Record<string, RoadmapWithProgressRecord[]> = {};
    for (const roadmap of data.roadmaps) {
      const list = map[roadmap.goalId] ?? [];
      list.push(roadmap);
      map[roadmap.goalId] = list;
    }
    return map;
  }, [data.roadmaps]);

  const milestonesByRoadmapId = React.useMemo(() => {
    const map: Record<string, MilestoneWithProgressRecord[]> = {};
    for (const milestone of data.milestones) {
      const list = map[milestone.roadmapId] ?? [];
      list.push(milestone);
      map[milestone.roadmapId] = list;
    }
    return map;
  }, [data.milestones]);

  const goalIdsByVisionId = React.useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const [goalId, rel] of Object.entries(goalRelationsById)) {
      for (const visionId of rel.visionIds) {
        const list = map[visionId] ?? [];
        list.push(goalId);
        map[visionId] = list;
      }
    }
    return map;
  }, [goalRelationsById]);

  const buildInspectorPayload = React.useCallback(
    (selection: GoalInspectorSelection) => {
      if (selection.kind === "goal") {
        const goal = data.goals.find((g) => g.id === selection.id);
        if (!goal) return null;
        return {
          id: `goal:${goal.id}`,
          title: goal.title,
          subtitle: "جزئیات و اتصالات هدف",
          badge: (
            <Badge variant={GOAL_STATUS_BADGE_VARIANT[goal.status]}>
              {GOAL_STATUS_LABELS[goal.status]}
            </Badge>
          ),
          content: (
            <GoalInspectorPanel
              key={`goal:${goal.id}:r${goal.serverRevision}`}
              goal={goal}
              relations={goalRelationsById[goal.id] ?? EMPTY_GOAL_RELATIONS}
              lifeAreas={data.lifeAreas}
              visions={data.visions}
              projects={data.projects}
              activities={data.activities}
              habitOverviewById={data.habitOverviewById}
              onRefresh={refreshAll}
            />
          ),
        };
      }

      if (selection.kind === "roadmap") {
        const roadmap = data.roadmaps.find((r) => r.id === selection.id);
        if (!roadmap) return null;
        const parentGoal = data.goals.find((g) => g.id === roadmap.goalId);
        return {
          id: `roadmap:${roadmap.id}`,
          title: roadmap.title,
          subtitle: parentGoal
            ? `نقشه راه هدف: ${parentGoal.title}`
            : "جزئیات نقشه راه",
          badge: (
            <Badge variant={GOAL_STATUS_BADGE_VARIANT[roadmap.status]}>
              {GOAL_STATUS_LABELS[roadmap.status]}
            </Badge>
          ),
          content: (
            <RoadmapInspectorPanel
              key={`roadmap:${roadmap.id}:r${roadmap.serverRevision}`}
              roadmap={roadmap}
              onRefresh={refreshAll}
            />
          ),
        };
      }

      const milestone = data.milestones.find((m) => m.id === selection.id);
      if (!milestone) return null;
      const parentRoadmap = roadmapsById.get(milestone.roadmapId);
      return {
        id: `milestone:${milestone.id}`,
        title: milestone.title,
        subtitle: parentRoadmap
          ? `ایستگاه در نقشه راه: ${parentRoadmap.title}`
          : "جزئیات ایستگاه",
        badge: (
          <Badge
            variant={milestone.status === "completed" ? "forest" : "sage"}
          >
            {MILESTONE_STATUS_LABELS[milestone.status]}
          </Badge>
        ),
        content: (
          <MilestoneInspectorPanel
            key={`milestone:${milestone.id}:r${milestone.serverRevision}`}
            milestone={milestone}
            goalId={parentRoadmap?.goalId}
            relations={
              milestoneRelationsById[milestone.id] ?? EMPTY_MILESTONE_RELATIONS
            }
            projects={data.projects}
            activities={data.activities}
            habitOverviewById={data.habitOverviewById}
            onRefresh={refreshAll}
          />
        ),
      };
    },
    [
      data.activities,
      data.goals,
      data.habitOverviewById,
      data.lifeAreas,
      data.milestones,
      data.projects,
      data.roadmaps,
      data.visions,
      goalRelationsById,
      milestoneRelationsById,
      refreshAll,
      roadmapsById,
    ],
  );

  const handleInspect = React.useCallback(
    (selection: GoalInspectorSelection) => {
      setSelectedInspector(selection);
      const payload = buildInspectorPayload(selection);
      if (payload) {
        openInspector(payload);
      }
      if (selection.kind === "goal") {
        void loadGoalDetailRelations(selection.id).catch((err: unknown) => {
          const msg = getGoalsApiErrorMessage(err);
          toast({
            variant: "error",
            title: msg.title,
            description: msg.description,
          });
        });
      } else if (selection.kind === "milestone") {
        void loadMilestoneDetailRelations(selection.id).catch(
          (err: unknown) => {
            const msg = getGoalsApiErrorMessage(err);
            toast({
              variant: "error",
              title: msg.title,
              description: msg.description,
            });
          },
        );
      }
    },
    [
      buildInspectorPayload,
      loadGoalDetailRelations,
      loadMilestoneDetailRelations,
      openInspector,
      toast,
    ],
  );

  const activeInspectorId = inspector?.id ?? null;
  const openedInitialGoal = React.useRef(false);
  React.useEffect(() => {
    if (openedInitialGoal.current || !initialGoalId || !data.goals.some((goal) => goal.id === initialGoalId)) return;
    openedInitialGoal.current = true;
    handleInspect({ kind: "goal", id: initialGoalId });
  }, [data.goals, handleInspect, initialGoalId]);

  React.useEffect(() => {
    if (!selectedInspector) return;
    const expectedId = `${selectedInspector.kind}:${selectedInspector.id}`;
    if (activeInspectorId !== expectedId) return;
    const payload = buildInspectorPayload(selectedInspector);
    if (payload) {
      updateInspector(payload);
    }
  }, [
    activeInspectorId,
    buildInspectorPayload,
    selectedInspector,
    updateInspector,
  ]);

  const activeTabGoals = React.useMemo(
    () => filterGoalsByTab(data.goals, "active"),
    [data.goals],
  );
  const completedTabGoals = React.useMemo(
    () => filterGoalsByTab(data.goals, "completed_on_hold"),
    [data.goals],
  );
  const archivedTabGoals = React.useMemo(
    () => filterGoalsByTab(data.goals, "archived_deleted"),
    [data.goals],
  );

  const tabGoals = React.useMemo(() => {
    const base =
      activeTab === "active"
        ? activeTabGoals
        : activeTab === "completed_on_hold"
          ? completedTabGoals
          : archivedTabGoals;

    if (!selectedVisionId) return base;
    return base.filter((goal) =>
      (goalRelationsById[goal.id]?.visionIds ?? []).includes(selectedVisionId),
    );
  }, [
    activeTab,
    activeTabGoals,
    archivedTabGoals,
    completedTabGoals,
    goalRelationsById,
    selectedVisionId,
  ]);

  const activeSelectedVision = selectedVisionId
    ? visionsById.get(selectedVisionId) ?? null
    : null;

  return (
    <div className="space-y-5">
      <WorkspacePageHeader
        title="اهداف و نقشه راه"
        subtitle="چشم‌اندازها، اهداف، نقشه‌های راه موازی و ایستگاه‌های قابل اندازه‌گیری"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setVisionsDialogOpen(true)}
              className="gap-1.5"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">چشم‌اندازها</span>
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              disabled={isRefreshing}
              onClick={() => void refreshAll()}
              aria-label="بروزرسانی داده‌ها"
              title="بروزرسانی داده‌ها"
            >
              <RefreshCw
                className={
                  isRefreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"
                }
                aria-hidden="true"
              />
            </Button>
          </div>
        }
      />

      {/* Visions Bar */}
      <VisionsBar
        visions={data.visions}
        selectedVisionId={selectedVisionId}
        onSelectVision={setSelectedVisionId}
        goalIdsByVisionId={goalIdsByVisionId}
        onOpenManageDialog={() => setVisionsDialogOpen(true)}
      />

      {/* Simple-First Goal Creation */}
      <GoalCreateBar
        lifeAreas={data.lifeAreas}
        visions={data.visions}
        onCreated={async (createdGoalId) => {
          setActiveTab("active");
          await refreshAll(createdGoalId);
        }}
      />

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as GoalFilterTab)}
        >
          <TabsList className="flex-wrap">
            <TabsTrigger value="active" className="tabular-nums">
              فعال و در جریان ({formatNumberFa(activeTabGoals.length)})
            </TabsTrigger>
            <TabsTrigger value="completed_on_hold" className="tabular-nums">
              تکمیل‌شده و متوقف ({formatNumberFa(completedTabGoals.length)})
            </TabsTrigger>
            <TabsTrigger value="archived_deleted" className="tabular-nums">
              آرشیو و حذف‌شده ({formatNumberFa(archivedTabGoals.length)})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {activeSelectedVision ? (
          <Badge variant="lavender" className="gap-1.5 py-1">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>فیلتر چشم‌انداز: {activeSelectedVision.title}</span>
            <button
              type="button"
              onClick={() => setSelectedVisionId(null)}
              className="ms-1 cursor-pointer rounded-full px-1 hover:bg-black/10"
              aria-label="حذف فیلتر چشم‌انداز"
            >
              ×
            </button>
          </Badge>
        ) : null}
      </div>

      {/* Error State */}
      {loadError && !isLoading ? (
        <div className="rounded-[20px] border border-[var(--pill-clay-bar)]/40 bg-[var(--pill-clay-bg)] p-4 text-xs text-[var(--pill-clay-text)]">
          <p className="font-semibold">خطا در دریافت اهداف</p>
          <p className="mt-1">{loadError}</p>
        </div>
      ) : null}

      {/* Goals List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-44 animate-pulse rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      ) : tabGoals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" aria-hidden="true" />}
          title={
            selectedVisionId
              ? "هدفی متصل به این چشم‌انداز در این بخش نیست"
              : activeTab === "active"
                ? "هنوز هدف فعالی ثبت نشده است"
                : activeTab === "completed_on_hold"
                  ? "هدف تکمیل‌شده یا متوقفی وجود ندارد"
                  : "هدف آرشیو یا حذف‌شده‌ای وجود ندارد"
          }
          description={
            activeTab === "active"
              ? "فقط با نوشتن یک عنوان در کادر بالا، نخستین هدف خود را بسازید و سپس نقشه‌های راه آن را بچینید."
              : "اهداف بر اساس وضعیت و چرخه حیات در تب‌های مناسب قرار می‌گیرند."
          }
          action={
            selectedVisionId ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedVisionId(null)}
              >
                نمایش همه اهداف
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {tabGoals.map((goal) => {
            const rel = goalRelationsById[goal.id] ?? EMPTY_GOAL_RELATIONS;
            const linkedLifeAreas = rel.lifeAreaIds
              .map((id) => lifeAreasById.get(id))
              .filter((item): item is LifeAreaRecord => item !== undefined);
            const linkedVisions = rel.visionIds
              .map((id) => visionsById.get(id))
              .filter((item): item is VisionRecord => item !== undefined);

            return (
              <GoalCard
                key={goal.id}
                goal={goal}
                roadmaps={roadmapsByGoalId[goal.id] ?? []}
                milestonesByRoadmapId={milestonesByRoadmapId}
                linkedLifeAreas={linkedLifeAreas}
                linkedVisions={linkedVisions}
                selectedInspector={selectedInspector}
                onInspect={handleInspect}
                onRefresh={() => refreshAll()}
              />
            );
          })}
        </div>
      )}

      {/* Visions Management Dialog */}
      <VisionsDialog
        open={visionsDialogOpen}
        onOpenChange={setVisionsDialogOpen}
        visions={data.visions}
        goals={data.goals}
        goalIdsByVisionId={goalIdsByVisionId}
        onRefresh={() => refreshAll()}
      />
    </div>
  );
}
