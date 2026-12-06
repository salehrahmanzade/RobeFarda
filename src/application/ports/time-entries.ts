import type { TimeEntryDto, TimeEntryWithActivityDto } from "../../shared/contracts";

export interface TimeEntryRepository {
  find(userId: string, id: string, lock?: boolean): Promise<TimeEntryWithActivityDto | null>;
  active(userId: string): Promise<TimeEntryWithActivityDto | null>;
  history(userId: string, input: { limit: number; activityId?: string; before?: TimeEntryDto }): Promise<readonly TimeEntryWithActivityDto[]>;
  total(userId: string, activityId?: string): Promise<number>;
  create(entry: TimeEntryDto): Promise<boolean>;
  update(entry: TimeEntryDto, previousRevision: number, restore: boolean): Promise<TimeEntryDto>;
}
