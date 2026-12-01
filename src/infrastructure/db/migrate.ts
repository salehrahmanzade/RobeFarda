import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { closeDbPool, getDb, type LifeOsDatabase } from "./index";

export interface RunMigrationsOptions {
  db?: LifeOsDatabase;
  migrationsFolder?: string;
}

export function getDefaultMigrationsFolder(): string {
  return fileURLToPath(new URL("./migrations", import.meta.url));
}

export async function runMigrations(options: RunMigrationsOptions = {}): Promise<void> {
  const ownsPool = !options.db;
  const db = options.db ?? getDb();
  const migrationsFolder = options.migrationsFolder ?? getDefaultMigrationsFolder();

  try {
    await migrate(db, { migrationsFolder });
  } finally {
    if (ownsPool) {
      await closeDbPool();
    }
  }
}

function isDirectEntrypoint(importMetaUrl: string): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  const resolvedEntry = path.resolve(entry);
  const currentFile = fileURLToPath(importMetaUrl);
  return process.platform === "win32"
    ? resolvedEntry.toLowerCase() === currentFile.toLowerCase()
    : resolvedEntry === currentFile;
}

if (isDirectEntrypoint(import.meta.url)) {
  runMigrations()
    .then(() => {
      console.info("LifeOS PostgreSQL migrations applied successfully.");
    })
    .catch((error: unknown) => {
      console.error("Failed to run LifeOS PostgreSQL migrations:", error);
      process.exitCode = 1;
    });
}
