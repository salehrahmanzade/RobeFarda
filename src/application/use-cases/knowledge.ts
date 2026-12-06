import { InvariantViolationError } from "../../domain/errors";
import {
  ProgressEngine,
  type ProgressGraphSnapshot,
} from "../../domain/policies/progress";
import type {
  KnowledgeEdge,
  KnowledgeNode,
  KnowledgeWorld,
} from "../../shared/contracts/knowledge";
import type { KnowledgeRecord } from "../ports/knowledge";
import type { UseCaseDeps } from "../ports";

export function projectKnowledge(
  records: KnowledgeRecord[],
  context: KnowledgeEdge[],
  snapshot: ProgressGraphSnapshot,
  now: Date,
) {
  const engine = ProgressEngine.forSnapshot(snapshot, now);
  const nodes = records.map(({ id, kind, ...metadata }): KnowledgeNode => {
    const node: KnowledgeNode = {
      ...metadata,
      kind,
      key: `${kind}:${id}`,
      progress: null,
      mode: null,
      issue: null,
    };
    if (
      kind === "goal" ||
      kind === "roadmap" ||
      kind === "milestone" ||
      kind === "project"
    ) {
      try {
        const result = engine[kind](id);
        node.progress = result.progress;
        node.mode = result.mode;
      } catch (error) {
        // A partially configured weighted route should not hide the rest of the user's world.
        if (
          !(error instanceof InvariantViolationError) ||
          (error.code !== "INVALID_WEIGHT_SUM" &&
            error.code !== "CYCLE_DETECTED")
        )
          throw error;
        node.issue = error.code;
      }
    }
    return node;
  });
  const edges = [...context];
  for (const r of snapshot.roadmaps ?? [])
    edges.push({ from: `goal:${r.goalId}`, to: `roadmap:${r.id}` });
  for (const m of snapshot.milestones ?? [])
    edges.push({ from: `roadmap:${m.roadmapId}`, to: `milestone:${m.id}` });
  for (const r of snapshot.projectGoals ?? [])
    if (!r.deletedAt)
      edges.push({ from: `goal:${r.goalId}`, to: `project:${r.projectId}` });
  for (const r of snapshot.projectMilestones ?? [])
    if (!r.deletedAt)
      edges.push({
        from: `milestone:${r.milestoneId}`,
        to: `project:${r.projectId}`,
      });
  for (const r of snapshot.activityGoals ?? [])
    if (!r.deletedAt)
      edges.push({ from: `goal:${r.goalId}`, to: `activity:${r.activityId}` });
  for (const r of snapshot.activityProjects ?? [])
    if (!r.deletedAt)
      edges.push({
        from: `project:${r.projectId}`,
        to: `activity:${r.activityId}`,
      });
  for (const r of snapshot.activityMilestones ?? [])
    if (!r.deletedAt)
      edges.push({
        from: `milestone:${r.milestoneId}`,
        to: `activity:${r.activityId}`,
      });
  const keys = new Set(nodes.map((n) => n.key));
  return {
    nodes,
    edges: edges.filter((e) => keys.has(e.from) && keys.has(e.to)),
  };
}

export function getKnowledgeWorld(
  deps: UseCaseDeps,
  userId: string,
  knownRevision?: string,
): Promise<KnowledgeWorld | null> {
  return deps.uow.execute(
    async (repos) => {
      const reader = repos.knowledge;
      if (!reader) throw new Error("Knowledge reader unavailable");
      const now = deps.now?.() ?? new Date();
      // Habit scores can change when a civil day ends even without a change-log write.
      const revision = await reader.revision(userId, now);
      if (knownRevision === revision) return null;
      const records = await reader.records(userId);
      const context = await reader.contextEdges(userId);
      const snapshot = await repos.progressReader.loadSnapshot(userId, now);
      return { ...projectKnowledge(records, context, snapshot, now), revision };
    },
    { consistentRead: true },
  );
}
