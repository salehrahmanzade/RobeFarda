export type KnowledgeKind =
  | "goal"
  | "roadmap"
  | "milestone"
  | "project"
  | "activity"
  | "vision"
  | "note"
  | "area"
  | "tag";
export type KnowledgeKey = `${KnowledgeKind}:${string}`;

export interface KnowledgeNode {
  key: KnowledgeKey;
  kind: KnowledgeKind;
  title: string;
  detail: string | null;
  description?: string | null;
  targetAt?: string | null;
  status: string | null;
  archived: boolean;
  activityType: "task" | "todo" | "habit" | null;
  revision: number;
  progress: number | null;
  mode: string | null;
  issue: "INVALID_WEIGHT_SUM" | "CYCLE_DETECTED" | null;
}

export interface KnowledgeEdge {
  from: KnowledgeKey;
  to: KnowledgeKey;
}

export interface KnowledgeWorld {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
  revision: string;
}
