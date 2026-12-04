import type { UnitOfWork } from "../../application/ports";
import { getDb, type LifeOsDatabase } from "../db";
import { DrizzleUnitOfWork } from "./drizzle-unit-of-work";

export {
  DrizzleUnitOfWork,
  createDrizzleRepositoryRegistry,
} from "./drizzle-unit-of-work";

export function createDrizzleUnitOfWork(db?: LifeOsDatabase): UnitOfWork {
  return new DrizzleUnitOfWork(db ?? getDb());
}

export function getUnitOfWork(): UnitOfWork {
  return createDrizzleUnitOfWork(getDb());
}
