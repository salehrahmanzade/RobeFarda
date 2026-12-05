"use client";

import * as React from "react";
import { FolderKanban, RefreshCw } from "lucide-react";
import { useInspector, WorkspacePageHeader } from "@/components/layout";
import { apiClient } from "@/components/lib/api-client";
import type {
  ActivityRecord,
  GoalWithProgressRecord,
  HabitOverviewRecord,
  MilestoneWithProgressRecord,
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
import { ProjectCard } from "./project-card";
import { ProjectCreateBar } from "./project-create-bar";
import { ProjectInspectorPanel } from "./project-inspector";
import {
  filterProjectsByTab,
  formatNumberFa,
  getProjectsApiErrorMessage,
  PROJECT_STATUS_BADGE_VARIANT,
  PROJECT_STATUS_LABELS,
  type ProjectEntityRelations,
  type ProjectFilterTab,
  type ProjectsWorkspaceData,
} from "./projects-types";

const EMPTY_PROJECT_RELATIONS: ProjectEntityRelations = {
  goalLinks: [],
  milestoneLinks: [],
  activityLinks: [],
};

async function fetchProjectsSnapshot() {
  const [projects, goals, roadmaps, milestones, activities, habitOverviews] =
    await Promise.all([
      apiClient.projects.list({
        includeArchived: true,
        includeDeleted: true,
      }),
      apiClient.goals.list({
        includeArchived: false,
        includeDeleted: false,
      }),
      apiClient.roadmaps.list({
        includeArchived: false,
        includeDeleted: false,
      }),
      apiClient.milestones.list({
        includeArchived: false,
        includeDeleted: false,
      }),
      apiClient.activities.list({
        includeArchived: true,
        includeDeleted: false,
      }),
      apiClient.habits.overview({ days: 14 }),
    ]);

  const habitOverviewById: Record<string, HabitOverviewRecord> = {};
  for (const overview of habitOverviews) {
    habitOverviewById[overview.habit.id] = overview;
  }

  const ids = projects.map((project) => project.id);
  const [goalLinks, milestoneLinks, activityLinks] = await Promise.all([
    apiClient.relations.listBatch({ relationKind: "project_goals", side: "source", ids }),
    apiClient.relations.listBatch({ relationKind: "project_milestones", side: "source", ids }),
    apiClient.relations.listBatch({ relationKind: "activity_projects", side: "target", ids }),
  ]);
  const goalsByProject = Map.groupBy(goalLinks, (link) => link.sourceId);
  const milestonesByProject = Map.groupBy(milestoneLinks, (link) => link.sourceId);
  const activitiesByProject = Map.groupBy(activityLinks, (link) => link.targetId);
  const relationsByProjectId: Record<string, ProjectEntityRelations> = {};
  for (const { id } of projects) {
    relationsByProjectId[id] = {
      goalLinks: goalsByProject.get(id) ?? [],
      milestoneLinks: milestonesByProject.get(id) ?? [],
      activityLinks: activitiesByProject.get(id) ?? [],
    };
  }

  return {
    data: {
      projects,
      goals,
      roadmaps,
      milestones,
      activities,
      habitOverviewById,
    } satisfies ProjectsWorkspaceData,
    relationsByProjectId,
  };
}

export function ProjectsWorkspace() {
  const { toast } = useToast();
  const {
    inspector,
    openInspector,
    updateInspector,
    closeInspector,
  } = useInspector();

  const [data, setData] = React.useState<ProjectsWorkspaceData>({
    projects: [],
    goals: [],
    roadmaps: [],
    milestones: [],
    activities: [],
    habitOverviewById: {},
  });
  const [relationsByProjectId, setRelationsByProjectId] = React.useState<
    Readonly<Record<string, ProjectEntityRelations>>
  >({});

  const [isLoading, setIsLoading] = React.useState(true);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<ProjectFilterTab>("active");
  const [selectedProjectId, setSelectedProjectId] = React.useState<
    string | null
  >(null);

  const refreshAll = React.useCallback(async () => {
    setIsRefreshing(true);
    setLoadError(null);
    try {
      const snapshot = await fetchProjectsSnapshot();
      setData(snapshot.data);
      setRelationsByProjectId(snapshot.relationsByProjectId);
    } catch (err) {
      const msg = getProjectsApiErrorMessage(err);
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
  }, [toast]);

  React.useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const snapshot = await fetchProjectsSnapshot();
        if (!active) return;
        setData(snapshot.data);
        setRelationsByProjectId(snapshot.relationsByProjectId);
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        const msg = getProjectsApiErrorMessage(err);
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

  const goalsById = React.useMemo(
    () =>
      new Map<string, GoalWithProgressRecord>(
        data.goals.map((g) => [g.id, g]),
      ),
    [data.goals],
  );
  const milestonesById = React.useMemo(
    () =>
      new Map<string, MilestoneWithProgressRecord>(
        data.milestones.map((m) => [m.id, m]),
      ),
    [data.milestones],
  );
  const activitiesById = React.useMemo(
    () =>
      new Map<string, ActivityRecord>(data.activities.map((a) => [a.id, a])),
    [data.activities],
  );

  const buildInspectorPayload = React.useCallback(
    (projectId: string) => {
      const project = data.projects.find((p) => p.id === projectId);
      if (!project) return null;
      return {
        id: `project:${project.id}`,
        title: project.title,
        subtitle: "جزئیات، اهداف و فعالیت‌های پروژه",
        badge: (
          <Badge variant={PROJECT_STATUS_BADGE_VARIANT[project.status]}>
            {PROJECT_STATUS_LABELS[project.status]}
          </Badge>
        ),
        content: (
          <ProjectInspectorPanel
            key={`project:${project.id}:r${project.serverRevision}`}
            project={project}
            relations={
              relationsByProjectId[project.id] ?? EMPTY_PROJECT_RELATIONS
            }
            goals={data.goals}
            roadmaps={data.roadmaps}
            milestones={data.milestones}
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
      data.milestones,
      data.projects,
      data.roadmaps,
      refreshAll,
      relationsByProjectId,
    ],
  );

  const handleInspect = React.useCallback(
    (projectId: string) => {
      setSelectedProjectId(projectId);
      const payload = buildInspectorPayload(projectId);
      if (payload) {
        openInspector(payload);
      }
    },
    [buildInspectorPayload, openInspector],
  );

  const activeInspectorId = inspector?.id ?? null;

  React.useEffect(() => {
    if (!selectedProjectId) return;
    if (activeInspectorId !== `project:${selectedProjectId}`) return;
    const payload = buildInspectorPayload(selectedProjectId);
    if (payload) {
      updateInspector(payload);
    }
  }, [
    activeInspectorId,
    buildInspectorPayload,
    selectedProjectId,
    updateInspector,
  ]);

  const activeTabProjects = React.useMemo(
    () => filterProjectsByTab(data.projects, "active"),
    [data.projects],
  );
  const pausedCompletedProjects = React.useMemo(
    () => filterProjectsByTab(data.projects, "paused_completed"),
    [data.projects],
  );
  const archivedDeletedProjects = React.useMemo(
    () => filterProjectsByTab(data.projects, "archived_deleted"),
    [data.projects],
  );

  const tabProjects =
    activeTab === "active"
      ? activeTabProjects
      : activeTab === "paused_completed"
        ? pausedCompletedProjects
        : archivedDeletedProjects;

  return (
    <div className="space-y-5">
      <WorkspacePageHeader
        title="پروژه‌ها"
        subtitle="پروژه‌های مستقل یا متصل به اهداف و ایستگاه‌ها با رصد لحظه‌ای پیشرفت"
        actions={
          <Button
            variant="outline"
            size="icon-sm"
            disabled={isRefreshing}
            onClick={() => void refreshAll()}
            aria-label="بروزرسانی پروژه‌ها"
            title="بروزرسانی پروژه‌ها"
          >
            <RefreshCw
              className={isRefreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"}
              aria-hidden="true"
            />
          </Button>
        }
      />

      {/* Independent Project Creation */}
      <ProjectCreateBar
        onCreated={async () => {
          setActiveTab("active");
          await refreshAll();
        }}
      />

      {/* Filter Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as ProjectFilterTab)}
      >
        <TabsList className="flex-wrap">
          <TabsTrigger value="active" className="tabular-nums">
            فعال ({formatNumberFa(activeTabProjects.length)})
          </TabsTrigger>
          <TabsTrigger value="paused_completed" className="tabular-nums">
            متوقف و تکمیل‌شده ({formatNumberFa(pausedCompletedProjects.length)})
          </TabsTrigger>
          <TabsTrigger value="archived_deleted" className="tabular-nums">
            آرشیو و حذف‌شده ({formatNumberFa(archivedDeletedProjects.length)})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {loadError && !isLoading ? (
        <div className="rounded-[20px] border border-[var(--pill-clay-bar)]/40 bg-[var(--pill-clay-bg)] p-4 text-xs text-[var(--pill-clay-text)]">
          <p className="font-semibold">خطا در دریافت پروژه‌ها</p>
          <p className="mt-1">{loadError}</p>
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-48 animate-pulse rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      ) : tabProjects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" aria-hidden="true" />}
          title={
            activeTab === "active"
              ? "پروژه فعالی ثبت نشده است"
              : activeTab === "paused_completed"
                ? "پروژه متوقف یا تکمیل‌شده‌ای وجود ندارد"
                : "پروژه آرشیو یا حذف‌شده‌ای وجود ندارد"
          }
          description={
            activeTab === "active"
              ? "پروژه‌ها می‌توانند مستقل باشند یا به چند هدف و ایستگاه متصل شوند."
              : "پروژه‌ها بر اساس وضعیت و چرخه حیات در تب‌های مربوط نمایش داده می‌شوند."
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {tabProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              relations={
                relationsByProjectId[project.id] ?? EMPTY_PROJECT_RELATIONS
              }
              goalsById={goalsById}
              milestonesById={milestonesById}
              activitiesById={activitiesById}
              isSelected={selectedProjectId === project.id}
              onInspect={handleInspect}
              onRefresh={refreshAll}
            />
          ))}
        </div>
      )}
    </div>
  );
}
