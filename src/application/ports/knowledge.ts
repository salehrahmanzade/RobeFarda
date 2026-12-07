import type {
  KnowledgeEdge,
  KnowledgeKind,
} from "../../shared/contracts/knowledge";

export interface KnowledgeRecord {
  id: string;
  kind: KnowledgeKind;
  title: string;
  detail: string | null;
  description?: string | null;
  targetAt?: string | null;
  status: string | null;
  archived: boolean;
  activityType: "task" | "todo" | "habit" | null;
  revision: number;
}

export interface KnowledgeReader {
  records(userId: string): Promise<KnowledgeRecord[]>;
  contextEdges(userId: string): Promise<KnowledgeEdge[]>;
  revision(userId: string, now: Date): Promise<string>;
}
