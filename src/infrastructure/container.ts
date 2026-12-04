import { randomUUID } from "node:crypto";
import type { UseCaseDeps } from "../application/ports";
import { getDb, type LifeOsDatabase } from "./db";
import { createDrizzleUnitOfWork } from "./repositories";

export function createUseCaseDeps(db: LifeOsDatabase): UseCaseDeps {
  return {
    uow: createDrizzleUnitOfWork(db),
    idGenerator: () => randomUUID(),
    now: () => new Date(),
  };
}

export function getUseCaseDeps(): UseCaseDeps {
  return createUseCaseDeps(getDb());
}
