import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { schema, type LifeOsSchema } from "./schema";

export type LifeOsDatabase = NodePgDatabase<LifeOsSchema> & {
  $client: Pool;
};

const globalForDb = globalThis as {
  __lifeosPgPool?: Pool;
  __lifeosDb?: LifeOsDatabase;
};

let envLoaded = false;

/**
 * Safely loads `.env` when running CLI scripts or standalone tooling without failing if `.env` is absent.
 */
export function loadEnvIfPresent(): void {
  if (envLoaded) {
    return;
  }
  envLoaded = true;

  if (typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile();
    } catch {
      // Missing .env is expected when configuration is injected via environment variables.
    }
  }
}

export function createPool(connectionString?: string): Pool {
  loadEnvIfPresent();
  const resolvedConnectionString = connectionString ?? process.env.DATABASE_URL;

  if (!resolvedConnectionString || resolvedConnectionString.trim() === "") {
    throw new Error(
      "DATABASE_URL is not configured. Provide a connection string or set DATABASE_URL in .env.",
    );
  }

  return new Pool({
    connectionString: resolvedConnectionString,
  });
}

export function createDb(pool: Pool): LifeOsDatabase {
  return drizzle(pool, { schema });
}

export function getPool(): Pool {
  if (!globalForDb.__lifeosPgPool) {
    globalForDb.__lifeosPgPool = createPool();
  }
  return globalForDb.__lifeosPgPool;
}

export function getDb(): LifeOsDatabase {
  if (!globalForDb.__lifeosDb) {
    globalForDb.__lifeosDb = createDb(getPool());
  }
  return globalForDb.__lifeosDb;
}

export async function closeDbPool(): Promise<void> {
  const pool = globalForDb.__lifeosPgPool;
  globalForDb.__lifeosDb = undefined;
  globalForDb.__lifeosPgPool = undefined;

  if (pool) {
    await pool.end();
  }
}

export { schema };
export * from "./schema";
