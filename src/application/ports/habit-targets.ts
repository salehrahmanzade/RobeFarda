import type { HabitTargetVersionDto } from "../../shared/contracts";

export interface HabitTargetRepository {
  accountTimezone(userId: string): Promise<string | null>;
  list(userId: string, activityId: string): Promise<readonly HabitTargetVersionDto[]>;
  create(version: HabitTargetVersionDto): Promise<HabitTargetVersionDto>;
  update(version: HabitTargetVersionDto): Promise<HabitTargetVersionDto>;
}
