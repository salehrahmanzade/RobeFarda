import type { TimeBlock } from "../../domain/entities/time-block";
import type { PlannerActivityDto, PlannerTimeBlockDto } from "../../shared/contracts";

export interface PlannerRange {
  readonly startDate: string;
  readonly endDateExclusive: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

export type PlannerActivityRow = PlannerActivityDto & {
  readonly occurrenceKey: string | null;
  readonly overriddenFields: readonly string[];
};

export interface PlannerRepository {
  listActivities(userId: string, range: PlannerRange): Promise<readonly PlannerActivityRow[]>;
  listQueue(userId: string, limit: number, after?: string): Promise<readonly PlannerActivityDto[]>;
  listBlocks(userId: string, range: PlannerRange): Promise<readonly PlannerTimeBlockDto[]>;
  findBlock(userId: string, id: string, includeDeleted?: boolean): Promise<TimeBlock | null>;
  createBlock(block: TimeBlock): Promise<TimeBlock>;
  updateBlock(block: TimeBlock, previousRevision: number, restore?: boolean): Promise<TimeBlock>;
}
